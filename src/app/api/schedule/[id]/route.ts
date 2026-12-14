import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json();

  const data: Record<string, unknown> = {};
  if (typeof body.date === 'string') data.date = body.date.trim();
  if (typeof body.targetTime === 'string') data.targetTime = body.targetTime.trim();
  if (typeof body.mealSlot === 'string') data.mealSlot = body.mealSlot.trim();
  if (typeof body.prepType === 'string') data.prepType = body.prepType.trim();
  if (typeof body.recipeId === 'string') data.recipeId = body.recipeId;
  if (body.targetPortions !== undefined) data.targetPortions = Math.max(0.5, Number(body.targetPortions || 1));
  if (typeof body.notes === 'string') data.notes = body.notes.trim();
  if (typeof body.status === 'string') data.status = body.status.trim();

  const meal = await prisma.mealSchedule.update({
    where: { id },
    data,
  });

  return NextResponse.json({ meal });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  await prisma.mealSchedule.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
