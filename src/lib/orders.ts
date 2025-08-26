export const FLOWS: Record<string, Record<string, string>> = {
  sale: { quotation: 'packing', packing: 'dispatch', dispatch: 'completed' },
  purchase: { quotation_received: 'unpaid', unpaid: 'paid', paid: 'completed' },
};

/** True once an order has changed stock. Such an order is a record and cannot be edited or deleted. */
export function hasMovedStock(type: string, status: string): boolean {
  return type === 'sale' ? status === 'dispatch' || status === 'completed' : status === 'completed';
}
