import { describe, expect, it, vi } from 'vitest';
import { SaleService } from '../SaleService.js';
import type { ISaleRepository } from '../../../domain/ports/ISaleRepository.js';
import type { IProductRepository } from '../../../domain/ports/IProductRepository.js';
import type { IClientRepository } from '../../../domain/ports/IClientRepository.js';
import type { ICashRegisterRepository } from '../../../domain/ports/ICashRegisterRepository.js';
import type { ISettingsRepository } from '../../../domain/ports/ISettingsRepository.js';
import type { IAuditLogRepository } from '../../../domain/ports/IAuditLogRepository.js';
import type { IDiscountRepository } from '../../../domain/ports/IDiscountRepository.js';
import type { IDashboardRepository } from '../../../domain/ports/IDashboardRepository.js';
import type { Product } from '../../../domain/models.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors.js';

const makeProduct = (priceSale: number): Product => ({
  id: 5,
  sku: 'SKU-5',
  name: 'Producto',
  description: null,
  category_id: null,
  supplier_id: null,
  price_purchase: 4,
  price_sale: priceSale,
  stock: 10,
  min_stock: 2,
  created_at: new Date(),
  updated_at: new Date(),
});

const makeSaleService = (products: Product[]) => {
  const saleRepo = {
    registerSale: vi.fn().mockResolvedValue(42),
  } as unknown as ISaleRepository;
  const productRepo = {
    findByIds: vi.fn().mockResolvedValue(products),
  } as unknown as IProductRepository;
  const clientRepo = {
    findById: vi.fn().mockResolvedValue({ id: 1 }),
    findByDni: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockResolvedValue({ id: 2 }),
  } as unknown as IClientRepository;
  const cashRegisterRepo = {
    findOpen: vi.fn().mockResolvedValue({ id: 3 }),
  } as unknown as ICashRegisterRepository;
  const settingsRepo = {
    getTaxSettings: vi.fn().mockResolvedValue({ taxType: 'none', taxRate: 0, taxIncluded: false }),
  } as unknown as ISettingsRepository & { getTaxSettings: ReturnType<typeof vi.fn> };
  const auditLogRepo = {
    create: vi.fn().mockResolvedValue(undefined),
  } as unknown as IAuditLogRepository;
  const discountRepo = {
    findById: vi.fn().mockResolvedValue(null),
    findApplicableToProduct: vi.fn().mockResolvedValue([]),
  } as unknown as IDiscountRepository & {
    findById: ReturnType<typeof vi.fn>;
    findApplicableToProduct: ReturnType<typeof vi.fn>;
  };
  const dashboardService = {
    invalidateCache: vi.fn(),
  } as unknown as IDashboardRepository;

  return {
    service: new SaleService(
      saleRepo,
      productRepo,
      clientRepo,
      cashRegisterRepo,
      settingsRepo,
      auditLogRepo,
      discountRepo,
      dashboardService,
    ),
    saleRepo,
    clientRepo,
    settingsRepo,
    discountRepo,
  };
};

describe('SaleService.registerSale', () => {
  it('uses the persisted product price instead of a price supplied in the sale payload', async () => {
    const { service, saleRepo } = makeSaleService([makeProduct(25)]);

    await service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 2, unit_price: 0.01 }],
    );

    expect(saleRepo.registerSale).toHaveBeenCalledWith(expect.objectContaining({
      subtotal: 50,
      total: 50,
      items: [expect.objectContaining({
        product_id: 5,
        quantity: 2,
        unit_price: 25,
      })],
    }));
  });

  it('recalculates each line and aggregate totals from persisted products', async () => {
    const secondProduct = {
      ...makeProduct(10),
      id: 6,
      sku: 'SKU-6',
      name: 'Producto secundario',
      price_purchase: 3,
    };
    const { service, saleRepo, settingsRepo } = makeSaleService([makeProduct(25), secondProduct]);
    vi.mocked(settingsRepo.getTaxSettings).mockResolvedValue({
      taxType: 'iva',
      taxRate: 0.16,
      taxIncluded: false,
    });

    await service.registerSale(
      {
        cash_register_id: 3,
        client_id: 1,
        payment_method: 'CASH',
        subtotal: 1,
        discount_total: 2,
        tax_amount: 0,
        total: 3,
      },
      [
        { product_id: 5, quantity: 2, unit_price: 0.01 },
        { product_id: 6, quantity: 3, unit_price: 999 },
      ],
    );

    expect(saleRepo.registerSale).toHaveBeenCalledOnce();
    expect(saleRepo.registerSale).toHaveBeenCalledWith(expect.objectContaining({
      cash_register_id: 3,
      client_id: 1,
      subtotal: 80,
      discount_total: 0,
      tax_amount: 12.8,
      total: 92.8,
      items: [
        expect.objectContaining({
          product_id: 5,
          quantity: 2,
          unit_price: 25,
          purchase_price: 4,
        }),
        expect.objectContaining({
          product_id: 6,
          quantity: 3,
          unit_price: 10,
          purchase_price: 3,
        }),
      ],
    }));
  });

  it('rejects a sale that references a product missing from persistence', async () => {
    const { service, saleRepo } = makeSaleService([]);

    await expect(service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: 10 }],
    )).rejects.toBeInstanceOf(NotFoundError);

    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });

  it('rejects a mixed cart before persisting when one product is missing', async () => {
    const { service, saleRepo } = makeSaleService([makeProduct(25)]);

    await expect(service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [
        { product_id: 5, quantity: 1, unit_price: 25 },
        { product_id: 6, quantity: 1, unit_price: 10 },
      ],
    )).rejects.toBeInstanceOf(NotFoundError);

    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });

  it('rejects a sale that references a client missing from persistence', async () => {
    const { service, saleRepo, clientRepo } = makeSaleService([makeProduct(25)]);
    vi.mocked(clientRepo.findById).mockResolvedValue(null);

    await expect(service.registerSale(
      { cash_register_id: 3, client_id: 99, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: 25 }],
    )).rejects.toBeInstanceOf(NotFoundError);

    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });

  it('rejects a sale when the default client is missing', async () => {
    const { service, saleRepo, clientRepo } = makeSaleService([makeProduct(25)]);
    vi.mocked(clientRepo.findById).mockResolvedValue(null);

    await expect(service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: 25 }],
    )).rejects.toBeInstanceOf(NotFoundError);

    expect(clientRepo.findById).toHaveBeenCalledWith(1);
    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });

  it('rejects incomplete customer details instead of silently assigning a different client', async () => {
    const { service, saleRepo } = makeSaleService([makeProduct(25)]);

    await expect(service.registerSale(
      { cash_register_id: 3, client_id: undefined, client_name: 'Cliente', client_dni: null, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: 25 }],
    )).rejects.toBeInstanceOf(BusinessRuleError);

    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });

  it('rejects a sale that references a missing discount', async () => {
    const { service, saleRepo } = makeSaleService([makeProduct(25)]);

    await expect(service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: 25, discount_id: 8 }],
    )).rejects.toBeInstanceOf(NotFoundError);

    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });

  it('rejects a discount that is not applicable to the product and purchase amount', async () => {
    const { service, saleRepo, discountRepo } = makeSaleService([makeProduct(25)]);
    vi.mocked(discountRepo.findById).mockResolvedValue({
      id: 8,
      name: 'Descuento',
      type: 'PERCENTAGE',
      value: 10,
      is_active: true,
    } as never);

    await expect(service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: 25, discount_id: 8 }],
    )).rejects.toBeInstanceOf(BusinessRuleError);

    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });

  it('rejects an inactive discount', async () => {
    const { service, saleRepo, discountRepo } = makeSaleService([makeProduct(25)]);
    vi.mocked(discountRepo.findById).mockResolvedValue({
      id: 8,
      name: 'Descuento inactivo',
      type: 'PERCENTAGE',
      value: 10,
      is_active: false,
    } as never);

    await expect(service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: 25, discount_id: 8 }],
    )).rejects.toBeInstanceOf(BusinessRuleError);

    expect(discountRepo.findApplicableToProduct).not.toHaveBeenCalled();
    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });

  it('rejects a discount after its inclusive expiration date has passed', async () => {
    const { service, saleRepo, discountRepo } = makeSaleService([makeProduct(25)]);
    vi.mocked(discountRepo.findById).mockResolvedValue({
      id: 8,
      name: 'Descuento vencido',
      type: 'PERCENTAGE',
      value: 10,
      is_active: true,
      expires_at: new Date('2000-01-01T23:59:59.999'),
    } as never);

    await expect(service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: 25, discount_id: 8 }],
    )).rejects.toBeInstanceOf(BusinessRuleError);

    expect(discountRepo.findApplicableToProduct).not.toHaveBeenCalled();
    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });

  it('rejects percentage discounts above 100 percent', async () => {
    const { service, saleRepo, discountRepo } = makeSaleService([makeProduct(25)]);
    vi.mocked(discountRepo.findById).mockResolvedValue({
      id: 8,
      name: 'Descuento inválido',
      type: 'PERCENTAGE',
      value: 150,
      is_active: true,
    } as never);

    await expect(service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: 25, discount_id: 8 }],
    )).rejects.toBeInstanceOf(BusinessRuleError);

    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });

  it('calculates tax from persisted settings after applying an eligible discount', async () => {
    const { service, saleRepo, discountRepo, settingsRepo } = makeSaleService([makeProduct(25)]);
    vi.mocked(discountRepo.findById).mockResolvedValue({
      id: 8,
      name: 'Descuento',
      type: 'PERCENTAGE',
      value: 10,
      is_active: true,
    } as never);
    vi.mocked(discountRepo.findApplicableToProduct).mockResolvedValue([{ id: 8 } as never]);
    vi.mocked(settingsRepo.getTaxSettings).mockResolvedValue({
      taxType: 'iva',
      taxRate: 0.16,
      taxIncluded: false,
    });

    await service.registerSale(
      {
        cash_register_id: 3,
        client_name: null,
        client_dni: null,
        payment_method: 'CASH',
        subtotal: 999,
        discount_total: 999,
        tax_amount: 999,
        total: 1,
      },
      [{ product_id: 5, quantity: 2, unit_price: 0.01, discount_id: 8 }],
    );

    expect(discountRepo.findApplicableToProduct).toHaveBeenCalledWith(5, 50);
    expect(saleRepo.registerSale).toHaveBeenCalledWith(expect.objectContaining({
      subtotal: 45,
      discount_total: 5,
      tax_amount: 7.2,
      total: 52.2,
      items: [expect.objectContaining({
        unit_price: 25,
        discount_amount: 5,
        final_unit_price: 22.5,
      })],
    }));
  });

  it('checks a discount minimum against the persisted cart total, not each line', async () => {
    const { service, discountRepo } = makeSaleService([makeProduct(25)]);
    vi.mocked(discountRepo.findById).mockResolvedValue({
      id: 8,
      name: 'Compra mínima',
      type: 'PERCENTAGE',
      value: 10,
      is_active: true,
      min_purchase_amount: 40,
    } as never);
    vi.mocked(discountRepo.findApplicableToProduct).mockResolvedValue([{ id: 8 } as never]);

    await service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [
        { product_id: 5, quantity: 1, unit_price: 25, discount_id: 8 },
        { product_id: 5, quantity: 1, unit_price: 25 },
      ],
    );

    expect(discountRepo.findApplicableToProduct).toHaveBeenCalledWith(5, 50);
  });

  it('extracts tax from prices that already include it', async () => {
    const { service, saleRepo, settingsRepo } = makeSaleService([makeProduct(50)]);
    vi.mocked(settingsRepo.getTaxSettings).mockResolvedValue({
      taxType: 'iva',
      taxRate: 0.16,
      taxIncluded: true,
    });

    await service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: 50 }],
    );

    expect(saleRepo.registerSale).toHaveBeenCalledWith(expect.objectContaining({
      subtotal: 43.1,
      tax_amount: 6.9,
      total: 50,
    }));
  });

  it('rejects invalid persisted tax settings before registering a sale', async () => {
    const { service, saleRepo, settingsRepo } = makeSaleService([makeProduct(50)]);
    vi.mocked(settingsRepo.getTaxSettings).mockResolvedValue({
      taxType: 'iva',
      taxRate: 1.5,
      taxIncluded: false,
    });

    await expect(service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: 50 }],
    )).rejects.toThrow();

    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });

  it('rejects non-finite renderer prices and exchange rates before registering a sale', async () => {
    const { service, saleRepo } = makeSaleService([makeProduct(25)]);

    await expect(service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH', exchange_rate: Number.POSITIVE_INFINITY },
      [{ product_id: 5, quantity: 1, unit_price: 25 }],
    )).rejects.toThrow();

    await expect(service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: Number.POSITIVE_INFINITY }],
    )).rejects.toThrow();

    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });

  it('rejects non-finite persisted product prices before calculating sale totals', async () => {
    const { service, saleRepo } = makeSaleService([makeProduct(Number.POSITIVE_INFINITY)]);

    await expect(service.registerSale(
      { cash_register_id: 3, payment_method: 'CASH' },
      [{ product_id: 5, quantity: 1, unit_price: 25 }],
    )).rejects.toThrow();

    expect(saleRepo.registerSale).not.toHaveBeenCalled();
  });
});