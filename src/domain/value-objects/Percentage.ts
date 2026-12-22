import { ValidationError } from '../../shared/errors.js';
import { Money } from './Money.js';

export class Percentage {
  private constructor(private readonly _value: number) {}

  static create(value: number): Percentage {
    if (!Number.isFinite(value)) {
      throw new ValidationError('Percentage must be a finite number');
    }
    if (value < 0 || value > 100) {
      throw new ValidationError('Percentage must be between 0 and 100');
    }
    return new Percentage(value);
  }

  get value(): number {
    return this._value;
  }

  get decimal(): number {
    return this._value / 100;
  }

  of(amount: number): number {
    return Money.create(amount).multiply(this.decimal).value;
  }

  apply(amount: Money): Money {
    return amount.multiply(this.decimal);
  }

  addTo(amount: Money): Money {
    const part = this.apply(amount);
    return amount.add(part);
  }

  subtractFrom(amount: Money): Money {
    const part = this.apply(amount);
    return amount.subtract(part);
  }

  equals(other: Percentage): boolean {
    return this._value === other._value;
  }

  toString(): string {
    return `${this._value}%`;
  }

  toNumber(): number {
    return this._value;
  }
}
