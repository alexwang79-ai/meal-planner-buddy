import { prisma } from './prisma';
import { getTodaySgDate } from './calculations';

const STARTER_INGREDIENTS = [
  { code: 'ING-001', category: 'Lean_Protein', itemName: 'Fish, White Fillet', defaultUom: 'g', estUnitCostSgd: 0.036 },
  { code: 'ING-002', category: 'Lean_Protein', itemName: 'Fish, Salmon Fillet', defaultUom: 'g', estUnitCostSgd: 0.045 },
  { code: 'ING-003', category: 'Lean_Protein', itemName: 'Chicken, Boneless Thigh', defaultUom: 'g', estUnitCostSgd: 0.016 },
  { code: 'ING-004', category: 'Lean_Protein', itemName: 'Chicken, Breast Fillet', defaultUom: 'g', estUnitCostSgd: 0.015 },
  { code: 'ING-005', category: 'Lean_Protein', itemName: 'Beef, Sliced Lean', defaultUom: 'g', estUnitCostSgd: 0.038 },
  { code: 'ING-006', category: 'Lean_Protein', itemName: 'Pork, Minced Lean', defaultUom: 'g', estUnitCostSgd: 0.018 },
  { code: 'ING-007', category: 'Lean_Protein', itemName: 'Shrimp, Whole Fresh', defaultUom: 'g', estUnitCostSgd: 0.024 },
  { code: 'ING-008', category: 'Lean_Protein', itemName: 'Eggs, Fresh Large', defaultUom: 'piece', estUnitCostSgd: 0.35 },
  { code: 'ING-009', category: 'Lean_Protein', itemName: 'Tofu, Silken / Firm', defaultUom: 'g', estUnitCostSgd: 0.005 },
  { code: 'ING-010', category: 'Fibrous_Veg', itemName: 'Veg, Kang Kong', defaultUom: 'g', estUnitCostSgd: 0.007 },
  { code: 'ING-011', category: 'Fibrous_Veg', itemName: 'Veg, Broccoli', defaultUom: 'g', estUnitCostSgd: 0.008 },
  { code: 'ING-012', category: 'Fibrous_Veg', itemName: 'Veg, Bok Choy', defaultUom: 'g', estUnitCostSgd: 0.007 },
  { code: 'ING-013', category: 'Fibrous_Veg', itemName: 'Veg, Onion', defaultUom: 'g', estUnitCostSgd: 0.004 },
  { code: 'ING-014', category: 'Fibrous_Veg', itemName: 'Aromatic, Ginger', defaultUom: 'g', estUnitCostSgd: 0.008 },
  { code: 'ING-015', category: 'Fibrous_Veg', itemName: 'Aromatic, Scallion', defaultUom: 'g', estUnitCostSgd: 0.012 },
  { code: 'ING-016', category: 'Fibrous_Veg', itemName: 'Aromatic, Cilantro', defaultUom: 'g', estUnitCostSgd: 0.015 },
  { code: 'ING-017', category: 'Pantry_Staple', itemName: 'Aromatic, Garlic', defaultUom: 'g', estUnitCostSgd: 0.008 },
  { code: 'ING-018', category: 'Pantry_Staple', itemName: 'Fruit, Lemon', defaultUom: 'piece', estUnitCostSgd: 0.85 },
  { code: 'ING-019', category: 'Healthy_Fat', itemName: 'Oil, Olive Extra Virgin', defaultUom: 'ml', estUnitCostSgd: 0.025 },
  { code: 'ING-020', category: 'Healthy_Fat', itemName: 'Oil, Cooking Neutral', defaultUom: 'ml', estUnitCostSgd: 0.006 },
  { code: 'ING-021', category: 'Healthy_Fat', itemName: 'Oil, Sesame Toasted', defaultUom: 'ml', estUnitCostSgd: 0.022 },
  { code: 'ING-022', category: 'Pantry_Staple', itemName: 'Sauce, Light Soy', defaultUom: 'ml', estUnitCostSgd: 0.007 },
  { code: 'ING-023', category: 'Pantry_Staple', itemName: 'Sauce, Oyster', defaultUom: 'ml', estUnitCostSgd: 0.008 },
  { code: 'ING-024', category: 'Pantry_Staple', itemName: 'Wine, Shaoxing Rice', defaultUom: 'ml', estUnitCostSgd: 0.012 },
  { code: 'ING-025', category: 'Complex_Carb', itemName: 'Grain, Mixed Brown Rice', defaultUom: 'g', estUnitCostSgd: 0.005 },
];

const STARTER_RECIPES = [
  {
    code: 'REC-S01',
    name: 'Cantonese Steamed White Fish Fillet',
    cuisineCategory: 'Asian',
    courseType: 'Main',
    baseServings: 1,
    kcalPerPortion: 370,
    proteinGPerPortion: 46,
    carbGPerPortion: 7,
    fatGPerPortion: 16,
    prepTimeMin: 10,
    cookTimeMin: 8,
    helperVideoUrl: '',
    helperSopNotes:
      'PREP STEPS:\n1. Pat fish fillet completely dry and drizzle with Shaoxing wine and white pepper.\n2. Fine-julienne ginger and scallions. Keep green scallion tops separate.\n3. Mix light soy sauce, 15ml warm water, and sesame oil in a small bowl.\n\nCOOKING STEPS:\n4. Bring steamer to a rolling boil over high heat.\n5. Place half the ginger on a heatproof plate, add fish, and top with remaining ginger.\n6. Steam 7–8 minutes until opaque and cooked through.\n7. Carefully pour off watery steaming liquid from the plate.\n8. Top with green scallions and cilantro. Drizzle hot cooking oil over aromatics, then pour soy sauce mixture around the plate edges.',
    ingredients: [
      { code: 'ING-001', qty: 250, uom: 'g', store: 'CS Fresh' },
      { code: 'ING-014', qty: 15, uom: 'g', store: 'FairPrice' },
      { code: 'ING-015', qty: 20, uom: 'g', store: 'FairPrice' },
      { code: 'ING-016', qty: 5, uom: 'g', store: 'FairPrice' },
      { code: 'ING-024', qty: 10, uom: 'ml', store: 'FairPrice' },
      { code: 'ING-022', qty: 15, uom: 'ml', store: 'FairPrice' },
      { code: 'ING-021', qty: 5, uom: 'ml', store: 'FairPrice' },
      { code: 'ING-020', qty: 10, uom: 'ml', store: 'FairPrice' },
    ],
  },
  {
    code: 'REC-S02',
    name: 'Soy-Ginger Braised Chicken Thighs',
    cuisineCategory: 'Asian',
    courseType: 'Main',
    baseServings: 1,
    kcalPerPortion: 445,
    proteinGPerPortion: 44,
    carbGPerPortion: 8,
    fatGPerPortion: 25,
    prepTimeMin: 10,
    cookTimeMin: 22,
    helperVideoUrl: '',
    helperSopNotes:
      'PREP STEPS:\n1. Cut boneless chicken thighs into bite-sized pieces.\n2. Slice ginger and smash garlic cloves.\n\nCOOKING STEPS:\n3. Heat cooking oil in a skillet over medium-high heat and sear chicken skin-side down for 3 minutes until golden.\n4. Add ginger and garlic; sauté 1 minute until fragrant.\n5. Pour in Shaoxing wine, light soy sauce, oyster sauce, and 80ml water.\n6. Cover and simmer 15 minutes until chicken is tender and glaze thickens. Garnish with scallions.',
    ingredients: [
      { code: 'ING-003', qty: 220, uom: 'g', store: 'FairPrice' },
      { code: 'ING-014', qty: 15, uom: 'g', store: 'FairPrice' },
      { code: 'ING-017', qty: 10, uom: 'g', store: 'FairPrice' },
      { code: 'ING-015', qty: 15, uom: 'g', store: 'FairPrice' },
      { code: 'ING-022', qty: 15, uom: 'ml', store: 'FairPrice' },
      { code: 'ING-023', qty: 10, uom: 'ml', store: 'FairPrice' },
      { code: 'ING-024', qty: 15, uom: 'ml', store: 'FairPrice' },
      { code: 'ING-020', qty: 8, uom: 'ml', store: 'FairPrice' },
    ],
  },
  {
    code: 'REC-S03',
    name: 'Zi Char Style Garlic Stir-Fried Kang Kong',
    cuisineCategory: 'Asian',
    courseType: 'Side',
    baseServings: 1,
    kcalPerPortion: 145,
    proteinGPerPortion: 7,
    carbGPerPortion: 11,
    fatGPerPortion: 9,
    prepTimeMin: 8,
    cookTimeMin: 4,
    helperVideoUrl: '',
    helperSopNotes:
      'PREP STEPS:\n1. Wash kang kong thoroughly and cut into 3-inch lengths, keeping stems separate from leaves.\n2. Mince garlic finely.\n\nCOOKING STEPS:\n3. Heat oil in a wok over high heat. Toss in minced garlic for 15 seconds until aromatic.\n4. Add stems first and stir-fry 45 seconds.\n5. Add leaves and oyster sauce; toss briskly for 60 seconds until just wilted and bright green. Serve immediately.',
    ingredients: [
      { code: 'ING-010', qty: 220, uom: 'g', store: 'FairPrice' },
      { code: 'ING-017', qty: 15, uom: 'g', store: 'FairPrice' },
      { code: 'ING-023', qty: 10, uom: 'ml', store: 'FairPrice' },
      { code: 'ING-020', qty: 10, uom: 'ml', store: 'FairPrice' },
    ],
  },
  {
    code: 'REC-S04',
    name: 'Classic Chinese Scallion Scrambled Eggs',
    cuisineCategory: 'Asian',
    courseType: 'Side',
    baseServings: 1,
    kcalPerPortion: 295,
    proteinGPerPortion: 20,
    carbGPerPortion: 3,
    fatGPerPortion: 22,
    prepTimeMin: 5,
    cookTimeMin: 3,
    helperVideoUrl: '',
    helperSopNotes:
      'PREP STEPS:\n1. Beat eggs in a bowl with chopped scallions, sesame oil, and a pinch of salt and white pepper.\n\nCOOKING STEPS:\n2. Heat cooking oil in a non-stick pan over medium heat.\n3. Pour in egg mixture; wait 10 seconds, then gently push edges toward the center in large soft folds.\n4. Turn off heat while eggs are still glossy and 90% set — residual heat finishes them silky.',
    ingredients: [
      { code: 'ING-008', qty: 3, uom: 'piece', store: 'FairPrice' },
      { code: 'ING-015', qty: 20, uom: 'g', store: 'FairPrice' },
      { code: 'ING-021', qty: 4, uom: 'ml', store: 'FairPrice' },
      { code: 'ING-020', qty: 8, uom: 'ml', store: 'FairPrice' },
    ],
  },
  {
    code: 'REC-S05',
    name: 'Pan-Seared Lemon Garlic Salmon',
    cuisineCategory: 'Western',
    courseType: 'Main',
    baseServings: 1,
    kcalPerPortion: 460,
    proteinGPerPortion: 42,
    carbGPerPortion: 3,
    fatGPerPortion: 30,
    prepTimeMin: 5,
    cookTimeMin: 8,
    helperVideoUrl: '',
    helperSopNotes:
      'PREP STEPS:\n1. Pat salmon fillet completely dry and season with salt and cracked black pepper.\n2. Cut lemon into wedges and smash garlic cloves.\n\nCOOKING STEPS:\n3. Heat olive oil in a skillet over medium-high heat.\n4. Place salmon skin-side down and press gently for 15 seconds. Cook 4 minutes until skin is crisp.\n5. Flip salmon, add garlic to pan, and sear 2–3 minutes until center is just opaque. Finish with fresh lemon juice.',
    ingredients: [
      { code: 'ING-002', qty: 200, uom: 'g', store: 'CS Fresh' },
      { code: 'ING-019', qty: 10, uom: 'ml', store: 'FairPrice' },
      { code: 'ING-017', qty: 8, uom: 'g', store: 'FairPrice' },
      { code: 'ING-018', qty: 0.5, uom: 'piece', store: 'FairPrice' },
    ],
  },
  {
    code: 'REC-S06',
    name: 'Roasted Garlic Olive Oil Broccoli',
    cuisineCategory: 'Western',
    courseType: 'Side',
    baseServings: 1,
    kcalPerPortion: 155,
    proteinGPerPortion: 6,
    carbGPerPortion: 13,
    fatGPerPortion: 10,
    prepTimeMin: 6,
    cookTimeMin: 14,
    helperVideoUrl: '',
    helperSopNotes:
      'PREP STEPS:\n1. Preheat air fryer or oven to 200°C.\n2. Cut broccoli into even bite-sized florets and dry well.\n3. Toss florets with olive oil, minced garlic, salt, and black pepper.\n\nCOOKING STEPS:\n4. Roast at 200°C for 12–14 minutes until edges are lightly charred and stems are crisp-tender.',
    ingredients: [
      { code: 'ING-011', qty: 200, uom: 'g', store: 'FairPrice' },
      { code: 'ING-019', qty: 10, uom: 'ml', store: 'FairPrice' },
      { code: 'ING-017', qty: 10, uom: 'g', store: 'FairPrice' },
    ],
  },
];

export async function loadStarterPack(householdId: string) {
  const ingMap = new Map<string, { id: string; category: string }>();

  for (const item of STARTER_INGREDIENTS) {
    const rec = await prisma.ingredient.upsert({
      where: { householdId_code: { householdId, code: item.code } },
      update: {},
      create: {
        householdId,
        code: item.code,
        category: item.category,
        itemName: item.itemName,
        defaultUom: item.defaultUom,
        estUnitCostSgd: item.estUnitCostSgd,
        isSample: true,
      },
    });
    ingMap.set(item.code, { id: rec.id, category: rec.category });
  }

  const recIdByCode = new Map<string, string>();
  for (const r of STARTER_RECIPES) {
    const existing = await prisma.recipe.findUnique({
      where: { householdId_code: { householdId, code: r.code } },
    });
    if (existing) {
      recIdByCode.set(r.code, existing.id);
      continue;
    }

    const created = await prisma.recipe.create({
      data: {
        householdId,
        code: r.code,
        name: r.name,
        cuisineCategory: r.cuisineCategory,
        courseType: r.courseType,
        baseServings: r.baseServings,
        kcalPerPortion: r.kcalPerPortion,
        proteinGPerPortion: r.proteinGPerPortion,
        carbGPerPortion: r.carbGPerPortion,
        fatGPerPortion: r.fatGPerPortion,
        prepTimeMin: r.prepTimeMin,
        cookTimeMin: r.cookTimeMin,
        helperVideoUrl: r.helperVideoUrl,
        helperSopNotes: r.helperSopNotes,
        status: 'Active Rotation',
        isSample: true,
        ingredients: {
          create: r.ingredients
            .map((ri) => {
              const target = ingMap.get(ri.code);
              if (!target) return null;
              return {
                householdId,
                ingredientId: target.id,
                qtyPerBasePortion: ri.qty,
                uom: ri.uom,
                category: target.category,
                sourceStore: ri.store,
              };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null),
        },
      },
    });
    recIdByCode.set(r.code, created.id);
  }

  // Schedule 2 sample dinner dishes on Today so Calendar & Helper Portal look alive right away
  const today = getTodaySgDate();
  const existingSampleSched = await prisma.mealSchedule.count({
    where: { householdId, isSample: true },
  });
  if (existingSampleSched === 0) {
    const fishId = recIdByCode.get('REC-S01');
    const vegId = recIdByCode.get('REC-S03');
    if (fishId) {
      await prisma.mealSchedule.create({
        data: {
          householdId,
          date: today,
          targetTime: '18:00',
          mealSlot: 'Dinner',
          prepType: 'Fresh Cook',
          recipeId: fishId,
          targetPortions: 2,
          notes: 'Sample scheduled meal — edit or clear anytime in Settings',
          isSample: true,
        },
      });
    }
    if (vegId) {
      await prisma.mealSchedule.create({
        data: {
          householdId,
          date: today,
          targetTime: '18:00',
          mealSlot: 'Dinner',
          prepType: 'Fresh Cook',
          recipeId: vegId,
          targetPortions: 2,
          notes: '',
          isSample: true,
        },
      });
    }
  }

  await prisma.household.update({
    where: { id: householdId },
    data: {
      sampleDataLoaded: true,
      groceryStartDate: today,
      groceryEndDate: today,
    },
  });
}

export async function clearStarterPack(householdId: string) {
  // 1. Delete sample scheduled meals
  await prisma.mealSchedule.deleteMany({
    where: { householdId, isSample: true },
  });

  // 2. Delete sample recipes (cascades their RecipeIngredients & Translations)
  await prisma.recipe.deleteMany({
    where: { householdId, isSample: true },
  });

  // 3. Delete sample ingredients ONLY if not referenced by any user-created recipe
  const usedIngIds = new Set(
    (
      await prisma.recipeIngredient.findMany({
        where: { householdId },
        select: { ingredientId: true },
      })
    ).map((x) => x.ingredientId)
  );

  const sampleIngs = await prisma.ingredient.findMany({
    where: { householdId, isSample: true },
    select: { id: true },
  });
  const deletableIds = sampleIngs.map((i) => i.id).filter((id) => !usedIngIds.has(id));
  if (deletableIds.length > 0) {
    await prisma.ingredient.deleteMany({
      where: { id: { in: deletableIds } },
    });
  }

  await prisma.household.update({
    where: { id: householdId },
    data: { sampleDataLoaded: false },
  });
}
