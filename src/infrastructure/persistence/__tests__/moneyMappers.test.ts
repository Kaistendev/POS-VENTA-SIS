import { describe, expect, it } from 'vitest';
import { fromPrismaMoney, toPrismaMoney } from '../moneyMappers.js';
import { toMinorUnits } from '../../../shared/moneyCodec.js';

describe('Prisma money mapping', () => {
  it('maps cents and scaled percentages without leaking BigInt into JSON', () => {
    const mapped = fromPrismaMoney({
      price_sale: 101n,
      discount_type: 'PERCENTAGE',
      discount_value: 12_500_000n,
      discount: { type: 'FIXED_AMOUNT', value: 225n, min_purchase_amount: 401n },
      cash_register: { opening_amount: 1_010n },
    });

    expect(mapped).toEqual({
      price_sale: 1.01,
      discount_type: 'PERCENTAGE',
      discount_value: 12.5,
      discount: { type: 'FIXED_AMOUNT', value: 2.25, min_purchase_amount: 4.01 },
      cash_register: { opening_amount: 10.1 },
    });
    expect(() => JSON.stringify(mapped)).not.toThrow();
  });

  it('maps decimal DTO values to integer cents and the configured percent scale', () => {
    const mapped = toPrismaMoney({
      total: 0.3,
      items: [{ unit_price: 1.005, discount_type: 'PERCENTAGE', discount_value: 12.5 }],
      discount: { type: 'FIXED_AMOUNT', value: 2.25 },
    });

    expect(mapped).toEqual({
      total: 30n,
      items: [{ unit_price: 101n, discount_type: 'PERCENTAGE', discount_value: 12_500_000n }],
      discount: { type: 'FIXED_AMOUNT', value: 225n },
    });
  });

  it('rejects amounts whose cents cannot be represented safely in the JSON number contract', () => {
    expect(() => toMinorUnits(Number.MAX_SAFE_INTEGER)).toThrow('rango seguro');
  });
});