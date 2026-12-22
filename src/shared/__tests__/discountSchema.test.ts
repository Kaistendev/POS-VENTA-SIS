import { describe, expect, it } from 'vitest';
import { discountSchema } from '../schemas.js';

const baseDiscount = {
  name: 'Descuento',
  type: 'PERCENTAGE',
  value: 10,
};

describe('discountSchema expiration', () => {
  it('accepts a nullable expiration date and coerces the form value', () => {
    const expiresAt = '2026-12-22T23:59:59.999Z';

    expect(discountSchema.parse({ ...baseDiscount, expires_at: expiresAt }).expires_at)
      .toEqual(new Date(expiresAt));
    expect(discountSchema.parse({ ...baseDiscount, expires_at: null }).expires_at).toBeNull();
  });
});