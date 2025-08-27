import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { HttpError, route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { optionalText, orderItems, parseId, readBody } from '@/lib/validate';

const include = { customer: true, supplier: true, items: { include: { product: true } } };

export const GET = route(async (request) => {
  const searchParams = request.nextUrl.searchParams;
  const type = searchParams.get('type');
  const status = searchParams.get('status');
  const search = searchParams.get('search') || '';

  const where: Prisma.OrderWhereInput = {};
  if (type) where.type = type;
  if (status) where.status = status;
  if (search) {
    const match = { contains: search, mode: 'insensitive' as const };
    where.OR = [{ orderNumber: match }, { customer: { name: match } }, { supplier: { name: match } }];
  }

  const orders = await prisma.order.findMany({ where, include, orderBy: { createdAt: 'desc' } });
  return NextResponse.json(orders);
});

export const POST = route(async (request) => {
  const body = await readBody(request);
  const type = body.type;
  if (type !== 'sale' && type !== 'purchase') throw new HttpError(400, 'type must be sale or purchase');
  const items = orderItems(body.items);
  const party =
    type === 'sale'
      ? { customerId: body.customerId ? parseId(body.customerId, 'customerId') : null }
      : { supplierId: body.supplierId ? parseId(body.supplierId, 'supplierId') : null };

  const start = `${type === 'sale' ? 'SO' : 'PO'}-${new Date().getFullYear()}-`;

  // The number follows the highest one used. If two requests pick the same one,
  // the unique constraint rejects the second, which then tries again.
  for (let attempt = 1; ; attempt++) {
    const existing = await prisma.order.findMany({
      where: { orderNumber: { startsWith: start } },
      select: { orderNumber: true },
    });
    const highest = existing.reduce((max, o) => Math.max(max, Number(o.orderNumber.slice(start.length)) || 0), 0);
    try {
      const order = await prisma.order.create({
        data: {
          orderNumber: `${start}${String(highest + 1).padStart(3, '0')}`,
          type,
          status: type === 'sale' ? 'quotation' : 'quotation_received',
          ...party,
          notes: optionalText(body.notes),
          totalAmount: items.reduce((sum, item) => sum + item.quantity * item.price, 0),
          items: { create: items },
        },
        include,
      });
      return NextResponse.json(order, { status: 201 });
    } catch (error) {
      const clash = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
      if (!clash || attempt >= 10) throw error;
    }
  }
});
