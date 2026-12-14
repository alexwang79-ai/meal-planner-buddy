import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getHouseholdByHelperToken } from '@/lib/household';
import { computeFloatSummary, roundTo } from '@/lib/calculations';

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const household = await getHouseholdByHelperToken(token);
  if (!household) {
    return NextResponse.json({ error: 'Invalid or expired Helper Portal link.' }, { status: 404 });
  }

  const [scheduleRows, groceryRows, topUps, allReceipts] = await Promise.all([
    prisma.mealSchedule.findMany({
      where: { householdId: household.id },
      include: {
        recipe: {
          include: {
            ingredients: { include: { ingredient: true } },
            translations: true,
          },
        },
      },
      orderBy: [{ date: 'desc' }, { targetTime: 'asc' }],
      take: 150,
    }),
    prisma.groceryListItem.findMany({
      where: { householdId: household.id },
      include: { ingredient: true },
      orderBy: [{ checkedOff: 'asc' }, { ingredient: { category: 'asc' } }, { ingredient: { itemName: 'asc' } }],
    }),
    prisma.floatTopUp.findMany({
      where: { householdId: household.id },
      select: { amountSgd: true },
    }),
    prisma.receipt.findMany({
      where: { householdId: household.id },
      orderBy: { submittedAt: 'desc' },
    }),
  ]);

  const floatSummary = computeFloatSummary(topUps, allReceipts, household.lowFloatThresholdSgd);

  // Helper-safe receipts (only Helper_Float and non-Deleted, shielded status!)
  const helperReceipts = allReceipts
    .filter((r) => r.paymentSource === 'Helper_Float' && r.scanStatus !== 'Deleted')
    .slice(0, 40)
    .map((r) => ({
      id: r.id,
      receiptDate: r.receiptDate,
      submittedAt: r.submittedAt,
      storeName: r.storeName || 'New Receipt',
      photo1: r.photo1,
      receiptTotalSgd: r.receiptTotalSgd,
      // Helper status shield: never expose internal Needs_Review noise
      helperStatus:
        r.scanStatus === 'Error'
          ? 'retake'
          : r.receiptTotalSgd !== null
            ? 'logged'
            : 'reading',
    }));

  const meals = scheduleRows.map((m) => {
    const translations: Record<string, { name: string; sop: string }> = {};
    for (const tr of m.recipe.translations) {
      translations[tr.language] = { name: tr.translatedName, sop: tr.translatedSop };
    }
    return {
      id: m.id,
      date: m.date,
      targetTime: m.targetTime,
      mealSlot: m.mealSlot,
      prepType: m.prepType,
      targetPortions: m.targetPortions,
      notes: m.notes,
      recipeId: m.recipeId,
      recipeName: m.recipe.name,
      cuisineCategory: m.recipe.cuisineCategory,
      courseType: m.recipe.courseType,
      prepTimeMin: m.recipe.prepTimeMin,
      cookTimeMin: m.recipe.cookTimeMin,
      helperVideoUrl: m.recipe.helperVideoUrl,
      helperSopNotes: m.recipe.helperSopNotes,
      translations,
      scaledIngredients: m.recipe.ingredients.map((ri) => ({
        itemName: ri.ingredient.itemName,
        uom: ri.uom || ri.ingredient.defaultUom,
        scaledQty: roundTo((ri.qtyPerBasePortion / Math.max(1, m.recipe.baseServings)) * m.targetPortions, 1),
        sourceStore: ri.sourceStore,
      })),
    };
  });

  return NextResponse.json({
    householdName: household.name,
    shoppingControl: {
      startDate: household.groceryStartDate,
      endDate: household.groceryEndDate,
      generalShoppingNotes: household.generalShoppingNotes,
    },
    meals,
    groceryItems: groceryRows.map((g) => ({
      id: g.id,
      itemName: g.ingredient.itemName,
      category: g.ingredient.category,
      totalNeeded: g.totalNeeded,
      inPantry: g.inPantry,
      amountToBuy: g.amountToBuy,
      uom: g.uom,
      relatedRecipes: g.relatedRecipes,
      sourceStore: g.sourceStore,
      checkedOff: g.checkedOff,
    })),
    floatSummary,
    receipts: helperReceipts,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const household = await getHouseholdByHelperToken(token);
  if (!household) {
    return NextResponse.json({ error: 'Invalid link.' }, { status: 403 });
  }
  const body = await request.json();
  if (!body.groceryItemId) {
    return NextResponse.json({ error: 'groceryItemId required' }, { status: 400 });
  }
  const item = await prisma.groceryListItem.findFirst({
    where: { id: String(body.groceryItemId), householdId: household.id },
  });
  if (!item) return NextResponse.json({ error: 'Item not found' }, { status: 404 });

  const updated = await prisma.groceryListItem.update({
    where: { id: item.id },
    data: { checkedOff: Boolean(body.checkedOff) },
  });
  return NextResponse.json({ item: updated });
}
