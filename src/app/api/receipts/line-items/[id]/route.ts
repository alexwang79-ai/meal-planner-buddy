import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getTodaySgDate, normalizeRawKey, roundTo } from '@/lib/calculations';
import { syncApprovedLineItemToLogs } from '@/lib/ai/receiptOcr';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json();

  const existing = await prisma.receiptLineItem.findUnique({
    where: { id },
    include: { receipt: true },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Line item not found.' }, { status: 404 });
  }

  const classification = String(body.itemClassification ?? existing.itemClassification);
  const ingredientId =
    classification === 'Non_Meal'
      ? null
      : body.ingredientId !== undefined
        ? body.ingredientId || null
        : existing.ingredientId;
  const baseQty =
    classification === 'Non_Meal'
      ? null
      : body.baseQty !== undefined
        ? Number(body.baseQty) || null
        : existing.baseQty;
  const lineTotalSgd = body.lineTotalSgd !== undefined ? Number(body.lineTotalSgd) : existing.lineTotalSgd;
  const reviewStatus = String(body.reviewStatus ?? existing.reviewStatus);
  const saveAsAlias = body.saveAsAlias !== undefined ? Boolean(body.saveAsAlias) : true;

  const updated = await prisma.receiptLineItem.update({
    where: { id },
    data: {
      itemClassification: classification,
      ingredientId,
      baseQty,
      lineTotalSgd,
      reviewStatus,
      reviewReason: reviewStatus === 'Approved' || reviewStatus === 'Ignored' ? '' : existing.reviewReason,
      matchSource: reviewStatus === 'Approved' ? 'Manual_Review' : existing.matchSource,
      saveAsAlias: false,
    },
    include: { ingredient: true },
  });

  // 1. Save learned SKU alias if requested
  if (saveAsAlias && (reviewStatus === 'Approved' || reviewStatus === 'Ignored')) {
    const normKey = normalizeRawKey(existing.rawReceiptText);
    if (normKey) {
      const perPackQty =
        classification === 'Meal_Ingredient' && baseQty && baseQty > 0
          ? roundTo(baseQty / (existing.rawQty > 0 ? existing.rawQty : 1), 3)
          : null;
      await prisma.receiptItemAlias.upsert({
        where: {
          householdId_normalizedRawKey_storeScope: {
            householdId: existing.householdId,
            normalizedRawKey: normKey,
            storeScope: 'ALL',
          },
        },
        update: {
          itemClassification: classification,
          ingredientId,
          defaultPackBaseQty: perPackQty,
          defaultBaseUom: updated.ingredient?.defaultUom || '',
          lastUsed: getTodaySgDate(),
        },
        create: {
          householdId: existing.householdId,
          normalizedRawKey: normKey,
          storeScope: 'ALL',
          itemClassification: classification,
          ingredientId,
          defaultPackBaseQty: perPackQty,
          defaultBaseUom: updated.ingredient?.defaultUom || '',
          timesMatched: 1,
          lastUsed: getTodaySgDate(),
        },
      });
    }
  }

  // 2. Sync to Price_History, Inventory_Transactions & Pantry_Inventory
  if (reviewStatus === 'Approved' && classification === 'Meal_Ingredient' && ingredientId && baseQty && baseQty > 0) {
    await syncApprovedLineItemToLogs(id);
  }

  // 3. Auto-upgrade parent receipt to Verified if 0 flagged items remain
  const remainingFlagged = await prisma.receiptLineItem.count({
    where: { receiptId: existing.receiptId, reviewStatus: 'Needs_Review' },
  });
  if (
    remainingFlagged === 0 &&
    existing.receipt.scanStatus === 'Needs_Review' &&
    !existing.receipt.scanNotes.includes('Possible duplicate')
  ) {
    await prisma.receipt.update({
      where: { id: existing.receiptId },
      data: { scanStatus: 'Verified' },
    });
  }

  return NextResponse.json({ lineItem: updated });
}
