import { HealthProfile } from '../constants';
import { callGeminiJson, GeminiPart } from './gemini';

export interface MissingIngredientProposal {
  rawName: string;
  qtyPerBasePortion: number;
  uom: 'g' | 'ml' | 'piece';
  suggestedSubstituteCode: string | null;
  suggestedSubstituteName: string | null;
  proposedNewItemName: string;
  proposedCategory: string;
  proposedDefaultUom: 'g' | 'ml' | 'piece';
  proposedSourceStore: string;
  proposedEstUnitCostSgd: number;
  reason: string;
}

export interface RecipeDraftIngredient {
  ingredientCode: string;
  itemName: string;
  qtyPerBasePortion: number;
  uom: 'g' | 'ml' | 'piece';
  category: string;
  sourceStore: string;
  isNew?: boolean;
  estUnitCostSgd?: number;
}

export interface SousChefRecipeDraft {
  name: string;
  cuisineCategory: string;
  courseType: string;
  baseServings: number;
  kcalPerPortion: number;
  proteinGPerPortion: number;
  carbGPerPortion: number;
  fatGPerPortion: number;
  prepTimeMin: number;
  cookTimeMin: number;
  helperVideoUrl: string;
  helperSopNotes: string;
  ingredients: RecipeDraftIngredient[];
}

export interface SousChefResponse {
  assistantMessage: string;
  mode: 'needs_ingredient_decision' | 'recipe_ready' | 'chat';
  missingIngredients: MissingIngredientProposal[];
  recipeDraft: SousChefRecipeDraft | null;
}

export function isYouTubeUrl(url: string): boolean {
  return /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)/i.test(url);
}

async function fetchExternalSourceContext(sourceUrl: string): Promise<{
  youtubeUri?: string;
  textContext: string;
}> {
  const cleanUrl = sourceUrl.trim();
  if (!cleanUrl) return { textContext: '' };

  if (isYouTubeUrl(cleanUrl)) {
    let meta = '';
    try {
      const oembed = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(cleanUrl)}&format=json`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (oembed.ok) {
        const data = (await oembed.json()) as { title?: string; author_name?: string };
        meta = `YouTube Video Title: ${data.title || 'Unknown'} | Channel: ${data.author_name || 'Unknown'}`;
      }
    } catch {
      // ignore oembed failure; Gemini can still inspect the YouTube URL directly
    }
    return {
      youtubeUri: cleanUrl,
      textContext: `SOURCE YOUTUBE URL: ${cleanUrl}\n${meta}`,
    };
  }

  // Standard recipe webpage URL
  try {
    const res = await fetch(cleanUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MealPlannerSousChef/3.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return { textContext: `SOURCE URL: ${cleanUrl} (Could not fetch HTTP ${res.status}; infer best from URL or ask user.)` };
    }
    const html = await res.text();

    // Extract JSON-LD Recipe blocks if present (cleanest structured recipe data!)
    const ldBlocks: string[] = [];
    const ldRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let m: RegExpExecArray | null;
    while ((m = ldRegex.exec(html)) !== null) {
      if (m[1].toLowerCase().includes('recipe')) {
        ldBlocks.push(m[1].trim().slice(0, 8000));
      }
    }

    const strippedText = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 10000);

    return {
      textContext: [
        `SOURCE WEBPAGE URL: ${cleanUrl}`,
        ldBlocks.length > 0 ? `STRUCTURED RECIPE JSON-LD:\n${ldBlocks.join('\n')}` : '',
        `PAGE TEXT EXCERPT:\n${strippedText}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
    };
  } catch (err) {
    return {
      textContext: `SOURCE URL: ${cleanUrl} (Fetch failed: ${(err as Error).message})`,
    };
  }
}

export async function runSousChefChat(params: {
  householdId: string;
  healthProfile: HealthProfile;
  ingredientsCatalog: {
    code: string;
    itemName: string;
    category: string;
    defaultUom: string;
    estUnitCostSgd: number;
  }[];
  messages: { role: 'user' | 'model'; text: string }[];
  sourceUrl?: string;
}): Promise<SousChefResponse> {
  const catalogLines = params.ingredientsCatalog
    .map(
      (i) =>
        `${i.code} | ${i.itemName} | ${i.defaultUom} | ${i.category} | $${i.estUnitCostSgd.toFixed(4)}/${i.defaultUom}`
    )
    .join('\n');

  const systemInstruction = [
    'You are "Sous-Chef Buddy," an expert collaborative recipe creation and adaptation AI built directly into Meal Planner Buddy (Singapore, SGD).',
    '',
    'HOUSEHOLD HEALTH & DIETARY PROFILE:',
    `- Household: ${params.healthProfile.householdSummary}`,
    `- Daily Targets: <= ${params.healthProfile.dailyKcalMax} kcal | ${params.healthProfile.dailyProteinMin}–${params.healthProfile.dailyProteinMax}g Protein | <= ${params.healthProfile.dailyCarbMax}g Carbs | ${params.healthProfile.dailyFatMin}–${params.healthProfile.dailyFatMax}g Fat`,
    `- Dietary Rules: ${params.healthProfile.dietaryRules}`,
    `- Logistics & SOP Style: ${params.healthProfile.logisticsNotes}`,
    '',
    'CRITICAL PROTOCOLS:',
    '1. BASE PORTION RULE: ALWAYS normalize recipe quantities and macros down to 1 Base Portion (baseServings = 1) so the app scales portions cleanly.',
    '2. MASTER INGREDIENT DICTIONARY PROTOCOL:',
    '   - Match every ingredient strictly to an existing code, itemName, and defaultUom (g, ml, or piece) from MASTER_INGREDIENT_DICT whenever possible.',
    '   - If the recipe needs an ingredient NOT in MASTER_INGREDIENT_DICT AND the user has NOT yet told you whether to substitute or add it:',
    '     * Set mode = "needs_ingredient_decision".',
    '     * Populate missingIngredients[] with each unmatched ingredient, including the closest sensible substitute from MASTER_INGREDIENT_DICT (suggestedSubstituteCode + suggestedSubstituteName) AND a clean proposal to add it as a new ingredient (Item_Name in "Group, Name" style like "Veg, Bok Choy" or "Pantry, Miso Paste", category, defaultUom in g/ml/piece, Singapore store FairPrice/CS Fresh, and realistic Singapore SGD estUnitCostSgd per 1 g/ml/piece).',
    '     * ALSO still provide a best-effort recipeDraft so the user can preview the full dish while deciding!',
    '     * In assistantMessage, concisely ask whether they want to substitute with an existing item or add the new ingredient(s).',
    '   - Once all ingredients are resolved (or user explicitly confirmed substitutions / adding new items in chat), set mode = "recipe_ready" with missingIngredients = [] and complete recipeDraft (for approved new items, set isNew = true, ingredientCode = "NEW", and include estUnitCostSgd).',
    '3. STRICT CATEGORIZATION RULE: courseType MUST strictly be either "Main" or "Side", and cuisineCategory MUST strictly be either "Asian" or "Western". Never output any other courseType (no Soup/Carb/Breakfast/Dessert — classify sides/salads/veg/carbs as "Side" and primary protein/entree dishes as "Main") or cuisineCategory.',
    '4. HELPER SOP FORMAT: Write helperSopNotes cleanly with "PREP STEPS:\\n1. ..." and "\\n\\nCOOKING STEPS:\\n..." so a household helper can execute effortlessly. Preserve source YouTube URL in helperVideoUrl if provided.',
    '5. Return ONLY valid JSON matching the schema.',
    '',
    'MASTER_INGREDIENT_DICT (code | itemName | defaultUom | category | estUnitCostSgd):',
    catalogLines,
  ].join('\n');

  let urlContext: { youtubeUri?: string; textContext: string } = { textContext: '' };
  if (params.sourceUrl?.trim()) {
    urlContext = await fetchExternalSourceContext(params.sourceUrl.trim());
  }

  const contents = params.messages.map((m, idx) => {
    const parts: GeminiPart[] = [];
    const isLastUser = idx === params.messages.length - 1 && m.role === 'user';
    if (isLastUser && urlContext.textContext) {
      parts.push({ text: `${urlContext.textContext}\n\nUSER MESSAGE:\n${m.text}` });
      if (urlContext.youtubeUri) {
        parts.push({ fileData: { fileUri: urlContext.youtubeUri, mimeType: 'video/mp4' } });
      }
    } else {
      parts.push({ text: m.text });
    }
    return { role: m.role, parts };
  });

  const responseSchema = {
    type: 'OBJECT',
    properties: {
      assistantMessage: { type: 'STRING' },
      mode: { type: 'STRING', enum: ['needs_ingredient_decision', 'recipe_ready', 'chat'] },
      missingIngredients: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            rawName: { type: 'STRING' },
            qtyPerBasePortion: { type: 'NUMBER' },
            uom: { type: 'STRING', enum: ['g', 'ml', 'piece'] },
            suggestedSubstituteCode: { type: 'STRING', nullable: true },
            suggestedSubstituteName: { type: 'STRING', nullable: true },
            proposedNewItemName: { type: 'STRING' },
            proposedCategory: {
              type: 'STRING',
              enum: ['Lean_Protein', 'Fibrous_Veg', 'Healthy_Fat', 'Complex_Carb', 'Pantry_Staple'],
            },
            proposedDefaultUom: { type: 'STRING', enum: ['g', 'ml', 'piece'] },
            proposedSourceStore: { type: 'STRING' },
            proposedEstUnitCostSgd: { type: 'NUMBER' },
            reason: { type: 'STRING' },
          },
          required: [
            'rawName',
            'qtyPerBasePortion',
            'uom',
            'proposedNewItemName',
            'proposedCategory',
            'proposedDefaultUom',
            'proposedSourceStore',
            'proposedEstUnitCostSgd',
            'reason',
          ],
        },
      },
      recipeDraft: {
        type: 'OBJECT',
        nullable: true,
        properties: {
          name: { type: 'STRING' },
          cuisineCategory: { type: 'STRING', enum: ['Asian', 'Western'] },
          courseType: { type: 'STRING', enum: ['Main', 'Side'] },
          baseServings: { type: 'NUMBER' },
          kcalPerPortion: { type: 'NUMBER' },
          proteinGPerPortion: { type: 'NUMBER' },
          carbGPerPortion: { type: 'NUMBER' },
          fatGPerPortion: { type: 'NUMBER' },
          prepTimeMin: { type: 'NUMBER' },
          cookTimeMin: { type: 'NUMBER' },
          helperVideoUrl: { type: 'STRING' },
          helperSopNotes: { type: 'STRING' },
          ingredients: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                ingredientCode: { type: 'STRING' },
                itemName: { type: 'STRING' },
                qtyPerBasePortion: { type: 'NUMBER' },
                uom: { type: 'STRING', enum: ['g', 'ml', 'piece'] },
                category: { type: 'STRING' },
                sourceStore: { type: 'STRING' },
                isNew: { type: 'BOOLEAN', nullable: true },
                estUnitCostSgd: { type: 'NUMBER', nullable: true },
              },
              required: ['ingredientCode', 'itemName', 'qtyPerBasePortion', 'uom', 'category', 'sourceStore'],
            },
          },
        },
        required: [
          'name',
          'cuisineCategory',
          'courseType',
          'baseServings',
          'kcalPerPortion',
          'proteinGPerPortion',
          'carbGPerPortion',
          'fatGPerPortion',
          'prepTimeMin',
          'cookTimeMin',
          'helperVideoUrl',
          'helperSopNotes',
          'ingredients',
        ],
      },
    },
    required: ['assistantMessage', 'mode', 'missingIngredients'],
  };

  try {
    return await callGeminiJson<SousChefResponse>({
      householdId: params.householdId,
      feature: 'sous_chef',
      systemInstruction,
      contents,
      responseSchema,
      temperature: 0.3,
    });
  } catch (err) {
    // If passing fileData YouTube URI fails on a specific model/region, retry cleanly with text/oEmbed only
    if (urlContext.youtubeUri) {
      const textOnlyContents = contents.map((c) => ({
        role: c.role,
        parts: c.parts.filter((p) => Boolean(p.text)),
      }));
      return await callGeminiJson<SousChefResponse>({
        householdId: params.householdId,
        feature: 'sous_chef',
        systemInstruction,
        contents: textOnlyContents,
        responseSchema,
        temperature: 0.3,
      });
    }
    throw err;
  }
}
