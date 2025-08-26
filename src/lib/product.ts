import { amount, optionalText, text, wholeNumber } from '@/lib/validate';

const blank = (value: unknown) => value === undefined || value === null || value === '';

export function readProduct(body: Record<string, unknown>) {
  return {
    productCode: text(body.productCode, 'productCode'),
    name: text(body.name, 'name'),
    description: optionalText(body.description),
    weight: blank(body.weight) ? null : amount(body.weight, 'weight'),
    price: amount(body.price, 'price'),
    quantity: blank(body.quantity) ? 0 : wholeNumber(body.quantity, 'quantity', 0),
  };
}
