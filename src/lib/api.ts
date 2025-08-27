import { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type IdContext = { params: Promise<{ id: string }> };

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/**
 * Wraps a route handler. The session is checked here as well as in the
 * middleware, and expected errors become 4xx responses.
 */
export function route<C>(handler: (request: NextRequest, context: C) => Promise<Response>) {
  return async (request: NextRequest, context: C): Promise<Response> => {
    if (!(await getSession())) return fail(401, 'Unauthorized');
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof HttpError) return fail(error.status, error.message);
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') return fail(409, 'That code or number already exists');
        if (error.code === 'P2003') return fail(409, 'This record is linked to another record');
        if (error.code === 'P2025') return fail(404, 'Not found');
      }
      console.error(error);
      return fail(500, 'Something went wrong');
    }
  };
}
