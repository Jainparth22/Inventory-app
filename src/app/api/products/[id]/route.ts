import { NextResponse } from 'next/server';
import { HttpError, IdContext, route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { readProduct } from '@/lib/product';
import { parseId, readBody } from '@/lib/validate';

export const GET = route(async (_request, { params }: IdContext) => {
  const id = parseId((await params).id);
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) throw new HttpError(404, 'Product not found');
  return NextResponse.json(product);
});

export const PUT = route(async (request, { params }: IdContext) => {
  const id = parseId((await params).id);
  const data = readProduct(await readBody(request));
  const product = await prisma.product.update({ where: { id }, data });
  return NextResponse.json(product);
});

export const DELETE = route(async (_request, { params }: IdContext) => {
  const id = parseId((await params).id);
  await prisma.product.delete({ where: { id } });
  return NextResponse.json({ success: true });
});
