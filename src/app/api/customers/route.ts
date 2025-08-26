import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { optionalText, readBody, text } from '@/lib/validate';

export const GET = route(async (request) => {
  const search = request.nextUrl.searchParams.get('search') || '';
  const match = { contains: search, mode: 'insensitive' as const };
  const customers = await prisma.customer.findMany({
    where: search ? { OR: [{ name: match }, { email: match }] } : undefined,
    orderBy: { name: 'asc' },
  });
  return NextResponse.json(customers);
});

export const POST = route(async (request) => {
  const body = await readBody(request);
  const customer = await prisma.customer.create({
    data: {
      name: text(body.name, 'name'),
      email: optionalText(body.email),
      phone: optionalText(body.phone),
      address: optionalText(body.address),
    },
  });
  return NextResponse.json(customer, { status: 201 });
});
