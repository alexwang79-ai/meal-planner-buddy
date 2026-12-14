import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { calcRecipePortionCostSgd } from '@/lib/calculations';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json();

  const existing = await prisma.recipe.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Recipe not found' }, { status: 404 });
  }

  const data: Record<string, unknown> = {};
  if (typeof body.name === 'string') data.name = body.name.trim();
  if (typeof body.cuisineCategory === 'string') data.cuisineCategory = body.cuisineCategory.trim();
  if (typeof body.courseType === 'string') data.courseType = body.courseType.trim();
  if (body.baseServings !== undefined) data.baseServings = Math.max(1, Number(body.baseServings || 1));
  if (body.kcalPerPortion !== undefined) data.kcalPerPortion = Number(body.kcalPerPortion || 0);
  if (body.proteinGPerPortion !== undefined) data.proteinGPerPortion = Number(body.proteinGPerPortion || 0);
  if (body.carbGPerPortion !== undefined) data.carbGPerPortion = Number(body.carbGPerPortion || 0);
  if (body.fatGPerPortion !== undefined) data.fatGPerPortion = Number(body.fatGPerPortion || 0);
  if (body.prepTimeMin !== undefined) data.prepTimeMin = Math.round(Number(body.prepTimeMin || 0));
  if (body.cookTimeMin !== undefined) data.cookTimeMin = Math.round(Number(body.cookTimeMin || 0));
  if (typeof body.helperVideoUrl === 'string') data.helperVideoUrl = body.helperVideoUrl.trim();
  if (typeof body.helperSopNotes === 'string') data.helperSopNotes = body.helperSopNotes.trim();
  if (typeof body.status === 'string') data.status = body.status.trim();

  if (Array.isArray(body.ingredients)) {
    await prisma.recipeIngredient.deleteMany({ where: { recipeId: id } });
    for (const i of body.ingredients) {
      if (!i.ingredientId) continue;
      await prisma.recipeIngredient.create({
        data: {
          householdId: existing.householdId,
          recipeId: id,
          ingredientId: i.ingredientId,
          qtyPerBasePortion: Number(i.qtyPerBasePortion || 0),
          uom: String(i.uom || 'g'),
          category: String(i.category || 'Pantry_Staple'),
          sourceStore: String(i.sourceStore || 'FairPrice'),
        },
      });
    }
  }

  const recipe = await prisma.recipe.update({
    where: { id },
    data,
    include: { ingredients: { include: { ingredient: true } } },
  });

  return NextResponse.json({
    recipe: {
      ...recipe,
      estPortionCostSgd: calcRecipePortionCostSgd(recipe.ingredients, recipe.baseServings),
    },
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  await prisma.recipe.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
