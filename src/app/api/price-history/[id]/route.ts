import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { roundTo } from '@/lib/calculations';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json();
  const mode = String(body.mode || 'Apply_Latest');

  const record = await prisma.priceHistory.findUnique({ where: { id } });
  if (!record) return NextResponse.json({ error: 'Price record not found.' }, { status: 404 });

  const chosenPrice =
    mode === 'Apply_Rolling_Avg' ? record.rollingAvg3Sgd : record.paidUnitCostSgd;

  if (chosenPrice > 0) {
    await prisma.ingredient.update({
      where: { id: record.ingredientId },
      data: { estUnitCostSgd: roundTo(chosenPrice, 4) },
    });
    await prisma.priceHistory.update({
      where: { id },
      data: { applyToMaster: 'Applied' },
    });
  }

  return NextResponse.json({ ok: true, appliedPrice: roundTo(chosenPrice, 4) });
}
