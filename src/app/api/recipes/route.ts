import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveHousehold } from '@/lib/household';
import { calcRecipePortionCostSgd } from '@/lib/calculations';

export async function GET() {
  const household = await getActiveHousehold();
  const recipes = await prisma.recipe.findMany({
    where: { householdId: household.id },
    include: {
      ingredients: {
        include: { ingredient: true },
        orderBy: { category: 'asc' },
      },
    },
    orderBy: [{ status: 'asc' }, { name: 'asc' }],
  });

  const enriched = recipes.map((r) => ({
    ...r,
    estPortionCostSgd: calcRecipePortionCostSgd(r.ingredients, r.baseServings),
  }));

  return NextResponse.json({ recipes: enriched });
}

export async function POST(request: Request) {
  const household = await getActiveHousehold();
  const body = await request.json();

  const name = String(body.name || '').trim();
  if (!name) {
    return NextResponse.json({ error: 'Recipe name is required.' }, { status: 400 });
  }

  let code = String(body.code || '').trim();
  if (!code) {
    code = `REC-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  }

  const ingList = Array.isArray(body.ingredients) ? body.ingredients : [];

  const recipe = await prisma.recipe.create({
    data: {
      householdId: household.id,
      code,
      name,
      cuisineCategory: String(body.cuisineCategory || 'Asian').trim(),
      courseType: String(body.courseType || 'Main').trim(),
      baseServings: Math.max(1, Number(body.baseServings || 1)),
      kcalPerPortion: Number(body.kcalPerPortion || 0),
      proteinGPerPortion: Number(body.proteinGPerPortion || 0),
      carbGPerPortion: Number(body.carbGPerPortion || 0),
      fatGPerPortion: Number(body.fatGPerPortion || 0),
      prepTimeMin: Math.round(Number(body.prepTimeMin || 10)),
      cookTimeMin: Math.round(Number(body.cookTimeMin || 20)),
      helperVideoUrl: String(body.helperVideoUrl || '').trim(),
      helperSopNotes: String(body.helperSopNotes || '').trim(),
      status: String(body.status || 'Active Rotation').trim(),
      ingredients: {
        create: ingList
          .filter((i: { ingredientId?: string }) => i.ingredientId)
          .map((i: { ingredientId: string; qtyPerBasePortion: number; uom?: string; category?: string; sourceStore?: string }) => ({
            householdId: household.id,
            ingredientId: i.ingredientId,
            qtyPerBasePortion: Number(i.qtyPerBasePortion || 0),
            uom: String(i.uom || 'g'),
            category: String(i.category || 'Pantry_Staple'),
            sourceStore: String(i.sourceStore || 'FairPrice'),
          })),
      },
    },
    include: {
      ingredients: { include: { ingredient: true } },
    },
  });

  return NextResponse.json(
    {
      recipe: {
        ...recipe,
        estPortionCostSgd: calcRecipePortionCostSgd(recipe.ingredients, recipe.baseServings),
      },
    },
    { status: 201 }
  );
}
