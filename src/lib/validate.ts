import { HttpError } from '@/lib/api';

const MAX_INT = 2_147_483_647;

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'A JSON object is required');
  }
  return body as Record<string, unknown>;
}

export function parseId(value: unknown, field = 'id'): number {
  const raw = String(value);
  const id = Number(raw);
  if (!/^[0-9]+$/.test(raw) || id < 1 || id > MAX_INT) throw new HttpError(400, `Invalid ${field}`);
  return id;
}

export function text(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, `${field} is required`);
  return value.trim();
}

export function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

const toNumber = (value: unknown) => (typeof value === 'string' && value.trim() ? Number(value) : value);

export function amount(value: unknown, field: string): number {
  const n = toNumber(value);
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) {
    throw new HttpError(400, `${field} must be a number of 0 or more`);
  }
  return n;
}

export function wholeNumber(value: unknown, field: string, min: number): number {
  const n = toNumber(value);
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > MAX_INT) {
    throw new HttpError(400, `${field} must be a whole number of ${min} or more`);
  }
  return n;
}

function lines(value: unknown, field: string): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.length === 0 || value.some((v) => !v || typeof v !== 'object')) {
    throw new HttpError(400, `${field} needs at least one line`);
  }
  return value as Record<string, unknown>[];
}

export function orderItems(value: unknown) {
  return lines(value, 'items').map((item) => ({
    productId: parseId(item.productId, 'productId'),
    quantity: wholeNumber(item.quantity, 'quantity', 1),
    price: amount(item.price, 'price'),
  }));
}

export function batchLines(value: unknown, field: string) {
  return lines(value, field).map((line) => ({
    productId: parseId(line.productId, 'productId'),
    quantity: wholeNumber(line.quantity, 'quantity', 1),
  }));
}
