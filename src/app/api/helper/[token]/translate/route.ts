import { NextResponse } from 'next/server';
import { getHouseholdByHelperToken } from '@/lib/household';
import { getTranslatedRecipe } from '@/lib/ai/translate';
import { HelperLanguage } from '@/lib/constants';

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const household = await getHouseholdByHelperToken(token);
    if (!household) {
      return NextResponse.json({ error: 'Invalid link.' }, { status: 403 });
    }
    const body = await request.json();
    const recipeId = String(body.recipeId || '');
    const language = (['en', 'tl', 'id'].includes(body.language) ? body.language : 'en') as HelperLanguage;
    if (!recipeId) {
      return NextResponse.json({ error: 'recipeId required.' }, { status: 400 });
    }
    const translated = await getTranslatedRecipe(household.id, recipeId, language);
    return NextResponse.json(translated);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
