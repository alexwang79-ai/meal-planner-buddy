import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveHousehold } from '@/lib/household';

export async function GET() {
  const household = await getActiveHousehold();
  const ingredients = await prisma.ingredient.findMany({
    where: { householdId: household.id },
    orderBy: [{ category: 'asc' }, { itemName: 'asc' }],
  });
  return NextResponse.json({ ingredients });
}

export async function POST(request: Request) {
  const household = await getActiveHousehold();
  const body = await request.json();

  const itemName = String(body.itemName || '').trim();
  if (!itemName) {
    return NextResponse.json({ error: 'Item name is required.' }, { status: 400 });
  }

  let code = String(body.code || '').trim();
  if (!code) {
    const count = await prisma.ingredient.count({ where: { householdId: household.id } });
    code = `ING-${String(count + 1).padStart(3, '0')}`;
    const exists = await prisma.ingredient.findUnique({
      where: { householdId_code: { householdId: household.id, code } },
    });
    if (exists) {
      code = `ING-${Date.now().toString().slice(-4)}`;
    }
  }

  const ingredient = await prisma.ingredient.create({
    data: {
      householdId: household.id,
      code,
      category: String(body.category || 'Pantry_Staple').trim(),
      itemName,
      defaultUom: String(body.defaultUom || 'g').trim(),
      estUnitCostSgd: Number(body.estUnitCostSgd || 0),
    },
  });

  return NextResponse.json({ ingredient }, { status: 201 });
}
