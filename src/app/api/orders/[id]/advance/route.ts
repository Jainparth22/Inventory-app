import { NextResponse } from 'next/server';
import { HttpError, IdContext, route } from '@/lib/api';
import { FLOWS } from '@/lib/orders';
import { prisma } from '@/lib/prisma';
import { addStock, removeStock } from '@/lib/stock';
import { parseId } from '@/lib/validate';

const include = { customer: true, supplier: true, items: { include: { product: true } } };

// Move an order to its next stage. The status change and the stock change are one transaction.
export const POST = route(async (_request, { params }: IdContext) => {
  const id = parseId((await params).id);

  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id } });
    if (!order) throw new HttpError(404, 'Order not found');

    const next = FLOWS[order.type]?.[order.status];
    if (!next) throw new HttpError(400, 'Order cannot be advanced further');

    // Only one of several simultaneous requests can move the order out of this status.
    const claimed = await tx.order.updateMany({
      where: { id, status: order.status },
      data: { status: next },
    });
    if (claimed.count === 0) throw new HttpError(409, 'The order was already advanced');

    // Items are read after the claim, in case an edit finished just before it.
    const items = await tx.orderItem.findMany({ where: { orderId: id } });
    if (order.type === 'sale' && next === 'dispatch') await removeStock(tx, items);
    if (order.type === 'purchase' && next === 'completed') await addStock(tx, items);

    return tx.order.findUnique({ where: { id }, include });
  });

  return NextResponse.json(updated);
});
