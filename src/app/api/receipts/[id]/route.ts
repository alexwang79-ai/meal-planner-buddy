import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recalculatePantryForIngredient } from '@/lib/ai/receiptOcr';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json();

  const existing = await prisma.receipt.findUnique({
    where: { id },
    include: { lineItems: { include: { ingredient: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Receipt not found.' }, { status: 404 });
  }

  const data: Record<string, unknown> = {};
  if (typeof body.storeName === 'string') data.storeName = body.storeName.trim();
  if (typeof body.receiptDate === 'string') data.receiptDate = body.receiptDate.trim();
  if (typeof body.paymentSource === 'string') data.paymentSource = body.paymentSource.trim();
  if (body.receiptTotalSgd !== undefined) data.receiptTotalSgd = Number(body.receiptTotalSgd);
  if (body.discountVoucherSgd !== undefined) data.discountVoucherSgd = Number(body.discountVoucherSgd || 0);
  if (typeof body.scanStatus === 'string') data.scanStatus = body.scanStatus.trim();
  if (typeof body.scanNotes === 'string') data.scanNotes = body.scanNotes.trim();

  // If marked Deleted, cleanly roll back PriceHistory, InventoryTransaction & PantryInventory!
  if (body.scanStatus === 'Deleted') {
    const touched = new Map<string, string>();
    for (const li of existing.lineItems) {
      if (li.ingredient) touched.set(li.ingredient.id, li.ingredient.defaultUom);
    }
    await prisma.priceHistory.deleteMany({ where: { receiptId: id } });
    await prisma.inventoryTransaction.deleteMany({ where: { receiptId: id } });
    for (const [ingId, uom] of touched.entries()) {
      await recalculatePantryForIngredient(existing.householdId, ingId, uom);
    }
  }

  const updated = await prisma.receipt.update({
    where: { id },
    data,
  });
  return NextResponse.json({ receipt: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const existing = await prisma.receipt.findUnique({
    where: { id },
    include: { lineItems: { include: { ingredient: true } } },
  });
  if (!existing) return NextResponse.json({ ok: true });

  const touched = new Map<string, string>();
  for (const li of existing.lineItems) {
    if (li.ingredient) touched.set(li.ingredient.id, li.ingredient.defaultUom);
  }
  await prisma.priceHistory.deleteMany({ where: { receiptId: id } });
  await prisma.inventoryTransaction.deleteMany({ where: { receiptId: id } });
  await prisma.receipt.delete({ where: { id } });

  for (const [ingId, uom] of touched.entries()) {
    await recalculatePantryForIngredient(existing.householdId, ingId, uom);
  }
  return NextResponse.json({ ok: true });
}
