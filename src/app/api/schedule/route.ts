import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveHousehold } from '@/lib/household';
import { calcMealCostSgd, calcRecipePortionCostSgd, roundTo } from '@/lib/calculations';

export async function GET(request: Request) {
  const household = await getActiveHousehold();
  const { searchParams } = new URL(request.url);
  const startDate = searchParams.get('startDate');
  const endDate = searchParams.get('endDate');

  const where: Record<string, unknown> = { householdId: household.id };
  if (startDate && endDate) {
    where.date = { gte: startDate, lte: endDate };
  }

  const rows = await prisma.mealSchedule.findMany({
    where,
    include: {
      recipe: {
        include: {
          ingredients: { include: { ingredient: true } },
        },
      },
    },
    orderBy: [{ date: 'desc' }, { targetTime: 'asc' }],
  });

  const meals = rows.map((m) => {
    const portionCostSgd = calcRecipePortionCostSgd(m.recipe.ingredients, m.recipe.baseServings);
    const totalMealCostSgd = calcMealCostSgd(portionCostSgd, m.targetPortions, m.prepType, m.notes);
    return {
      id: m.id,
      date: m.date,
      targetTime: m.targetTime,
      mealSlot: m.mealSlot,
      prepType: m.prepType,
      targetPortions: m.targetPortions,
      notes: m.notes,
      status: m.status,
      recipeId: m.recipeId,
      recipeCode: m.recipe.code,
      recipeName: m.recipe.name,
      cuisineCategory: m.recipe.cuisineCategory,
      courseType: m.recipe.courseType,
      helperVideoUrl: m.recipe.helperVideoUrl,
      helperSopNotes: m.recipe.helperSopNotes,
      kcalTotal: roundTo(m.recipe.kcalPerPortion * m.targetPortions, 0),
      proteinTotal: roundTo(m.recipe.proteinGPerPortion * m.targetPortions, 1),
      carbTotal: roundTo(m.recipe.carbGPerPortion * m.targetPortions, 1),
      fatTotal: roundTo(m.recipe.fatGPerPortion * m.targetPortions, 1),
      estPortionCostSgd: portionCostSgd,
      totalMealCostSgd,
      scaledIngredients: m.recipe.ingredients.map((ri) => ({
        ingredientId: ri.ingredientId,
        itemName: ri.ingredient.itemName,
        uom: ri.uom || ri.ingredient.defaultUom,
        scaledQty: roundTo((ri.qtyPerBasePortion / Math.max(1, m.recipe.baseServings)) * m.targetPortions, 1),
        sourceStore: ri.sourceStore,
      })),
    };
  });

  return NextResponse.json({ meals });
}

export async function POST(request: Request) {
  const household = await getActiveHousehold();
  const body = await request.json();

  if (!body.date || !body.recipeId) {
    return NextResponse.json({ error: 'date and recipeId are required.' }, { status: 400 });
  }

  const defaultTimes: Record<string, string> = {
    Breakfast: '08:00',
    Lunch: '12:30',
    Dinner: '18:00',
  };
  const mealSlot = ['Breakfast', 'Lunch', 'Dinner'].includes(body.mealSlot) ? body.mealSlot : 'Dinner';

  const meal = await prisma.mealSchedule.create({
    data: {
      householdId: household.id,
      date: String(body.date).trim(),
      targetTime: String(body.targetTime || defaultTimes[mealSlot] || '18:00'),
      mealSlot,
      prepType: String(body.prepType || 'Fresh Cook'),
      recipeId: String(body.recipeId),
      targetPortions: Math.max(0.5, Number(body.targetPortions || 1)),
      notes: String(body.notes || '').trim(),
      status: String(body.status || 'Planned'),
    },
  });

  return NextResponse.json({ meal }, { status: 201 });
}
