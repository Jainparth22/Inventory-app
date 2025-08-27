import { NextResponse } from 'next/server';
import { HttpError, IdContext, route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { addStock } from '@/lib/stock';
import { parseId } from '@/lib/validate';

const include = { materials: { include: { product: true } }, outputs: { include: { product: true } } };

// Mark a batch as completed and add its outputs to stock, exactly once.
export const POST = route(async (_request, { params }: IdContext) => {
  const id = parseId((await params).id);

  const updated = await prisma.$transaction(async (tx) => {
    const batch = await tx.manufacturing.findUnique({ where: { id }, include: { outputs: true } });
    if (!batch) throw new HttpError(404, 'Batch not found');
    const claimed = await tx.manufacturing.updateMany({
      where: { id, status: 'in_progress' },
      data: { status: 'completed', endDate: new Date() },
    });
    if (claimed.count === 0) throw new HttpError(409, 'Batch is already completed');
    await addStock(tx, batch.outputs);
    return tx.manufacturing.findUnique({ where: { id }, include });
  });

  return NextResponse.json(updated);
});
