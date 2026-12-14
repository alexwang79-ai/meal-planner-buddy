import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveHousehold } from '@/lib/household';
import { calcMealCostSgd, calcRecipePortionCostSgd, isLeftoverOrReheat, roundTo } from '@/lib/calculations';

async function computePeriodCost(householdId: string, startDate: string, endDate: string): Promise<number> {
  if (!startDate || !endDate) return 0;
  const meals = await prisma.mealSchedule.findMany({
    where: { householdId, date: { gte: startDate, lte: endDate } },
    include: {
      recipe: { include: { ingredients: { include: { ingredient: true } } } },
    },
  });
  return roundTo(
    meals.reduce((sum, m) => {
      const portionCost = calcRecipePortionCostSgd(m.recipe.ingredients, m.recipe.baseServings);
      return sum + calcMealCostSgd(portionCost, m.targetPortions, m.prepType, m.notes);
    }, 0),
    2
  );
}

export async function GET() {
  const household = await getActiveHousehold();
  const [items, totalMealPlanCostSgd] = await Promise.all([
    prisma.groceryListItem.findMany({
      where: { householdId: household.id },
      include: { ingredient: true },
      orderBy: [{ checkedOff: 'asc' }, { ingredient: { category: 'asc' } }, { ingredient: { itemName: 'asc' } }],
    }),
    computePeriodCost(household.id, household.groceryStartDate, household.groceryEndDate),
  ]);

  return NextResponse.json({
    control: {
      startDate: household.groceryStartDate,
      endDate: household.groceryEndDate,
      generalShoppingNotes: household.generalShoppingNotes,
      pantryDeductionEnabled: household.pantryDeductionEnabled,
      totalMealPlanCostSgd,
    },
    items: items.map((i) => ({
      id: i.id,
      ingredientId: i.ingredientId,
      code: i.ingredient.code,
      itemName: i.ingredient.itemName,
      category: i.ingredient.category,
      totalNeeded: i.totalNeeded,
      inPantry: i.inPantry,
      amountToBuy: i.amountToBuy,
      uom: i.uom,
      relatedRecipes: i.relatedRecipes,
      sourceStore: i.sourceStore,
      checkedOff: i.checkedOff,
    })),
  });
}

export async function POST(request: Request) {
  const household = await getActiveHousehold();
  const body = await request.json();

  const startDate = String(body.startDate || household.groceryStartDate || '').trim();
  const endDate = String(body.endDate || household.groceryEndDate || '').trim();
  const generalShoppingNotes =
    typeof body.generalShoppingNotes === 'string'
      ? body.generalShoppingNotes.trim()
      : household.generalShoppingNotes;

  if (!startDate || !endDate) {
    return NextResponse.json({ error: 'Start date and end date are required.' }, { status: 400 });
  }

  await prisma.household.update({
    where: { id: household.id },
    data: {
      groceryStartDate: startDate,
      groceryEndDate: endDate,
      generalShoppingNotes,
    },
  });

  const [meals, pantryRows] = await Promise.all([
    prisma.mealSchedule.findMany({
      where: { householdId: household.id, date: { gte: startDate, lte: endDate } },
      include: {
        recipe: { include: { ingredients: { include: { ingredient: true } } } },
      },
    }),
    prisma.pantryInventory.findMany({ where: { householdId: household.id } }),
  ]);

  const pantryByIng = new Map(pantryRows.map((p) => [p.ingredientId, p.currentQty]));

  const agg = new Map<
    string,
    {
      ingredientId: string;
      totalNeeded: number;
      uom: string;
      relatedRecipes: Set<string>;
      sourceStore: string;
    }
  >();

  for (const meal of meals) {
    // Respect Leftover / Reheat exclusion rule!
    if (isLeftoverOrReheat(meal.prepType, meal.notes)) continue;

    const baseServings = Math.max(1, meal.recipe.baseServings);
    for (const ri of meal.recipe.ingredients) {
      const scaled = (ri.qtyPerBasePortion / baseServings) * meal.targetPortions;
      if (scaled <= 0) continue;

      const existing = agg.get(ri.ingredientId);
      if (existing) {
        existing.totalNeeded += scaled;
        existing.relatedRecipes.add(meal.recipe.code);
      } else {
        agg.set(ri.ingredientId, {
          ingredientId: ri.ingredientId,
          totalNeeded: scaled,
          uom: ri.uom || ri.ingredient.defaultUom,
          relatedRecipes: new Set([meal.recipe.code]),
          sourceStore: ri.sourceStore || 'FairPrice',
        });
      }
    }
  }

  await prisma.groceryListItem.deleteMany({ where: { householdId: household.id } });

  for (const entry of agg.values()) {
    const totalNeeded = roundTo(entry.totalNeeded, 1);
    const inPantry = roundTo(pantryByIng.get(entry.ingredientId) || 0, 1);
    const amountToBuy = household.pantryDeductionEnabled
      ? roundTo(Math.max(0, totalNeeded - inPantry), 1)
      : totalNeeded;

    await prisma.groceryListItem.create({
      data: {
        householdId: household.id,
        ingredientId: entry.ingredientId,
        totalNeeded,
        inPantry,
        amountToBuy,
        uom: entry.uom,
        relatedRecipes: Array.from(entry.relatedRecipes).join(', '),
        sourceStore: entry.sourceStore,
        checkedOff: false,
      },
    });
  }

  return GET();
}

export async function PATCH(request: Request) {
  const body = await request.json();
  if (!body.id) {
    return NextResponse.json({ error: 'Item id is required.' }, { status: 400 });
  }

  const updated = await prisma.groceryListItem.update({
    where: { id: String(body.id) },
    data: { checkedOff: Boolean(body.checkedOff) },
  });

  return NextResponse.json({ item: updated });
}
