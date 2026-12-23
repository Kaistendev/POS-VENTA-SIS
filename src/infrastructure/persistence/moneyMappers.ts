import { fromMinorUnits, fromScaledPercent, toMinorUnits, toScaledPercent } from '../../shared/moneyCodec.js';

const monetaryFields = new Set([
  'price_purchase',
  'price_sale',
  'opening_amount',
  'total_sales',
  'closing_amount',
  'difference',
  'total',
  'subtotal',
  'tax_amount',
  'discount_total',
  'unit_price',
  'purchase_price',
  'discount_value',
  'discount_amount',
  'final_unit_price',
  'total_amount',
  'paid_amount',
  'amount',
  'unit_cost',
  'min_purchase_amount',
  'value',
]);

const isPercentageValue = (key: string, parent: Record<string, unknown>): boolean => (
  (key === 'value' && parent.type === 'PERCENTAGE')
  || (key === 'discount_value' && parent.discount_type === 'PERCENTAGE')
);

export function fromPrismaMoney<T>(value: T): T {
  if (Array.isArray(value)) return value.map((entry) => fromPrismaMoney(entry)) as T;
  if (value === null || typeof value !== 'object' || value instanceof Date) return value;

  const record = value as Record<string, unknown>;
  const mapped: Record<string, unknown> = {};
  for (const [key, current] of Object.entries(record)) {
    if (typeof current === 'bigint') {
      if (isPercentageValue(key, record)) mapped[key] = fromScaledPercent(current);
      else if (monetaryFields.has(key)) mapped[key] = fromMinorUnits(current);
      else mapped[key] = current;
    } else {
      mapped[key] = fromPrismaMoney(current);
    }
  }
  return mapped as T;
}

export function toPrismaMoney<T>(value: T): T {
  if (Array.isArray(value)) return value.map((entry) => toPrismaMoney(entry)) as T;
  if (value === null || typeof value !== 'object' || value instanceof Date) return value;

  const record = value as Record<string, unknown>;
  const mapped: Record<string, unknown> = {};
  for (const [key, current] of Object.entries(record)) {
    if (typeof current === 'number') {
      if (isPercentageValue(key, record)) mapped[key] = toScaledPercent(current);
      else if (monetaryFields.has(key)) mapped[key] = toMinorUnits(current);
      else mapped[key] = current;
    } else {
      mapped[key] = toPrismaMoney(current);
    }
  }
  return mapped as T;
}