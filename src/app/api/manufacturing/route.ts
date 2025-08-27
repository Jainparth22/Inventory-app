import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { removeStock } from '@/lib/stock';
import { batchLines, optionalText, readBody, text } from '@/lib/validate';

const include = { materials: { include: { product: true } }, outputs: { include: { product: true } } };

export const GET = route(async (request) => {
  const status = request.nextUrl.searchParams.get('status');
  const batches = await prisma.manufacturing.findMany({
    where: status ? { status } : {},
    include,
    orderBy: { startDate: 'desc' },
  });
  return NextResponse.json(batches);
});

export const POST = route(async (request) => {
  const body = await readBody(request);
  const batchNumber = text(body.batchNumber, 'batchNumber');
  const materials = batchLines(body.materials, 'materials');
  const outputs = batchLines(body.outputs, 'outputs');

  // Raw materials leave stock when the batch starts; if any is short, no batch is created.
  const batch = await prisma.$transaction(async (tx) => {
    await removeStock(tx, materials);
    return tx.manufacturing.create({
      data: {
        batchNumber,
        notes: optionalText(body.notes),
        materials: { create: materials },
        outputs: { create: outputs },
      },
      include,
    });
  });

  return NextResponse.json(batch, { status: 201 });
});
