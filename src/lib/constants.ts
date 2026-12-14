export interface HealthProfile {
  dailyKcalMax: number;
  dailyProteinMin: number;
  dailyProteinMax: number;
  dailyCarbMax: number;
  dailyFatMin: number;
  dailyFatMax: number;
  householdSummary: string;
  dietaryRules: string;
  logisticsNotes: string;
}

export const DEFAULT_HEALTH_PROFILE: HealthProfile = {
  dailyKcalMax: 2000,
  dailyProteinMin: 120,
  dailyProteinMax: 150,
  dailyCarbMax: 150,
  dailyFatMin: 55,
  dailyFatMax: 70,
  householdSummary:
    'Singapore household focused on balanced, high-protein home-cooked meals (customize ages, fasting windows, and family members in Settings).',
  dietaryRules:
    'Prefer whole foods, lean proteins, generous vegetables, and low added sugar. Keep spice levels mild unless requested. Use ingredients easily found at FairPrice, Cold Storage / CS Fresh, or Singapore wet markets.',
  logisticsNotes:
    'Meals are often batch-prepped in 2–4 portions for weekday lunches and dinners. Always normalize final database math to 1 Base Portion. Write clear Helper SOPs formatted with PREP STEPS: and COOKING STEPS: so a household helper can execute effortlessly.',
};

export const MEAL_SLOTS = ['Breakfast', 'Lunch', 'Dinner'] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

export const COURSE_TYPES = ['Main', 'Side'] as const;
export type CourseType = (typeof COURSE_TYPES)[number];

export const CUISINE_CATEGORIES = ['Asian', 'Western'] as const;
export type CuisineCategory = (typeof CUISINE_CATEGORIES)[number];

export const PREP_TYPES = ['Fresh Cook', 'Batch Prep', 'Leftover', 'Reheat'] as const;
export type PrepType = (typeof PREP_TYPES)[number];

export interface PrepTypeStyle {
  bg: string;
  text: string;
  border: string;
  dot: string;
}

export function getPrepTypeStyle(prepType?: string | null): PrepTypeStyle {
  const normalized = String(prepType || '').toLowerCase();
  if (normalized.includes('batch')) {
    return {
      bg: 'rgba(139, 92, 246, 0.16)',
      text: 'var(--violet)',
      border: 'rgba(139, 92, 246, 0.4)',
      dot: 'var(--violet)',
    };
  }
  if (normalized.includes('leftover')) {
    return {
      bg: 'rgba(245, 158, 11, 0.16)',
      text: 'var(--amber)',
      border: 'rgba(245, 158, 11, 0.4)',
      dot: 'var(--amber)',
    };
  }
  if (normalized.includes('reheat')) {
    return {
      bg: 'rgba(34, 211, 238, 0.16)',
      text: 'var(--cyan)',
      border: 'rgba(34, 211, 238, 0.4)',
      dot: 'var(--cyan)',
    };
  }
  // Default: Fresh Cook
  return {
    bg: 'rgba(16, 185, 129, 0.16)',
    text: 'var(--emerald)',
    border: 'rgba(16, 185, 129, 0.4)',
    dot: 'var(--emerald)',
  };
}

export const INGREDIENT_CATEGORIES = [
  'Lean_Protein',
  'Fibrous_Veg',
  'Healthy_Fat',
  'Complex_Carb',
  'Pantry_Staple',
] as const;

export const UOM_OPTIONS = ['g', 'ml', 'piece'] as const;

export const SOURCE_STORES = ['FairPrice', 'CS Fresh', 'Cold Storage', 'Wet Market', 'RedMart', 'Other'] as const;

export const PAYMENT_SOURCES = ['Helper_Float', 'Owner_Paid', 'Household_Card'] as const;

export const HELPER_LANGUAGES = [
  { code: 'en', label: 'EN', fullName: 'English' },
  { code: 'tl', label: 'TL', fullName: 'Tagalog' },
  { code: 'id', label: 'ID', fullName: 'Bahasa Indonesia' },
] as const;
export type HelperLanguage = (typeof HELPER_LANGUAGES)[number]['code'];
