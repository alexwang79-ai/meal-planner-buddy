import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveHousehold } from '@/lib/household';
import { getTodaySgDate, roundTo } from '@/lib/calculations';

export async function POST(request: Request) {
  const household = await getActiveHousehold();
  const body = await request.json();

  const amountSgd = roundTo(Number(body.amountSgd || 0), 2);
  if (amountSgd <= 0) {
    return NextResponse.json({ error: 'Amount must be greater than $0.' }, { status: 400 });
  }

  const topUp = await prisma.floatTopUp.create({
    data: {
      householdId: household.id,
      date: String(body.date || getTodaySgDate()).trim(),
      amountSgd,
      method: String(body.method || 'Cash').trim(),
      notes: String(body.notes || '').trim(),
    },
  });

  return NextResponse.json({ topUp }, { status: 201 });
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  await prisma.floatTopUp.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
