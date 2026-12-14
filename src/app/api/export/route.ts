import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveHousehold } from '@/lib/household';

export async function GET() {
  const household = await getActiveHousehold();
  const [
    ingredients,
    recipes,
    schedules,
    groceryItems,
    receipts,
    aliases,
    priceHistory,
    floatTopUps,
    inventoryTxns,
    pantryInventory,
  ] = await Promise.all([
    prisma.ingredient.findMany({ where: { householdId: household.id } }),
    prisma.recipe.findMany({
      where: { householdId: household.id },
      include: { ingredients: true },
    }),
    prisma.mealSchedule.findMany({ where: { householdId: household.id } }),
    prisma.groceryListItem.findMany({ where: { householdId: household.id } }),
    prisma.receipt.findMany({
      where: { householdId: household.id },
      include: { lineItems: true },
    }),
    prisma.receiptItemAlias.findMany({ where: { householdId: household.id } }),
    prisma.priceHistory.findMany({ where: { householdId: household.id } }),
    prisma.floatTopUp.findMany({ where: { householdId: household.id } }),
    prisma.inventoryTransaction.findMany({ where: { householdId: household.id } }),
    prisma.pantryInventory.findMany({ where: { householdId: household.id } }),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    version: '3.0.0',
    household,
    ingredients,
    recipes,
    schedules,
    groceryItems,
    receipts,
    aliases,
    priceHistory,
    floatTopUps,
    inventoryTxns,
    pantryInventory,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="meal-planner-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
