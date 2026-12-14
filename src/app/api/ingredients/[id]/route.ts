import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json();

  const data: Record<string, unknown> = {};
  if (typeof body.itemName === 'string' && body.itemName.trim()) data.itemName = body.itemName.trim();
  if (typeof body.category === 'string') data.category = body.category.trim();
  if (typeof body.defaultUom === 'string') data.defaultUom = body.defaultUom.trim();
  if (body.estUnitCostSgd !== undefined) data.estUnitCostSgd = Number(body.estUnitCostSgd || 0);

  const ingredient = await prisma.ingredient.update({
    where: { id },
    data,
  });
  return NextResponse.json({ ingredient });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    await prisma.ingredient.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'This ingredient is currently used in one or more recipes and cannot be deleted.' },
      { status: 409 }
    );
  }
}
