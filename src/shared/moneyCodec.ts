import { Money } from '../domain/value-objects/Money.js';

export const MINOR_UNITS_PER_UNIT = 100n;
export const DISCOUNT_PERCENT_SCALE = 1_000_000n;

export function toMinorUnits(amount: number): bigint {
  const minorUnits = Money.fromSignedAmount(amount).cents;
  if (minorUnits > BigInt(Number.MAX_SAFE_INTEGER) || minorUnits < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError('El importe excede el rango seguro de unidades menores.');
  }
  return minorUnits;
}

export function fromMinorUnits(amount: bigint | number): number {
  return Money.fromSignedCents(amount).toNumber();
}

export function toScaledPercent(value: number): bigint {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('El porcentaje debe ser finito y no negativo.');
  }
  const { numerator, denominator } = Money.ratioFromNumber(value);
  const scaledValue = (numerator * DISCOUNT_PERCENT_SCALE + denominator / 2n) / denominator;
  if (scaledValue > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('El porcentaje excede el rango seguro de almacenamiento.');
  }
  return scaledValue;
}

export function fromScaledPercent(value: bigint | number): number {
  const scaledValue = typeof value === 'bigint' ? value : BigInt(value);
  if (scaledValue < 0n || scaledValue > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('El porcentaje almacenado está fuera del rango seguro.');
  }
  return Number(scaledValue) / Number(DISCOUNT_PERCENT_SCALE);
}