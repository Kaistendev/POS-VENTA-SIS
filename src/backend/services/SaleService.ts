import { ISaleRepository } from '../../domain/ports/ISaleRepository.js';
import { IProductRepository } from '../../domain/ports/IProductRepository.js';
import { IClientRepository } from '../../domain/ports/IClientRepository.js';
import { ICashRegisterRepository } from '../../domain/ports/ICashRegisterRepository.js';
import { ISettingsRepository } from '../../domain/ports/ISettingsRepository.js';
import { IAuditLogRepository } from '../../domain/ports/IAuditLogRepository.js';
import { IDiscountRepository } from '../../domain/ports/IDiscountRepository.js';
import { SaleFilterDTO, RegisterSaleDTO } from '../../domain/dtos.js';
import { IDashboardRepository } from '../../domain/ports/IDashboardRepository.js';
import { NotFoundError, BusinessRuleError } from '../../shared/errors.js';
import { saleSchema, taxSettingsSchema } from '../../shared/schemas.js';
import { Money } from '../../domain/value-objects/Money.js';
import { Percentage } from '../../domain/value-objects/Percentage.js';

export class SaleService {
  constructor(
    private saleRepo: ISaleRepository,
    private productRepo: IProductRepository,
    private clientRepo: IClientRepository,
    private cashRegisterRepo: ICashRegisterRepository,
    private settingsRepo: ISettingsRepository,
    private auditLogRepo: IAuditLogRepository,
    private discountRepo: IDiscountRepository,
    private dashboardService: IDashboardRepository,
  ) {}

  async getAllSales(startDate?: Date, endDate?: Date, clientId?: number, cashRegisterId?: number) {
    const filter: SaleFilterDTO = {};
    if (startDate) filter.startDate = startDate;
    if (endDate) filter.endDate = endDate;
    if (clientId) filter.clientId = clientId;
    if (cashRegisterId) filter.cashRegisterId = cashRegisterId;

    return this.saleRepo.findAll(filter);
  }

  async getSaleDetails(id: number) {
    const sale = await this.saleRepo.findById(id);
    if (!sale) throw new NotFoundError('Venta');
    return sale;
  }

  async getTodaySales() {
    return this.saleRepo.findToday();
  }

  async getSalesStats(startDate?: Date, endDate?: Date) {
    return this.saleRepo.getStats(startDate, endDate);
  }

  async getLastSale() {
    return this.saleRepo.findLast();
  }

  async registerSale(saleData: any, itemsData: any[], userId: number = 1) {
    const validated = saleSchema.parse({ ...saleData, items: itemsData });

    const cashRegister = await this.cashRegisterRepo.findOpen();
    if (!cashRegister) throw new BusinessRuleError('La caja no está abierta o no existe.');

    let finalClientId = validated.client_id;
    const clientDni = validated.client_dni?.trim() || undefined;
    const clientName = validated.client_name?.trim() || undefined;

    if (Boolean(clientDni) !== Boolean(clientName)) {
      throw new BusinessRuleError('Debe proporcionar el nombre y el documento del cliente.');
    }

    if (clientDni && clientName && !finalClientId) {
      const existingClient = await this.clientRepo.findByDni(clientDni);
      if (existingClient) {
        finalClientId = existingClient.id;
      } else {
        const client = await this.clientRepo.create({
          dni: clientDni,
          name: clientName,
          code: `CLI-${Date.now()}`,
        });
        finalClientId = client.id;
      }
    }

    finalClientId ??= 1;
    const client = await this.clientRepo.findById(finalClientId);
    if (!client) throw new NotFoundError('Cliente', finalClientId);

    const productIds = validated.items.map((item: any) => item.product_id);
    const products = await this.productRepo.findByIds(productIds);
    const productMap = new Map(products.map((product) => [product.id, product] as const));

    for (const item of validated.items) {
      const product = productMap.get(item.product_id);
      if (!product) throw new NotFoundError(`Producto`, item.product_id);
      if (
        !Number.isFinite(product.price_sale)
        || product.price_sale < 0
        || !Number.isFinite(product.price_purchase)
        || product.price_purchase < 0
      ) {
        throw new BusinessRuleError(`El producto "${product.name}" tiene precios inválidos.`);
      }
      if (product.stock < item.quantity) {
        throw new BusinessRuleError(
          `Stock insuficiente para "${product.name}". Stock actual: ${product.stock}, Cantidad solicitada: ${item.quantity}`,
        );
      }
    }

    const rawTotalMoney = validated.items.reduce((total, item) => {
      const product = productMap.get(item.product_id);
      if (!product) throw new NotFoundError('Producto', item.product_id);
      return total.add(Money.create(product.price_sale).multiply(item.quantity));
    }, Money.zero());
    const rawTotal = rawTotalMoney.toNumber();

    const itemsWithPurchasePrice = await Promise.all(validated.items.map(async (item: any) => {
      const product = productMap.get(item.product_id);
      if (!product) throw new NotFoundError('Producto', item.product_id);

      const unitPrice = product.price_sale;
      const lineTotal = Money.create(unitPrice).multiply(item.quantity);
      let discountAmountMoney = Money.zero();
      let finalUnitPrice = unitPrice;
      let discountName: string | null = null;
      let discountType: string | null = null;
      let discountValue: number | null = null;

      if (item.discount_id) {
        const discount = await this.discountRepo.findById(item.discount_id);
        if (!discount) throw new NotFoundError('Descuento', item.discount_id);
        if (!discount.is_active) throw new BusinessRuleError(`El descuento "${discount.name}" no está activo.`);
        if (discount.expires_at && discount.expires_at.getTime() <= Date.now()) {
          throw new BusinessRuleError(`El descuento "${discount.name}" ya venció.`);
        }
        if (
          !Number.isFinite(discount.value)
          || discount.value < 0
          || (discount.type === 'PERCENTAGE' && discount.value > 100)
          || !['PERCENTAGE', 'FIXED_AMOUNT'].includes(discount.type)
        ) {
          throw new BusinessRuleError(`El descuento "${discount.name}" tiene una configuración inválida.`);
        }

        const applicableDiscounts = await this.discountRepo.findApplicableToProduct(item.product_id, rawTotal);
        if (!applicableDiscounts.some((applicableDiscount) => applicableDiscount.id === discount.id)) {
          throw new BusinessRuleError(`El descuento "${discount.name}" no es aplicable a este producto o importe.`);
        }

        discountName = discount.name;
        discountType = discount.type;
        discountValue = discount.value;
        if (discount.type === 'PERCENTAGE') {
          discountAmountMoney = Percentage.create(discount.value).apply(lineTotal);
        } else {
          const fixedDiscount = Money.create(discount.value);
          discountAmountMoney = fixedDiscount.isGreaterThan(lineTotal) ? lineTotal : fixedDiscount;
        }
      }
      const finalLineTotal = lineTotal.subtract(discountAmountMoney);
      finalUnitPrice = finalLineTotal.multiply(1 / item.quantity).toNumber();

      return {
        product_id: item.product_id,
        quantity: item.quantity,
        unit_price: unitPrice,
        purchase_price: product.price_purchase,
        discount_name: discountName,
        discount_type: discountType,
        discount_value: discountValue,
        discount_amount: discountAmountMoney.toNumber(),
        final_unit_price: finalUnitPrice,
      };
    }));

    const totalDiscountMoney = itemsWithPurchasePrice.reduce(
      (total: Money, item: any) => total.add(Money.create(item.discount_amount || 0)),
      Money.zero(),
    );

    const taxSettings = taxSettingsSchema.parse(await this.settingsRepo.getTaxSettings());
    const discountedTotal = rawTotalMoney.subtract(totalDiscountMoney);
    let subtotalMoney = discountedTotal;
    let taxAmountMoney = Money.zero();

    if (taxSettings.taxType !== 'none' && taxSettings.taxRate > 0) {
      const taxRate = Money.ratioFromNumber(taxSettings.taxRate);
      if (taxSettings.taxIncluded) {
        taxAmountMoney = discountedTotal.multiplyRatio(
          taxRate.numerator,
          taxRate.denominator + taxRate.numerator,
        );
        subtotalMoney = discountedTotal.subtract(taxAmountMoney);
      } else {
        taxAmountMoney = subtotalMoney.multiplyRatio(taxRate.numerator, taxRate.denominator);
      }
    }
    const totalMoney = subtotalMoney.add(taxAmountMoney);
    const subtotal = subtotalMoney.toNumber();
    const taxAmount = taxAmountMoney.toNumber();
    const total = totalMoney.toNumber();
    const totalDiscount = totalDiscountMoney.toNumber();

    const registerInput: RegisterSaleDTO = {
      cash_register_id: validated.cash_register_id,
      client_id: finalClientId,
      subtotal,
      tax_amount: taxAmount,
      total,
      discount_total: totalDiscount,
      items: itemsWithPurchasePrice,
      payment_method: validated.payment_method,
      exchange_rate: validated.exchange_rate ?? 0,
    };

    const saleId = await this.saleRepo.registerSale(registerInput);

    this.dashboardService.invalidateCache();

    await this.auditLogRepo.create({
      userId,
      action: 'CREATE_SALE',
      entity: 'sales',
      entity_id: saleId,
    });

    return { success: true, id: saleId };
  }

  async cancelSale(saleId: number, userId: number = 1) {
    const sale = await this.saleRepo.findById(saleId);
    if (!sale) throw new NotFoundError('Venta');

    await this.saleRepo.cancelSale(saleId);

    this.dashboardService.invalidateCache();

    await this.auditLogRepo.create({
      userId,
      action: 'CANCEL_SALE',
      entity: 'sales',
      entity_id: saleId,
    });

    return { success: true };
  }
}
