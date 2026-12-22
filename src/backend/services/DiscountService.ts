import { IDiscountRepository } from '../../domain/ports/IDiscountRepository.js';
import { CreateDiscountDTO, UpdateDiscountDTO } from '../../domain/dtos.js';
import { NotFoundError } from '../../shared/errors.js';
import { Money } from '../../domain/value-objects/Money.js';
import { Percentage } from '../../domain/value-objects/Percentage.js';

export class DiscountService {
  constructor(
    private discountRepo: IDiscountRepository,
  ) {}

  async getAllDiscounts(activeOnly?: boolean) {
    return this.discountRepo.findAll(activeOnly);
  }

  async getDiscountById(id: number) {
    const discount = await this.discountRepo.findById(id);
    if (!discount) throw new NotFoundError('Descuento');
    return discount;
  }

  async createDiscount(data: CreateDiscountDTO, _userId: number = 1) {
    const discount = await this.discountRepo.create(data);
    return { success: true, id: discount.id };
  }

  async updateDiscount(id: number, data: UpdateDiscountDTO) {
    await this.getDiscountById(id);
    const discount = await this.discountRepo.update(id, data);
    return { success: true, discount };
  }

  async deleteDiscount(id: number) {
    await this.getDiscountById(id);
    await this.discountRepo.delete(id);
    return { success: true };
  }

  async getApplicableDiscounts(productId: number, totalAmount?: number) {
    return this.discountRepo.findApplicableToProduct(productId, totalAmount);
  }

  calculateDiscount(
    product: { price_sale: number },
    discount: { type: string; value: number },
    quantity: number,
  ): { finalUnitPrice: number; discountAmount: number } {
    const lineTotal = Money.create(product.price_sale).multiply(quantity);
    let discountAmount: Money;

    if (discount.type === 'PERCENTAGE') {
      discountAmount = Percentage.create(discount.value).apply(lineTotal);
    } else {
      const fixedDiscount = Money.create(discount.value);
      discountAmount = fixedDiscount.isGreaterThan(lineTotal) ? lineTotal : fixedDiscount;
    }

    const finalLineTotal = lineTotal.subtract(discountAmount);
    const finalUnitPrice = finalLineTotal.multiply(1 / quantity).toNumber();

    return { finalUnitPrice, discountAmount: discountAmount.toNumber() };
  }
}
