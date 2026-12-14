import { describe, it, expect } from 'vitest';
import {
  calcMealCostSgd,
  calcRecipePortionCostSgd,
  computeFloatSummary,
  isLeftoverOrReheat,
  normalizeRawKey,
} from '../src/lib/calculations';

describe('Meal Planner Buddy V3 Core Calculations', () => {
  it('forces Leftover and Reheat meals to $0.00 (case-insensitive on prepType or notes)', () => {
    expect(isLeftoverOrReheat('Leftover', '')).toBe(true);
    expect(isLeftoverOrReheat('Reheat', '')).toBe(true);
    expect(isLeftoverOrReheat('Fresh Cook', 'using leftover chicken')).toBe(true);
    expect(isLeftoverOrReheat('Batch Prep', 'thermal lunch box')).toBe(false);

    expect(calcMealCostSgd(9.75, 2, 'Fresh Cook', '')).toBe(19.5);
    expect(calcMealCostSgd(9.75, 2, 'Batch Prep', '')).toBe(19.5);
    expect(calcMealCostSgd(9.75, 2, 'Leftover', '')).toBe(0);
    expect(calcMealCostSgd(9.75, 2, 'Fresh Cook', 'Reheat from yesterday')).toBe(0);
  });

  it('calculates per-portion recipe cost from canonical base units', () => {
    const cost = calcRecipePortionCostSgd(
      [
        { qtyPerBasePortion: 250, ingredient: { estUnitCostSgd: 0.036 } }, // $9.00 fish
        { qtyPerBasePortion: 15, ingredient: { estUnitCostSgd: 0.008 } },  // $0.12 ginger
        { qtyPerBasePortion: 20, ingredient: { estUnitCostSgd: 0.012 } },  // $0.24 scallion
      ],
      1
    );
    expect(cost).toBe(9.36);

    const divided = calcRecipePortionCostSgd(
      [{ qtyPerBasePortion: 400, ingredient: { estUnitCostSgd: 0.05 } }],
      2
    );
    expect(divided).toBe(10);
  });

  it('computes helper cash float balance immediately on Needs_Review receipts while ignoring Owner_Paid and Deleted', () => {
    const summary = computeFloatSummary(
      [{ amountSgd: 200 }, { amountSgd: 50 }],
      [
        { paymentSource: 'Helper_Float', scanStatus: 'Needs_Review', receiptTotalSgd: 116.28, receiptDate: '2026-12-10' },
        { paymentSource: 'Helper_Float', scanStatus: 'Verified', receiptTotalSgd: 90.0, receiptDate: '2026-12-11' },
        { paymentSource: 'Owner_Paid', scanStatus: 'Verified', receiptTotalSgd: 85.0, receiptDate: '2026-12-11' },
        { paymentSource: 'Helper_Float', scanStatus: 'Deleted', receiptTotalSgd: 40.0, receiptDate: '2026-12-12' },
      ],
      50
    );

    expect(summary.totalTopUpsSgd).toBe(250);
    expect(summary.totalFloatSpendSgd).toBe(206.28);
    expect(summary.currentBalanceSgd).toBe(43.72);
    expect(summary.isLow).toBe(true);
    expect(summary.lastReceiptDate).toBe('2026-12-11');
    expect(summary.needsReviewCount).toBe(1);
  });

  it('normalizes supermarket SKU text consistently for alias matching', () => {
    expect(normalizeRawKey('  fp   pasar\tcarrots  1pk \n')).toBe('FP PASAR CARROTS 1PK');
  });
});
