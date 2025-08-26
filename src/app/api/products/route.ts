import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { readProduct } from '@/lib/product';
import { readBody } from '@/lib/validate';

export const GET = route(async (request) => {
  const search = request.nextUrl.searchParams.get('search') || '';
  const match = { contains: search, mode: 'insensitive' as const };
  const products = await prisma.product.findMany({
    where: search ? { OR: [{ name: match }, { productCode: match }, { description: match }] } : undefined,
    orderBy: { lastUpdated: 'desc' },
  });
  return NextResponse.json(products);
});

export const POST = route(async (request) => {
  const product = await prisma.product.create({ data: readProduct(await readBody(request)) });
  return NextResponse.json(product, { status: 201 });
});
