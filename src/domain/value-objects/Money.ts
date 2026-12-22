import { ValidationError } from '../../shared/errors.js';

export interface DecimalRatio {
  numerator: bigint;
  denominator: bigint;
}

const decimalRatio = (value: number): DecimalRatio => {
  if (!Number.isFinite(value)) {
    throw new ValidationError('Money amount must be a finite number');
  }

  const formatted = value.toString().toLowerCase();
  const exponentIndex = formatted.indexOf('e');
  const mantissa = exponentIndex === -1 ? formatted : formatted.slice(0, exponentIndex);
  const exponent = exponentIndex === -1 ? 0 : Number(formatted.slice(exponentIndex + 1));
  const negative = mantissa.startsWith('-');
  const unsignedMantissa = negative ? mantissa.slice(1) : mantissa;
  const decimalIndex = unsignedMantissa.indexOf('.');
  const whole = decimalIndex === -1 ? unsignedMantissa : unsignedMantissa.slice(0, decimalIndex);
  const fraction = decimalIndex === -1 ? '' : unsignedMantissa.slice(decimalIndex + 1);
  const digits = `${whole}${fraction}`;

  if (!digits || !Number.isInteger(exponent) || [...digits].some((digit) => digit < '0' || digit > '9')) {
    throw new ValidationError('Money amount must be a finite number');
  }

  let numerator = BigInt(digits) * (negative ? -1n : 1n);
  const scale = fraction.length - exponent;
  let denominator = 1n;

  if (scale > 0) denominator = 10n ** BigInt(scale);
  else if (scale < 0) numerator *= 10n ** BigInt(-scale);

  return { numerator, denominator };
};

const roundHalfUp = (numerator: bigint, denominator: bigint): bigint => {
  if (denominator <= 0n) throw new ValidationError('Ratio denominator must be positive');
  if (numerator < 0n) return -roundHalfUp(-numerator, denominator);
  return (numerator + denominator / 2n) / denominator;
};

export class Money {
  private readonly _cents: bigint;

  private constructor(cents: bigint) {
    this._cents = cents;
  }

  static create(amount: number): Money {
    if (amount < 0) {
      throw new ValidationError('Money amount cannot be negative');
    }
    return Money.fromSignedAmount(amount);
  }

  static fromSignedAmount(amount: number): Money {
    const ratio = decimalRatio(amount);
    return new Money(roundHalfUp(ratio.numerator * 100n, ratio.denominator));
  }

  static zero(): Money {
    return new Money(0n);
  }

  static fromCents(cents: number | bigint): Money {
    const integerCents = Money.toIntegerCents(cents);
    if (integerCents < 0n) {
      throw new ValidationError('Cents cannot be negative');
    }
    return new Money(integerCents);
  }

  static fromSignedCents(cents: number | bigint): Money {
    return new Money(Money.toIntegerCents(cents));
  }

  static ratioFromNumber(value: number): DecimalRatio {
    return decimalRatio(value);
  }

  private static toIntegerCents(cents: number | bigint): bigint {
    if (typeof cents === 'bigint') return cents;
    if (!Number.isSafeInteger(cents)) {
      throw new ValidationError('Cents must be a safe integer');
    }
    return BigInt(cents);
  }

  get value(): number {
    return this.toNumber();
  }

  get cents(): bigint {
    return this._cents;
  }

  add(other: Money): Money {
    return new Money(this._cents + other._cents);
  }

  subtract(other: Money): Money {
    if (other._cents > this._cents) {
      throw new ValidationError('Cannot subtract a larger amount');
    }
    return new Money(this._cents - other._cents);
  }

  multiply(factor: number): Money {
    const ratio = decimalRatio(factor);
    if (ratio.numerator < 0n) {
      throw new ValidationError('Multiplication factor cannot be negative');
    }
    return this.multiplyRatio(ratio.numerator, ratio.denominator);
  }

  multiplyRatio(numerator: bigint, denominator: bigint): Money {
    if (numerator < 0n) {
      throw new ValidationError('Multiplication factor cannot be negative');
    }
    return new Money(roundHalfUp(this._cents * numerator, denominator));
  }

  subtractSigned(other: Money): Money {
    return new Money(this._cents - other._cents);
  }

  equals(other: Money): boolean {
    return this._cents === other._cents;
  }

  isGreaterThan(other: Money): boolean {
    return this._cents > other._cents;
  }

  isLessThan(other: Money): boolean {
    return this._cents < other._cents;
  }

  toString(): string {
    const sign = this._cents < 0n ? '-' : '';
    const absoluteCents = this._cents < 0n ? -this._cents : this._cents;
    const units = absoluteCents / 100n;
    const cents = (absoluteCents % 100n).toString().padStart(2, '0');
    return `${sign}${units}.${cents}`;
  }

  toNumber(): number {
    if (this._cents > BigInt(Number.MAX_SAFE_INTEGER) || this._cents < BigInt(Number.MIN_SAFE_INTEGER)) {
      throw new ValidationError('Money amount exceeds the safe number range');
    }
    return Number(this._cents) / 100;
  }
}
