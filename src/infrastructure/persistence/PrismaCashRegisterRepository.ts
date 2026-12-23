import type { PrismaClient } from '@prisma/client';
import { ICashRegisterRepository } from '../../domain/ports/ICashRegisterRepository.js';
import { CashRegister, CashRegisterWithSales } from '../../domain/models.js';
import { buildDateFilter } from '../../shared/helpers.js';
import { fromPrismaMoney } from './moneyMappers.js';
import { fromMinorUnits, toMinorUnits } from '../../shared/moneyCodec.js';
import { Money } from '../../domain/value-objects/Money.js';

export class PrismaCashRegisterRepository implements ICashRegisterRepository {
  constructor(private prisma: PrismaClient) {}

  async findOpen(): Promise<CashRegister | null> {
    const register = await this.prisma.cashRegister.findFirst({
      where: { closed_at: null },
      orderBy: { opened_at: 'desc' },
    });
    return fromPrismaMoney(register) as unknown as CashRegister | null;
  }

  async findById(id: number): Promise<CashRegisterWithSales | null> {
    const register = await this.prisma.cashRegister.findUnique({
      where: { id },
      include: {
        sales: {
          include: {
            client: true,
            items: { include: { product: true } },
          },
        },
      },
    });
    return fromPrismaMoney(register) as unknown as CashRegisterWithSales | null;
  }

  async findAll(startDate?: Date, endDate?: Date): Promise<(CashRegister & { _count?: { sales: number } })[]> {
    const where: any = {};
    Object.assign(where, buildDateFilter('opened_at', startDate, endDate));

    const registers = await this.prisma.cashRegister.findMany({
      where,
      include: { _count: { select: { sales: true } } },
      orderBy: { opened_at: 'desc' },
    });
    return fromPrismaMoney(registers) as unknown as (CashRegister & { _count?: { sales: number } })[];
  }

  async create(openingAmount: number): Promise<CashRegister> {
    return this.prisma.cashRegister.create({
      data: { opening_amount: toMinorUnits(openingAmount), total_sales: 0n },
    }).then((register) => fromPrismaMoney(register) as unknown as CashRegister);
  }

  async close(id: number, closingAmount: number, difference: number, status: string): Promise<void> {
    await this.prisma.cashRegister.update({
      where: { id },
      data: {
        closed_at: new Date(),
        closing_amount: toMinorUnits(closingAmount),
        difference: toMinorUnits(difference),
        status,
      },
    });
  }

  async updateTotalSales(id: number, delta: number): Promise<void> {
    await this.prisma.cashRegister.update({
      where: { id },
      data: { total_sales: { increment: toMinorUnits(delta) } },
    });
  }

  async getSalesCount(id: number, since: Date): Promise<number> {
    return this.prisma.sale.count({
      where: { cash_register_id: id, created_at: { gte: since } },
    });
  }

  async getTotalInflow(): Promise<number> {
    const result = await this.prisma.cashRegister.aggregate({
      _sum: { opening_amount: true, total_sales: true },
    });
    return fromMinorUnits(result._sum.opening_amount ?? 0n) + fromMinorUnits(result._sum.total_sales ?? 0n);
  }

  async getDailySummary(registerId: number): Promise<any> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const where = {
      cash_register_id: registerId,
      created_at: { gte: startOfDay, lte: endOfDay },
    };

    const register = await this.prisma.cashRegister.findFirst({
      where: { id: registerId, opened_at: { gte: startOfDay } },
    });

    if (!register) throw new Error('Caja no encontrada o no está abierta hoy.');

    const salesStats = await this.prisma.sale.aggregate({
      where,
      _count: { id: true },
      _sum: { total: true },
      _avg: { total: true },
    });

    const salesByPayment = await this.prisma.sale.groupBy({
      by: ['payment_method'],
      where,
      _count: { id: true },
      _sum: { total: true },
    });

    const totalRevenue = salesStats._sum.total ?? 0n;
    return {
      register: fromPrismaMoney(register),
      totalSales: salesStats._count.id,
      totalRevenue: fromMinorUnits(totalRevenue),
      averageSale: salesStats._count.id > 0
        ? Money.fromSignedCents(totalRevenue).multiply(1 / salesStats._count.id).toNumber()
        : 0,
      salesByPayment: fromPrismaMoney(salesByPayment),
    };
  }
}
