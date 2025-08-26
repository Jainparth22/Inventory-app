import { Prisma } from '@prisma/client';
import { HttpError } from '@/lib/api';

type Line = { productId: number; quantity: number };

// Rows are always updated in product order so two transactions cannot deadlock.
const ordered = (list: Line[]) => [...list].sort((a, b) => a.productId - b.productId);

/** Takes stock out. The condition and the decrement are one statement, so stock cannot go negative. */
export async function removeStock(tx: Prisma.TransactionClient, list: Line[]) {
  for (const line of ordered(list)) {
    const result = await tx.product.updateMany({
      where: { id: line.productId, quantity: { gte: line.quantity } },
      data: { quantity: { decrement: line.quantity } },
    });
    if (result.count === 0) {
      const product = await tx.product.findUnique({ where: { id: line.productId } });
      if (!product) throw new HttpError(404, 'Product not found');
      throw new HttpError(409, `Not enough stock of ${product.name}: ${product.quantity} left, ${line.quantity} needed`);
    }
  }
}

export async function addStock(tx: Prisma.TransactionClient, list: Line[]) {
  for (const line of ordered(list)) {
    await tx.product.update({
      where: { id: line.productId },
      data: { quantity: { increment: line.quantity } },
    });
  }
}
