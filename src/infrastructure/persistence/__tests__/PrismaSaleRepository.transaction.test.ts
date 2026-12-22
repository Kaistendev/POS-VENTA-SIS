import type { PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { RegisterSaleDTO } from '../../../domain/dtos.js';
import { PrismaSaleRepository } from '../PrismaSaleRepository.js';

const createTransactionClient = () => ({
  sale: { create: vi.fn().mockResolvedValue({ id: 42 }) },
  saleItem: { create: vi.fn().mockResolvedValue(undefined) },
  product: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
  inventoryMovement: { create: vi.fn().mockResolvedValue(undefined) },
  cashRegister: { update: vi.fn().mockResolvedValue(undefined) },
});

type TransactionClient = ReturnType<typeof createTransactionClient>;

const makeRepository = (tx = createTransactionClient()) => {
  const transaction = vi.fn(async (callback: (client: TransactionClient) => Promise<unknown>) => callback(tx));
  const prisma = { $transaction: transaction } as unknown as PrismaClient;

  return { repository: new PrismaSaleRepository(prisma), transaction, tx };
};

const saleInput: RegisterSaleDTO = {
  cash_register_id: 3,
  client_id: 1,
  subtotal: 30,
  tax_amount: 0,
  total: 30,
  discount_total: 0,
  payment_method: 'CASH',
  exchange_rate: 1,
  items: [
    {
      product_id: 10,
      quantity: 2,
      unit_price: 10,
      purchase_price: 4,
      discount_type: 'PERCENTAGE',
      discount_value: 12.5,
      discount_amount: 0.5,
      final_unit_price: 9.75,
    },
    { product_id: 11, quantity: 1, unit_price: 10, purchase_price: 5 },
  ],
};

describe('PrismaSaleRepository.registerSale transaction', () => {
  it('writes sale, stock movements and cash totals through one transaction client', async () => {
    const { repository, transaction, tx } = makeRepository();

    await expect(repository.registerSale(saleInput)).resolves.toBe(42);

    expect(transaction).toHaveBeenCalledOnce();
    expect(tx.sale.create).toHaveBeenCalledOnce();
    expect(tx.sale.create).toHaveBeenCalledWith({
      data: {
        cash_register_id: 3,
        client_id: 1,
        subtotal: 3000n,
        tax_amount: 0n,
        total: 3000n,
        discount_total: 0n,
        payment_method: 'CASH',
        exchange_rate: 1,
      },
    });
    expect(tx.saleItem.create).toHaveBeenNthCalledWith(1, {
      data: expect.objectContaining({
        sale_id: 42,
        product_id: 10,
        quantity: 2,
        unit_price: 1000n,
        purchase_price: 400n,
        discount_value: 12_500_000n,
        discount_amount: 50n,
        final_unit_price: 975n,
      }),
    });
    expect(tx.saleItem.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({ sale_id: 42, product_id: 11, quantity: 1 }),
    });
    expect(tx.product.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 10, stock: { gte: 2 } },
      data: { stock: { decrement: 2 } },
    });
    expect(tx.product.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: 11, stock: { gte: 1 } },
      data: { stock: { decrement: 1 } },
    });
    expect(tx.inventoryMovement.create).toHaveBeenCalledTimes(2);
    expect(tx.inventoryMovement.create).toHaveBeenNthCalledWith(1, {
      data: { product_id: 10, type: 'SALIDA', quantity: 2, reason: 'VENTA' },
    });
    expect(tx.cashRegister.update).toHaveBeenCalledOnce();
    expect(tx.cashRegister.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { total_sales: { increment: 3000n } },
    });
  });

  it.each(['sale', 'detail', 'stock', 'movement', 'cash', 'insufficient stock'] as const)(
    'propagates a %s failure from the transaction callback', async (failureStage) => {
      const { repository, transaction, tx } = makeRepository();
      const persistenceError = new Error(`Failure at ${failureStage}`);

      if (failureStage === 'sale') tx.sale.create.mockRejectedValueOnce(persistenceError);
      if (failureStage === 'detail') tx.saleItem.create.mockRejectedValueOnce(persistenceError);
      if (failureStage === 'stock') tx.product.updateMany.mockRejectedValueOnce(persistenceError);
      if (failureStage === 'movement') tx.inventoryMovement.create.mockRejectedValueOnce(persistenceError);
      if (failureStage === 'cash') tx.cashRegister.update.mockRejectedValueOnce(persistenceError);
      if (failureStage === 'insufficient stock') tx.product.updateMany.mockResolvedValueOnce({ count: 0 });

      const expectedError = failureStage === 'insufficient stock'
        ? `Stock insuficiente para el producto ${saleInput.items[0].product_id}`
        : persistenceError.message;
      await expect(repository.registerSale(saleInput)).rejects.toThrow(expectedError);

      expect(transaction).toHaveBeenCalledOnce();
      if (failureStage === 'sale') {
        expect(tx.saleItem.create).not.toHaveBeenCalled();
        expect(tx.product.updateMany).not.toHaveBeenCalled();
      }
      if (failureStage === 'detail') expect(tx.product.updateMany).not.toHaveBeenCalled();
      if (failureStage === 'stock' || failureStage === 'insufficient stock') {
        expect(tx.inventoryMovement.create).not.toHaveBeenCalled();
      }
      if (failureStage !== 'cash') expect(tx.cashRegister.update).not.toHaveBeenCalled();
    },
  );
});