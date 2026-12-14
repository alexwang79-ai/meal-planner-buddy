import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveHousehold, getHouseholdByHelperToken } from '@/lib/household';
import { computeFloatSummary, roundTo } from '@/lib/calculations';
import { saveUploadedFile } from '@/lib/uploads';
import { processReceiptWithAi } from '@/lib/ai/receiptOcr';

export async function GET() {
  const household = await getActiveHousehold();
  const [receipts, topUps, aliases, priceHistory, pantryInventory, inventoryTxns] = await Promise.all([
    prisma.receipt.findMany({
      where: { householdId: household.id },
      include: {
        lineItems: {
          include: { ingredient: true },
          orderBy: { id: 'asc' },
        },
      },
      orderBy: { submittedAt: 'desc' },
    }),
    prisma.floatTopUp.findMany({
      where: { householdId: household.id },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.receiptItemAlias.findMany({
      where: { householdId: household.id },
      include: { ingredient: true },
      orderBy: [{ timesMatched: 'desc' }, { normalizedRawKey: 'asc' }],
    }),
    prisma.priceHistory.findMany({
      where: { householdId: household.id },
      include: { ingredient: true },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.pantryInventory.findMany({
      where: { householdId: household.id },
      include: { ingredient: true },
      orderBy: { lastUpdated: 'desc' },
    }),
    prisma.inventoryTransaction.findMany({
      where: { householdId: household.id },
      include: { ingredient: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ]);

  const floatSummary = computeFloatSummary(topUps, receipts, household.lowFloatThresholdSgd);

  const enrichedPriceHistory = priceHistory.map((p) => {
    const masterCost = p.ingredient.estUnitCostSgd;
    const driftPct = masterCost > 0 ? roundTo((p.paidUnitCostSgd - masterCost) / masterCost, 4) : 0;
    return {
      ...p,
      itemName: p.ingredient.itemName,
      ingredientCode: p.ingredient.code,
      currentMasterCostSgd: masterCost,
      driftPct,
    };
  });

  return NextResponse.json({
    floatSummary,
    receipts: receipts.map((r) => {
      const itemsSum = roundTo(
        r.lineItems.reduce((s, li) => s + li.lineTotalSgd, 0),
        2
      );
      const flaggedCount = r.lineItems.filter((li) => li.reviewStatus === 'Needs_Review').length;
      const variance =
        r.receiptTotalSgd !== null
          ? roundTo(Math.abs(r.receiptTotalSgd - (itemsSum - r.discountVoucherSgd)), 2)
          : 0;
      return {
        ...r,
        lineItemsSumSgd: itemsSum,
        totalVarianceSgd: variance,
        flaggedItemCount: flaggedCount,
      };
    }),
    topUps,
    aliases,
    priceHistory: enrichedPriceHistory,
    pantryInventory,
    inventoryTxns,
  });
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const helperToken = String(formData.get('helperToken') || '').trim();
    const household = helperToken
      ? await getHouseholdByHelperToken(helperToken)
      : await getActiveHousehold();

    if (!household) {
      return NextResponse.json({ error: 'Invalid helper link.' }, { status: 403 });
    }

    const helperNote = String(formData.get('helperNote') || '').trim();
    const paymentSource = helperToken
      ? 'Helper_Float'
      : String(formData.get('paymentSource') || 'Helper_Float').trim() || 'Helper_Float';
    const rawTotal = String(formData.get('receiptTotalSgd') || '').trim();
    const preEnteredTotal = rawTotal && !isNaN(Number(rawTotal)) && Number(rawTotal) > 0 ? Number(rawTotal) : null;

    const savedImages: { filename: string; mimeType: string; base64: string }[] = [];
    for (const key of ['photo1', 'photo2', 'photo3']) {
      const file = formData.get(key);
      if (file && file instanceof File && file.size > 0) {
        savedImages.push(await saveUploadedFile(file));
      }
    }

    if (savedImages.length === 0 && !helperNote && !preEnteredTotal) {
      return NextResponse.json(
        { error: 'Please attach at least 1 receipt photo, or enter a wet market cash amount/note.' },
        { status: 400 }
      );
    }

    const code = `RCP-${crypto.randomBytes(4).toString('hex')}`;
    const receipt = await prisma.receipt.create({
      data: {
        householdId: household.id,
        code,
        photo1: savedImages[0]?.filename || '',
        photo2: savedImages[1]?.filename || '',
        photo3: savedImages[2]?.filename || '',
        helperNote,
        paymentSource,
        receiptTotalSgd: preEnteredTotal,
        scanStatus: 'Pending_Scan',
      },
    });

    // Run Gemini Vision OCR inline (~3-6s) so user gets immediate updated balance & items!
    await processReceiptWithAi({
      householdId: household.id,
      receiptId: receipt.id,
      images: savedImages.map((img) => ({ mimeType: img.mimeType, base64: img.base64 })),
      helperNote,
      preEnteredTotal,
      paymentSource,
    });

    const updated = await prisma.receipt.findUnique({
      where: { id: receipt.id },
      include: { lineItems: { include: { ingredient: true } } },
    });

    return NextResponse.json({ receipt: updated }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
