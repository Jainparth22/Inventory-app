import { NextResponse } from 'next/server';
import { HttpError, IdContext, route } from '@/lib/api';
import { hasMovedStock } from '@/lib/orders';
import { prisma } from '@/lib/prisma';
import { optionalText, orderItems, parseId, readBody } from '@/lib/validate';

const include = { customer: true, supplier: true, items: { include: { product: true } } };

const CHANGED = 'The order changed while you were working on it. Reload and try again';

async function editableOrder(id: number) {
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) throw new HttpError(404, 'Order not found');
  if (hasMovedStock(order.type, order.status)) {
    throw new HttpError(409, 'This order has already changed stock, so it cannot be edited or deleted');
  }
  return order;
}

export const GET = route(async (_request, { params }: IdContext) => {
  const id = parseId((await params).id);
  const order = await prisma.order.findUnique({ where: { id }, include });
  if (!order) throw new HttpError(404, 'Order not found');
  return NextResponse.json(order);
});

export const PUT = route(async (request, { params }: IdContext) => {
  const id = parseId((await params).id);
  const body = await readBody(request);
  const items = body.items === undefined ? null : orderItems(body.items);
  const current = await editableOrder(id);

  const order = await prisma.$transaction(async (tx) => {
    // Claim the row first: if the status moved on, nothing below runs.
    const claimed = await tx.order.updateMany({
      where: { id, status: current.status },
      data: {
        customerId: body.customerId ? parseId(body.customerId, 'customerId') : null,
        supplierId: body.supplierId ? parseId(body.supplierId, 'supplierId') : null,
        notes: optionalText(body.notes),
        ...(items ? { totalAmount: items.reduce((sum, i) => sum + i.quantity * i.price, 0) } : {}),
      },
    });
    if (claimed.count === 0) throw new HttpError(409, CHANGED);
    if (items) {
      await tx.orderItem.deleteMany({ where: { orderId: id } });
      await tx.orderItem.createMany({ data: items.map((item) => ({ ...item, orderId: id })) });
    }
    return tx.order.findUnique({ where: { id }, include });
  });

  return NextResponse.json(order);
});

export const DELETE = route(async (_request, { params }: IdContext) => {
  const id = parseId((await params).id);
  const current = await editableOrder(id);
  const result = await prisma.order.deleteMany({ where: { id, status: current.status } });
  if (result.count === 0) throw new HttpError(409, CHANGED);
  return NextResponse.json({ success: true });
});
