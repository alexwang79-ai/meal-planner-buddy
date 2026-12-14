/**
 * Core deterministic business math for Meal Planner Buddy.
 *  - Leftover / Reheat rows evaluate to $0.00 cost AND are excluded from Grocery Engine
 *  - Recipe portion cost = SUM(qtyPerBasePortion * estUnitCostSgd) / max(1, baseServings)
 *  - Meal cost = isLeftoverOrReheat ? 0 : portionCost * targetPortions
 */

export function roundTo(num: number, decimals: number): number {
  if (!Number.isFinite(num)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((num + Number.EPSILON) * factor) / factor;
}

export function isLeftoverOrReheat(prepType?: string | null, notes?: string | null): boolean {
  const combined = `${prepType || ''} ${notes || ''}`.toLowerCase();
  return combined.includes('leftover') || combined.includes('reheat');
}

export interface RecipeIngredientCostInput {
  qtyPerBasePortion: number;
  ingredient: {
    estUnitCostSgd: number;
  };
}

export function calcRecipePortionCostSgd(
  ingredients: RecipeIngredientCostInput[],
  baseServings: number = 1
): number {
  const totalBaseCost = ingredients.reduce(
    (sum, item) => sum + Number(item.qtyPerBasePortion || 0) * Number(item.ingredient.estUnitCostSgd || 0),
    0
  );
  const divisor = baseServings > 0 ? baseServings : 1;
  return roundTo(totalBaseCost / divisor, 2);
}

export function calcMealCostSgd(
  portionCostSgd: number,
  targetPortions: number,
  prepType?: string | null,
  notes?: string | null
): number {
  if (isLeftoverOrReheat(prepType, notes)) return 0;
  return roundTo(portionCostSgd * Math.max(0, Number(targetPortions || 0)), 2);
}

export function normalizeRawKey(rawText: string): string {
  return String(rawText || '')
    .toUpperCase()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatSgd(amount: number | null | undefined, decimals = 2): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '$0.00';
  const sign = amount < 0 ? '-' : '';
  return `${sign}$${Math.abs(amount).toFixed(decimals)}`;
}

export function getTodaySgDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function computeFloatSummary(
  topUps: { amountSgd: number }[],
  receipts: { paymentSource: string; scanStatus: string; receiptTotalSgd: number | null; receiptDate: string }[],
  lowThresholdSgd: number
) {
  const totalTopUpsSgd = roundTo(
    topUps.reduce((sum, t) => sum + Number(t.amountSgd || 0), 0),
    2
  );
  const activeFloatReceipts = receipts.filter(
    (r) => r.paymentSource === 'Helper_Float' && r.scanStatus !== 'Deleted'
  );
  const totalFloatSpendSgd = roundTo(
    activeFloatReceipts.reduce((sum, r) => sum + Number(r.receiptTotalSgd || 0), 0),
    2
  );
  const currentBalanceSgd = roundTo(totalTopUpsSgd - totalFloatSpendSgd, 2);
  const isLow = currentBalanceSgd <= lowThresholdSgd;
  const lastReceiptDate = activeFloatReceipts
    .map((r) => r.receiptDate)
    .filter(Boolean)
    .sort()
    .pop() || '';
  const pendingScanCount = receipts.filter(
    (r) => r.scanStatus === 'Pending_Scan' || r.scanStatus === 'Scanning'
  ).length;
  const needsReviewCount = receipts.filter((r) => r.scanStatus === 'Needs_Review').length;

  return {
    totalTopUpsSgd,
    totalFloatSpendSgd,
    currentBalanceSgd,
    lowFloatThresholdSgd: lowThresholdSgd,
    isLow,
    floatStatus: isLow ? 'LOW — Top Up Needed' : 'Healthy',
    lastReceiptDate,
    pendingScanCount,
    needsReviewCount,
  };
}
