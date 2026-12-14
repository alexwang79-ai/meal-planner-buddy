import { prisma } from '../prisma';
import { computeFloatSummary, getTodaySgDate, normalizeRawKey, roundTo } from '../calculations';
import { sendAlertEmail } from '../email';
import { callGeminiJson, GeminiPart } from './gemini';

interface ParsedReceiptItem {
  raw_receipt_text: string;
  item_classification: 'Meal_Ingredient' | 'Non_Meal' | 'Discount_Voucher';
  ingredient_code: string | null;
  raw_qty: number | null;
  raw_uom: string | null;
  base_qty: number | null;
  missing_weight: boolean;
  line_total_sgd: number;
  confidence: number;
  review_reason: string | null;
}

interface ParsedReceiptPayload {
  store_name: string | null;
  receipt_date: string | null;
  subtotal_sgd: number | null;
  discount_voucher_sgd: number | null;
  receipt_total_sgd: number | null;
  warnings: string | null;
  line_items: ParsedReceiptItem[];
}

export async function processReceiptWithAi(params: {
  householdId: string;
  receiptId: string;
  images: { mimeType: string; base64: string }[];
  helperNote: string;
  preEnteredTotal: number | null;
  paymentSource: string;
}) {
  const { householdId, receiptId, images, helperNote, preEnteredTotal, paymentSource } = params;

  const household = await prisma.household.findUniqueOrThrow({ where: { id: householdId } });

  // Case A: Manual cash-only wet market entry (no photo, no note)
  if (images.length === 0 && !helperNote.trim()) {
    if (preEnteredTotal && preEnteredTotal > 0) {
      const today = getTodaySgDate();
      await prisma.receipt.update({
        where: { id: receiptId },
        data: {
          receiptDate: today,
          storeName: 'Wet Market / Cash',
          receiptTotalSgd: roundTo(preEnteredTotal, 2),
          scanStatus: 'Needs_Review',
          scanNotes: 'Manual cash entry (no photo or note). Total already deducted from float.',
          processedAt: new Date(),
        },
      });
      await dispatchReceiptAlertEmail(householdId, household.alertEmails, household.lowFloatThresholdSgd, {
        storeName: 'Wet Market / Cash',
        receiptDate: today,
        receiptTotalSgd: roundTo(preEnteredTotal, 2),
        paymentSource,
        finalStatus: 'Needs_Review',
        flaggedItems: [],
        notes: 'Manual cash entry (no photo or note).',
      });
      return;
    }
    await prisma.receipt.update({
      where: { id: receiptId },
      data: {
        scanStatus: 'Error',
        scanNotes: 'No photo, note, or cash amount provided.',
        processedAt: new Date(),
      },
    });
    return;
  }

  await prisma.receipt.update({
    where: { id: receiptId },
    data: { scanStatus: 'Scanning' },
  });

  try {
    const [ingredients, aliases] = await Promise.all([
      prisma.ingredient.findMany({ where: { householdId }, orderBy: { code: 'asc' } }),
      prisma.receiptItemAlias.findMany({
        where: { householdId },
        include: { ingredient: true },
      }),
    ]);

    const ingByCode = new Map(ingredients.map((i) => [i.code, i]));
    const aliasByStoreKey = new Map<string, (typeof aliases)[number]>();
    const aliasByGlobalKey = new Map<string, (typeof aliases)[number]>();
    for (const a of aliases) {
      const k = normalizeRawKey(a.normalizedRawKey);
      if (a.storeScope === 'ALL') aliasByGlobalKey.set(k, a);
      else aliasByStoreKey.set(`${a.storeScope.toUpperCase()}||${k}`, a);
    }

    const catalogText = ingredients
      .map((m) => `${m.code} | ${m.itemName} | ${m.defaultUom} | ${m.category}`)
      .join('\n');
    const aliasText =
      aliases.length > 0
        ? aliases
            .map(
              (a) =>
                `${a.normalizedRawKey} | store=${a.storeScope} | class=${a.itemClassification} | ing=${a.ingredient?.code || 'NONE'} | pack_qty=${a.defaultPackBaseQty || 'UNKNOWN'} ${a.defaultBaseUom}`
            )
            .join('\n')
        : '(None yet)';

    const effectiveNote =
      preEnteredTotal && preEnteredTotal > 0
        ? `${helperNote ? helperNote + '\n' : ''}(Helper manually entered total paid: SGD ${preEnteredTotal.toFixed(2)})`
        : helperNote;

    const systemInstruction = [
      'You are an expert Singapore grocery receipt parser (currency: SGD).',
      'PRIORITY #1: Accurately extract the final out-of-pocket receipt_total_sgd so the helper cash float updates immediately.',
      '1. Multi-photo receipts: Deduplicate any overlapping lines across consecutive photos of the same receipt.',
      '2. Wet market / note mode: Extract each mentioned item, quantity, price, and total from helper_note.',
      '3. Singapore GST & discounts: Line items are typically GST-inclusive. Apply inline item promos directly to line_total_sgd. Put basket-level discounts/LinkPoints/CDC vouchers in discount_voucher_sgd as a POSITIVE number; do not duplicate as negative line items.',
      '4. Non-meal items (tissue, soap, bleach, plastic carrier bag $0.05, snacks, non-cooking drinks) MUST be tagged Non_Meal with ingredient_code = null while keeping line_total_sgd.',
      '5. Match cooking ingredients ONLY to exact codes in MASTER_INGREDIENT_DICT (prefer LEARNED_ALIASES). Never invent a code.',
      '6. Normalize weights/volumes to g, ml, or piece. If a g/ml item only says 1PK with no weight printed and no alias pack size, set base_qty = null and missing_weight = true.',
      '7. Convert DD/MM/YYYY Singapore dates to YYYY-MM-DD.',
    ].join('\n');

    const parts: GeminiPart[] = [
      {
        text: [
          'Parse this grocery receipt / note.',
          '',
          'HELPER_NOTE:',
          effectiveNote || '(None)',
          '',
          'LEARNED_ALIASES:',
          aliasText,
          '',
          'MASTER_INGREDIENT_DICT (code | itemName | defaultUom | category):',
          catalogText,
        ].join('\n'),
      },
      ...images.map((img) => ({
        inlineData: { mimeType: img.mimeType, data: img.base64 },
      })),
    ];

    const responseSchema = {
      type: 'OBJECT',
      properties: {
        store_name: { type: 'STRING', nullable: true },
        receipt_date: { type: 'STRING', nullable: true },
        subtotal_sgd: { type: 'NUMBER', nullable: true },
        discount_voucher_sgd: { type: 'NUMBER', nullable: true },
        receipt_total_sgd: { type: 'NUMBER', nullable: true },
        warnings: { type: 'STRING', nullable: true },
        line_items: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              raw_receipt_text: { type: 'STRING' },
              item_classification: {
                type: 'STRING',
                enum: ['Meal_Ingredient', 'Non_Meal', 'Discount_Voucher'],
              },
              ingredient_code: { type: 'STRING', nullable: true },
              raw_qty: { type: 'NUMBER', nullable: true },
              raw_uom: { type: 'STRING', nullable: true },
              base_qty: { type: 'NUMBER', nullable: true },
              missing_weight: { type: 'BOOLEAN' },
              line_total_sgd: { type: 'NUMBER' },
              confidence: { type: 'NUMBER' },
              review_reason: { type: 'STRING', nullable: true },
            },
            required: ['raw_receipt_text', 'item_classification', 'missing_weight', 'line_total_sgd', 'confidence'],
          },
        },
      },
      required: ['receipt_total_sgd', 'line_items'],
    };

    const parsed = await callGeminiJson<ParsedReceiptPayload>({
      householdId,
      feature: 'receipt_ocr',
      systemInstruction,
      contents: [{ role: 'user', parts }],
      responseSchema,
      temperature: 0.1,
    });

    const receiptDate =
      parsed.receipt_date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.receipt_date.trim())
        ? parsed.receipt_date.trim()
        : getTodaySgDate();
    const storeName = (parsed.store_name || '').trim() || 'Unknown Store';
    const discountVoucher = Math.max(0, roundTo(Number(parsed.discount_voucher_sgd || 0), 2));
    const rawItems = Array.isArray(parsed.line_items) ? parsed.line_items : [];
    const itemsSum = roundTo(
      rawItems.reduce((s, it) => s + Number(it.line_total_sgd || 0), 0),
      2
    );
    const subtotalSgd =
      parsed.subtotal_sgd !== null && parsed.subtotal_sgd !== undefined
        ? roundTo(Number(parsed.subtotal_sgd), 2)
        : itemsSum;

    let receiptTotalSgd: number | null =
      parsed.receipt_total_sgd !== null && parsed.receipt_total_sgd !== undefined
        ? roundTo(Number(parsed.receipt_total_sgd), 2)
        : null;
    if (receiptTotalSgd === null && preEnteredTotal && preEnteredTotal > 0) {
      receiptTotalSgd = roundTo(preEnteredTotal, 2);
    }
    if (receiptTotalSgd === null && itemsSum > 0) {
      receiptTotalSgd = roundTo(Math.max(0, itemsSum - discountVoucher), 2);
    }

    // Clear previous un-synced line items if retrying
    await prisma.receiptLineItem.deleteMany({
      where: { receiptId, syncedToLogs: false },
    });

    const flaggedSummaries: string[] = [];
    let flaggedCount = 0;

    for (const item of rawItems) {
      const rawText = (item.raw_receipt_text || '').trim() || 'Unnamed Item';
      const normKey = normalizeRawKey(rawText);
      const rawQty = item.raw_qty && item.raw_qty > 0 ? Number(item.raw_qty) : 1;
      const rawUom = (item.raw_uom || '').trim();
      const lineTotal = roundTo(Number(item.line_total_sgd || 0), 2);

      let classification: string = item.item_classification || 'Meal_Ingredient';
      let matchedIng = item.ingredient_code ? ingByCode.get(item.ingredient_code.trim()) || null : null;
      let baseQty: number | null =
        item.base_qty !== null && item.base_qty !== undefined && item.base_qty > 0 ? Number(item.base_qty) : null;
      let matchSource = 'Gemini_High';
      let confidence = Number(item.confidence || 0);
      let reviewStatus = 'Auto_Approved';
      let reviewReason = (item.review_reason || '').trim();

      // Exact Learned Alias override
      const aliasHit =
        aliasByStoreKey.get(`${storeName.toUpperCase()}||${normKey}`) || aliasByGlobalKey.get(normKey);
      if (aliasHit) {
        classification = aliasHit.itemClassification;
        matchedIng = aliasHit.ingredient || null;
        matchSource = 'Alias_Exact';
        confidence = 1.0;
        if (classification === 'Meal_Ingredient' && !baseQty && aliasHit.defaultPackBaseQty) {
          baseQty = roundTo(rawQty * aliasHit.defaultPackBaseQty, 3);
        }
        await prisma.receiptItemAlias.update({
          where: { id: aliasHit.id },
          data: { timesMatched: { increment: 1 }, lastUsed: getTodaySgDate() },
        });
      }

      if (classification === 'Non_Meal' || classification === 'Discount_Voucher') {
        matchedIng = null;
        baseQty = null;
        if (matchSource === 'Alias_Exact' || confidence >= 0.85) {
          reviewStatus = 'Ignored';
          reviewReason = '';
        } else {
          reviewStatus = 'Needs_Review';
          reviewReason = reviewReason || 'Confirm Non_Meal or map to ingredient';
          flaggedCount++;
        }
      } else {
        if (!matchedIng) {
          matchSource = 'Unmatched';
          reviewStatus = 'Needs_Review';
          reviewReason = reviewReason || 'Unmatched item — pick Ingredient or mark Non_Meal';
          flaggedCount++;
        } else if (!baseQty || baseQty <= 0 || item.missing_weight) {
          matchSource = matchSource === 'Alias_Exact' ? 'Alias_Exact' : 'Gemini_Guess';
          reviewStatus = 'Needs_Review';
          reviewReason =
            reviewReason || `Missing weight/volume (${matchedIng.defaultUom}) — enter Base Qty once to learn`;
          flaggedCount++;
        } else if (matchSource !== 'Alias_Exact' && confidence < 0.85) {
          matchSource = 'Gemini_Guess';
          reviewStatus = 'Needs_Review';
          reviewReason = reviewReason || `Low confidence (${Math.round(confidence * 100)}%) — please confirm`;
          flaggedCount++;
        } else {
          reviewStatus = 'Auto_Approved';
          reviewReason = '';
        }
      }

      if (reviewStatus === 'Needs_Review') {
        flaggedSummaries.push(`• ${rawText} ($${lineTotal.toFixed(2)}) — ${reviewReason}`);
      }

      const created = await prisma.receiptLineItem.create({
        data: {
          householdId,
          receiptId,
          rawReceiptText: rawText,
          itemClassification: classification,
          ingredientId: matchedIng?.id || null,
          rawQty,
          rawUom,
          baseQty,
          lineTotalSgd: lineTotal,
          matchSource,
          confidence,
          reviewStatus,
          reviewReason,
          saveAsAlias: false,
          syncedToLogs: false,
        },
      });

      if (reviewStatus === 'Auto_Approved' && matchedIng && baseQty && baseQty > 0) {
        await syncApprovedLineItemToLogs(created.id, { receiptDate, storeName });
      }
    }

    // Duplicate detection (same Date + Store + Total within $0.01)
    const notesParts: string[] = [];
    if (parsed.warnings) notesParts.push(parsed.warnings.trim());
    let duplicateCode: string | null = null;
    if (receiptTotalSgd !== null) {
      const candidates = await prisma.receipt.findMany({
        where: {
          householdId,
          id: { not: receiptId },
          receiptDate,
          scanStatus: { notIn: ['Deleted', 'Error'] },
        },
      });
      const dup = candidates.find(
        (c) =>
          c.storeName.toLowerCase() === storeName.toLowerCase() &&
          c.receiptTotalSgd !== null &&
          Math.abs(c.receiptTotalSgd - receiptTotalSgd) <= 0.01
      );
      if (dup) {
        duplicateCode = dup.code;
        notesParts.push(`Possible duplicate of ${dup.code} — mark Deleted if accidental.`);
      }
    }

    const variance =
      receiptTotalSgd !== null ? roundTo(Math.abs(receiptTotalSgd - (itemsSum - discountVoucher)), 2) : 0;
    if (receiptTotalSgd !== null && variance > 0.1) {
      notesParts.push(
        `Total variance $${variance.toFixed(2)} (Receipt $${receiptTotalSgd.toFixed(2)} vs Items $${itemsSum.toFixed(2)})`
      );
    } else if (receiptTotalSgd === null) {
      notesParts.push('Could not read Receipt Total — please enter manually.');
    }

    let finalStatus = 'Verified';
    if (receiptTotalSgd === null && rawItems.length === 0) {
      finalStatus = 'Error';
    } else if (receiptTotalSgd === null || flaggedCount > 0 || variance > 0.1 || duplicateCode) {
      finalStatus = 'Needs_Review';
    }

    await prisma.receipt.update({
      where: { id: receiptId },
      data: {
        receiptDate,
        storeName,
        subtotalSgd,
        discountVoucherSgd: discountVoucher,
        receiptTotalSgd,
        scanStatus: finalStatus,
        scanNotes: notesParts.join(' | '),
        processedAt: new Date(),
      },
    });

    await dispatchReceiptAlertEmail(householdId, household.alertEmails, household.lowFloatThresholdSgd, {
      storeName,
      receiptDate,
      receiptTotalSgd,
      paymentSource,
      finalStatus,
      flaggedItems: flaggedSummaries,
      notes: notesParts.join(' | '),
    });
  } catch (err) {
    await prisma.receipt.update({
      where: { id: receiptId },
      data: {
        scanStatus: 'Error',
        scanNotes: `Scan error: ${(err as Error).message}`,
        processedAt: new Date(),
      },
    });
  }
}

export async function syncApprovedLineItemToLogs(
  lineItemId: string,
  overrideMeta?: { receiptDate: string; storeName: string }
) {
  const item = await prisma.receiptLineItem.findUnique({
    where: { id: lineItemId },
    include: { ingredient: true, receipt: true },
  });
  if (!item || item.syncedToLogs) return;
  if (item.itemClassification !== 'Meal_Ingredient' || !item.ingredient || !item.baseQty || item.baseQty <= 0) {
    return;
  }
  if (item.receipt.scanStatus === 'Deleted') return;

  const date = overrideMeta?.receiptDate || item.receipt.receiptDate || getTodaySgDate();
  const storeName = overrideMeta?.storeName || item.receipt.storeName || 'Unknown Store';
  const paidUnitCost = roundTo(item.lineTotalSgd / item.baseQty, 6);

  // Compute 3-run rolling average
  const prevPrices = await prisma.priceHistory.findMany({
    where: { householdId: item.householdId, ingredientId: item.ingredient.id },
    orderBy: { createdAt: 'desc' },
    take: 2,
  });
  const recentCosts = [paidUnitCost, ...prevPrices.map((p) => p.paidUnitCostSgd)];
  const rollingAvg3 = roundTo(recentCosts.reduce((s, v) => s + v, 0) / recentCosts.length, 6);

  await prisma.priceHistory.upsert({
    where: { lineItemId: item.id },
    update: {},
    create: {
      householdId: item.householdId,
      date,
      storeName,
      ingredientId: item.ingredient.id,
      baseQty: item.baseQty,
      baseUom: item.ingredient.defaultUom,
      lineTotalSgd: item.lineTotalSgd,
      paidUnitCostSgd: paidUnitCost,
      rollingAvg3Sgd: rollingAvg3,
      receiptId: item.receiptId,
      lineItemId: item.id,
      applyToMaster: 'No',
    },
  });

  await prisma.inventoryTransaction.upsert({
    where: { lineItemId: item.id },
    update: {},
    create: {
      householdId: item.householdId,
      date,
      receiptId: item.receiptId,
      lineItemId: item.id,
      ingredientId: item.ingredient.id,
      txnType: 'Purchase_In',
      qtyDelta: item.baseQty,
      baseUom: item.ingredient.defaultUom,
      storeName,
      unitCostSgd: paidUnitCost,
    },
  });

  await recalculatePantryForIngredient(item.householdId, item.ingredient.id, item.ingredient.defaultUom);

  await prisma.receiptLineItem.update({
    where: { id: item.id },
    data: { syncedToLogs: true },
  });
}

export async function recalculatePantryForIngredient(
  householdId: string,
  ingredientId: string,
  uom: string
) {
  const agg = await prisma.inventoryTransaction.aggregate({
    where: { householdId, ingredientId },
    _sum: { qtyDelta: true },
  });
  const currentQty = roundTo(Number(agg._sum.qtyDelta || 0), 3);
  await prisma.pantryInventory.upsert({
    where: { householdId_ingredientId: { householdId, ingredientId } },
    update: {
      currentQty,
      uom,
      status: currentQty > 0 ? 'In_Stock_Raw' : 'Out_Of_Stock',
      lastUpdated: new Date(),
    },
    create: {
      householdId,
      ingredientId,
      currentQty,
      uom,
      status: currentQty > 0 ? 'In_Stock_Raw' : 'Out_Of_Stock',
      lastUpdated: new Date(),
    },
  });
}

async function dispatchReceiptAlertEmail(
  householdId: string,
  alertEmails: string,
  lowThreshold: number,
  info: {
    storeName: string;
    receiptDate: string;
    receiptTotalSgd: number | null;
    paymentSource: string;
    finalStatus: string;
    flaggedItems: string[];
    notes: string;
  }
) {
  if (!alertEmails.trim()) return;
  const [topUps, receipts] = await Promise.all([
    prisma.floatTopUp.findMany({ where: { householdId }, select: { amountSgd: true } }),
    prisma.receipt.findMany({
      where: { householdId },
      select: { paymentSource: true, scanStatus: true, receiptTotalSgd: true, receiptDate: true },
    }),
  ]);
  const summary = computeFloatSummary(topUps, receipts, lowThreshold);
  const isLow = info.paymentSource === 'Helper_Float' && summary.isLow;
  const totalStr = info.receiptTotalSgd !== null ? `$${info.receiptTotalSgd.toFixed(2)}` : 'Unreadable';
  const needsVerify = info.finalStatus === 'Needs_Review' || info.flaggedItems.length > 0;

  let subject = `Receipt Verified: ${info.storeName} (${totalStr})`;
  if (info.finalStatus === 'Error') {
    subject = `Scan Error (Retake Needed): ${info.storeName}`;
  } else if (isLow && needsVerify) {
    subject = `LOW FLOAT + Verify ${info.flaggedItems.length || ''} Item(s): ${info.storeName} (${totalStr})`;
  } else if (needsVerify) {
    subject = `Action Needed — Verify ${info.flaggedItems.length || ''} Line Item(s): ${info.storeName} (${totalStr})`;
  } else if (isLow) {
    subject = `LOW FLOAT ($${summary.currentBalanceSgd.toFixed(2)} left): ${info.storeName} (${totalStr})`;
  }

  const lines = [
    `Store: ${info.storeName} (${info.receiptDate})`,
    `Total Paid: ${totalStr} [${info.paymentSource}]`,
    `Scan Status: ${info.finalStatus}`,
    `Helper Cash Float Balance: $${summary.currentBalanceSgd.toFixed(2)}${isLow ? ` (At/below $${lowThreshold.toFixed(2)} — Top up needed!)` : ''}`,
  ];
  if (info.flaggedItems.length > 0) {
    lines.push('', `Line Items Needing Your Verification (${info.flaggedItems.length}):`, ...info.flaggedItems);
  }
  if (info.notes) lines.push('', `Notes: ${info.notes}`);
  if (process.env.NEXT_PUBLIC_APP_URL) {
    lines.push('', `Open Budget & Review: ${process.env.NEXT_PUBLIC_APP_URL}/budget`);
  }

  await sendAlertEmail(alertEmails, subject, lines.join('\n'));
}
