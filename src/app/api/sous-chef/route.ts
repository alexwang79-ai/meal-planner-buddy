import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveHousehold, parseHealthProfile } from '@/lib/household';
import { runSousChefChat, SousChefRecipeDraft } from '@/lib/ai/sousChef';
import { calcRecipePortionCostSgd } from '@/lib/calculations';

export async function POST(request: Request) {
  try {
    const household = await getActiveHousehold();
    const body = await request.json();
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const sourceUrl = typeof body.sourceUrl === 'string' ? body.sourceUrl.trim() : undefined;

    if (messages.length === 0) {
      return NextResponse.json({ error: 'Please enter a prompt or URL.' }, { status: 400 });
    }

    const ingredients = await prisma.ingredient.findMany({
      where: { householdId: household.id },
      orderBy: { code: 'asc' },
    });

    const result = await runSousChefChat({
      householdId: household.id,
      healthProfile: parseHealthProfile(household.healthProfileJson),
      ingredientsCatalog: ingredients.map((i) => ({
        code: i.code,
        itemName: i.itemName,
        category: i.category,
        defaultUom: i.defaultUom,
        estUnitCostSgd: i.estUnitCostSgd,
      })),
      messages,
      sourceUrl,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

/**
 * 1-Click Inject: Creates any newly approved Master Ingredients + Recipe + RecipeIngredients,
 * and optionally schedules it straight onto a Calendar slot!
 */
export async function PUT(request: Request) {
  try {
    const household = await getActiveHousehold();
    const body = await request.json();
    const draft = body.recipeDraft as SousChefRecipeDraft | undefined;
    const schedule = body.schedule as
      | { date: string; mealSlot: string; prepType: string; targetPortions: number }
      | undefined;

    if (!draft || !draft.name?.trim()) {
      return NextResponse.json({ error: 'Valid recipe draft is required.' }, { status: 400 });
    }

    const existingIngredients = await prisma.ingredient.findMany({
      where: { householdId: household.id },
    });
    const byCode = new Map(existingIngredients.map((i) => [i.code.toUpperCase(), i]));
    const byName = new Map(existingIngredients.map((i) => [i.itemName.toLowerCase(), i]));
    let ingCounter = existingIngredients.length;

    const resolvedIngredients: {
      ingredientId: string;
      qtyPerBasePortion: number;
      uom: string;
      category: string;
      sourceStore: string;
    }[] = [];

    const createdNewIngredients: string[] = [];

    for (const item of draft.ingredients || []) {
      let ing =
        byCode.get(String(item.ingredientCode || '').trim().toUpperCase()) ||
        byName.get(String(item.itemName || '').trim().toLowerCase());

      if (!ing) {
        ingCounter++;
        const newCode = `ING-${String(ingCounter).padStart(3, '0')}`;
        const safeCode = byCode.has(newCode) ? `ING-${Date.now().toString().slice(-4)}` : newCode;
        ing = await prisma.ingredient.create({
          data: {
            householdId: household.id,
            code: safeCode,
            category: item.category || 'Pantry_Staple',
            itemName: item.itemName.trim(),
            defaultUom: item.uom || 'g',
            estUnitCostSgd: Number(item.estUnitCostSgd || 0.01),
          },
        });
        byCode.set(ing.code.toUpperCase(), ing);
        byName.set(ing.itemName.toLowerCase(), ing);
        createdNewIngredients.push(`${ing.code}: ${ing.itemName}`);
      }

      resolvedIngredients.push({
        ingredientId: ing.id,
        qtyPerBasePortion: Number(item.qtyPerBasePortion || 0),
        uom: item.uom || ing.defaultUom,
        category: item.category || ing.category,
        sourceStore: item.sourceStore || 'FairPrice',
      });
    }

    const recCode = `REC-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const recipe = await prisma.recipe.create({
      data: {
        householdId: household.id,
        code: recCode,
        name: draft.name.trim(),
        cuisineCategory: draft.cuisineCategory === 'Western' ? 'Western' : 'Asian',
        courseType: draft.courseType === 'Side' ? 'Side' : 'Main',
        baseServings: Math.max(1, Number(draft.baseServings || 1)),
        kcalPerPortion: Number(draft.kcalPerPortion || 0),
        proteinGPerPortion: Number(draft.proteinGPerPortion || 0),
        carbGPerPortion: Number(draft.carbGPerPortion || 0),
        fatGPerPortion: Number(draft.fatGPerPortion || 0),
        prepTimeMin: Math.round(Number(draft.prepTimeMin || 10)),
        cookTimeMin: Math.round(Number(draft.cookTimeMin || 20)),
        helperVideoUrl: (draft.helperVideoUrl || '').trim(),
        helperSopNotes: (draft.helperSopNotes || '').trim(),
        status: 'Active Rotation',
        ingredients: {
          create: resolvedIngredients.map((ri) => ({
            householdId: household.id,
            ...ri,
          })),
        },
      },
      include: { ingredients: { include: { ingredient: true } } },
    });

    if (schedule?.date) {
      await prisma.mealSchedule.create({
        data: {
          householdId: household.id,
          date: schedule.date,
          mealSlot: schedule.mealSlot || 'Dinner',
          prepType: schedule.prepType || 'Fresh Cook',
          recipeId: recipe.id,
          targetPortions: Math.max(0.5, Number(schedule.targetPortions || 2)),
          status: 'Planned',
        },
      });
    }

    return NextResponse.json(
      {
        recipe: {
          ...recipe,
          estPortionCostSgd: calcRecipePortionCostSgd(recipe.ingredients, recipe.baseServings),
        },
        createdNewIngredients,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
