import type { PrismaClient } from '@prisma/client';
import { IDashboardRepository } from '../../domain/ports/IDashboardRepository.js';
import { buildDateFilter } from '../../shared/helpers.js';
import {
  DashboardStats,
  WeeklySalesEntry,
  LowStockProduct,
  SalesByPaymentEntry,
  TopProductEntry,
  TopClientEntry,
  SalesByHourEntry,
  CashRegisterSummary,
  InventoryMetrics,
} from '../../domain/models.js';
import { fromPrismaMoney } from './moneyMappers.js';
import { fromMinorUnits } from '../../shared/moneyCodec.js';
import { Money } from '../../domain/value-objects/Money.js';

export class PrismaDashboardRepository implements IDashboardRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getStats(startDate?: Date, endDate?: Date): Promise<DashboardStats> {
    const where: Record<string, unknown> = {};
    Object.assign(where, buildDateFilter('created_at', startDate, endDate));

    const filterWhere = Object.keys(where).length === 0
      ? { created_at: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } }
      : where;

    const revenueResult = await this.prisma.sale.aggregate({
      where: filterWhere as any,
      _sum: { total: true },
    });

    const salesCount = await this.prisma.sale.count({ where: filterWhere as any });

    const salesWithItems = await this.prisma.sale.findMany({
      where: filterWhere as any,
      select: {
        id: true,
        total: true,
        items: {
          select: { quantity: true, unit_price: true, purchase_price: true },
        },
      },
    });

    const totalProfitCents = salesWithItems.reduce((acc, sale) => {
      const saleProfit = sale.items.reduce((itemAcc, item) => {
        return itemAcc + BigInt(item.quantity) * (item.unit_price - item.purchase_price);
      }, 0n);
      return acc + saleProfit;
    }, 0n);
    const totalProfit = fromMinorUnits(totalProfitCents);
    const totalRevenue = fromMinorUnits(revenueResult._sum.total ?? 0n);

    const activeProducts = await this.prisma.product.count({
      where: { stock: { gt: 0 } },
    });

    const totalClients = await this.prisma.client.count();

    const lowStockCount = await this.prisma.product.count({
      where: { stock: { lt: this.prisma.product.fields.min_stock } },
    });

    return {
      todayRevenue: totalRevenue,
      todayProfit: totalProfit,
      todaySalesCount: salesCount,
      totalRevenue,
      totalProfit,
      totalSales: salesCount,
      activeProducts,
      totalClients,
      lowStockProducts: lowStockCount,
      averageSale: salesCount > 0
        ? Money.fromSignedCents(revenueResult._sum.total ?? 0n).multiply(1 / salesCount).toNumber()
        : 0,
    };
  }

  async getWeeklySales(days: number = 7): Promise<WeeklySalesEntry[]> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const sales = await this.prisma.sale.findMany({
      where: { created_at: { gte: startDate } },
      select: { total: true, created_at: true },
      orderBy: { created_at: 'asc' },
    });

    const groupedByDate = sales.reduce<Record<string, { date: string; totalCents: bigint; count: number }>>((acc, sale) => {
      const date = sale.created_at.toISOString().split('T')[0];
      if (!acc[date]) acc[date] = { date, totalCents: 0n, count: 0 };
      acc[date].totalCents += sale.total;
      acc[date].count += 1;
      return acc;
    }, {});

    return Object.values(groupedByDate).map(({ date, totalCents, count }) => ({
      date,
      total: fromMinorUnits(totalCents),
      count,
    }));
  }

  async getLowStockProducts(limit: number = 10): Promise<LowStockProduct[]> {
    const result = await this.prisma.$queryRaw<Array<Record<string, unknown>>>`
      SELECT p.id, p.sku, p.name, p.stock, p.min_stock, c.name as category_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.stock <= COALESCE(p.min_stock, 5) OR p.stock = 0
      ORDER BY p.stock ASC
      LIMIT ${limit}
    `;

    return (result || []).map((r: any) => ({
      id: r.id,
      sku: r.sku,
      name: r.name,
      stock: r.stock,
      min_stock: r.min_stock,
      category: r.category_name ? { name: r.category_name } : null,
    }));
  }

  async getSalesByPaymentMethod(startDate?: Date, endDate?: Date): Promise<SalesByPaymentEntry[]> {
    const where: Record<string, unknown> = {};
    Object.assign(where, buildDateFilter('created_at', startDate, endDate));

    const sales = await this.prisma.sale.groupBy({
      by: ['payment_method'],
      where: where as any,
      _count: { id: true },
      _sum: { total: true },
      _avg: { total: true },
    });
    return sales.map((sale) => ({
      ...sale,
      payment_method: sale.payment_method ?? 'UNKNOWN',
      _sum: { total: sale._sum.total === null ? null : fromMinorUnits(sale._sum.total) },
      _avg: { total: sale._avg.total === null ? null : Number(sale._avg.total) / 100 },
    }));
  }

  async getTopProducts(limit: number = 10, startDate?: Date, endDate?: Date): Promise<TopProductEntry[]> {
    const where: Record<string, unknown> = {};
    Object.assign(where, buildDateFilter('created_at', startDate, endDate));

    const topProducts = await this.prisma.saleItem.groupBy({
      by: ['product_id'],
      where: where as any,
      _sum: { quantity: true },
      _avg: { unit_price: true },
      _count: { id: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: limit,
    });

    const productIds = topProducts.map((item) => item.product_id);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      include: { category: true },
    });

    return topProducts.map((item) => {
      const product = products.find((p) => p.id === item.product_id);
      return {
        product_id: item.product_id,
        product_name: product?.name || 'Unknown',
        product_sku: product?.sku || 'Unknown',
        category: product?.category?.name || 'Sin categoría',
        total_quantity: item._sum.quantity || 0,
        avg_price: item._avg.unit_price === null ? 0 : Number(item._avg.unit_price) / 100,
        times_sold: item._count.id,
      };
    });
  }

  async getTopClients(limit: number = 10, startDate?: Date, endDate?: Date): Promise<TopClientEntry[]> {
    const where: Record<string, unknown> = {};
    Object.assign(where, buildDateFilter('created_at', startDate, endDate));

    const topClients = await this.prisma.sale.groupBy({
      by: ['client_id'],
      where: where as any,
      _count: { id: true },
      _sum: { total: true },
      _avg: { total: true },
      orderBy: { _sum: { total: 'desc' } },
      take: limit,
    });

    const clientIds = topClients
      .map((item) => item.client_id)
      .filter((id): id is number => id !== null);

    const clients = await this.prisma.client.findMany({
      where: { id: { in: clientIds } },
    });

    return topClients.map((item) => {
      const client = clients.find((c) => c.id === item.client_id);
      return {
        client_id: item.client_id,
        client_name: client?.name || 'Cliente Desconocido',
        client_dni: client?.dni || 'N/A',
        total_purchases: item._count.id,
        total_spent: item._sum.total === null ? 0 : fromMinorUnits(item._sum.total),
        avg_purchase: item._avg.total === null ? 0 : Number(item._avg.total) / 100,
      };
    });
  }

  async getSalesByHour(startDate?: Date, endDate?: Date): Promise<SalesByHourEntry[]> {
    const where: Record<string, unknown> = {};
    Object.assign(where, buildDateFilter('created_at', startDate, endDate));

    const sales = await this.prisma.sale.findMany({
      where: where as any,
      select: { total: true, created_at: true },
    });

    const hours = Array.from({ length: 24 }, (_, i) => ({
      hour: i, totalCents: 0n, count: 0,
    }));

    sales.forEach((sale) => {
      const hour = sale.created_at.getHours();
      hours[hour].totalCents += sale.total;
      hours[hour].count += 1;
    });

    return hours.map(({ hour, totalCents, count }) => ({ hour, total: fromMinorUnits(totalCents), count }));
  }

  async getCashRegisterSummary(startDate?: Date, endDate?: Date): Promise<CashRegisterSummary> {
    const where: Record<string, unknown> = {};
    Object.assign(where, buildDateFilter('opened_at', startDate, endDate));

    const registerRecords = await this.prisma.cashRegister.findMany({
      where: where as any,
      select: { id: true, opened_at: true, opening_amount: true, total_sales: true },
      orderBy: { opened_at: 'desc' },
    });

    const summary = {
      totalRegisters: registerRecords.length,
      totalOpening: fromMinorUnits(registerRecords.reduce((sum, register) => sum + register.opening_amount, 0n)),
      totalSales: fromMinorUnits(registerRecords.reduce((sum, register) => sum + register.total_sales, 0n)),
    };

    return {
      registers: fromPrismaMoney(registerRecords) as unknown as CashRegisterSummary['registers'],
      summary,
    };
  }

  async getInventoryMetrics(): Promise<InventoryMetrics> {
    const totalProducts = await this.prisma.product.count();

    const productsWithStock = await this.prisma.product.count({
      where: { stock: { gt: 0 } },
    });

    const productsWithoutStock = await this.prisma.product.count({
      where: { stock: { equals: 0 } },
    });

    const lowStockProducts = await this.prisma.product.count({
      where: { stock: { lt: this.prisma.product.fields.min_stock } },
    });

    const inventoryValue = await this.prisma.product.aggregate({
      _sum: { price_purchase: true },
      where: { stock: { gt: 0 } },
    });

    const inventorySaleValue = await this.prisma.product.aggregate({
      _sum: { price_sale: true },
      where: { stock: { gt: 0 } },
    });

    const recentMovements = await this.prisma.inventoryMovement.findMany({
      take: 10,
      orderBy: { created_at: 'desc' },
      include: { product: { select: { name: true, sku: true } } },
    });

    return {
      totalProducts,
      productsWithStock,
      productsWithoutStock,
      lowStockProducts,
      totalPurchaseValue: fromMinorUnits(inventoryValue._sum.price_purchase ?? 0n),
      totalSaleValue: fromMinorUnits(inventorySaleValue._sum.price_sale ?? 0n),
      potentialProfit: fromMinorUnits(
        (inventorySaleValue._sum.price_sale ?? 0n) - (inventoryValue._sum.price_purchase ?? 0n),
      ),
      recentMovements: recentMovements as any,
    };
  }
}
