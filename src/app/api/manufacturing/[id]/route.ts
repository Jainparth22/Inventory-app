import { NextResponse } from 'next/server';
import { HttpError, IdContext, route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { addStock } from '@/lib/stock';
import { optionalText, parseId, readBody } from '@/lib/validate';

const include = { materials: { include: { product: true } }, outputs: { include: { product: true } } };

export const GET = route(async (_request, { params }: IdContext) => {
  const id = parseId((await params).id);
  const batch = await prisma.manufacturing.findUnique({ where: { id }, include });
  if (!batch) throw new HttpError(404, 'Batch not found');
  return NextResponse.json(batch);
});

export const PUT = route(async (request, { params }: IdContext) => {
  const id = parseId((await params).id);
  const body = await readBody(request);
  const batch = await prisma.manufacturing.update({
    where: { id },
    data: { notes: optionalText(body.notes) },
    include,
  });
  return NextResponse.json(batch);
});

// Cancelling a running batch returns its materials. A completed batch is a record and stays.
export const DELETE = route(async (_request, { params }: IdContext) => {
  const id = parseId((await params).id);

  await prisma.$transaction(async (tx) => {
    const batch = await tx.manufacturing.findUnique({ where: { id }, include: { materials: true } });
    if (!batch) throw new HttpError(404, 'Batch not found');
    const removed = await tx.manufacturing.deleteMany({ where: { id, status: 'in_progress' } });
    if (removed.count === 0) throw new HttpError(409, 'A completed batch cannot be deleted');
    await addStock(tx, batch.materials);
  });

  return NextResponse.json({ success: true });
});
