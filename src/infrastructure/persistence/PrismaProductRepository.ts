import type { PrismaClient } from '@prisma/client';
import { IProductRepository } from '../../domain/ports/IProductRepository.js';
import { Product, ProductWithRelations } from '../../domain/models.js';
import { CreateProductDTO, UpdateProductDTO, StockMovementDTO } from '../../domain/dtos.js';
import { BusinessRuleError } from '../../shared/errors.js';
import { fromPrismaMoney, toPrismaMoney } from './moneyMappers.js';
import { toMinorUnits, fromMinorUnits } from '../../shared/moneyCodec.js';

export class PrismaProductRepository implements IProductRepository {
  constructor(private prisma: PrismaClient) {}

  async findAll(search?: string, categoryId?: number): Promise<Product[]> {
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { sku: { contains: search } },
        { description: { contains: search } },
      ];
    }

    if (categoryId) where.category_id = categoryId;

    const products = await this.prisma.product.findMany({
      where,
      select: {
        id: true, sku: true, name: true, description: true,
        price_sale: true, price_purchase: true, stock: true, min_stock: true,
        created_at: true, updated_at: true, category_id: true, supplier_id: true,
        category: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true } },
      },
      orderBy: { created_at: 'desc' },
    });
    return fromPrismaMoney(products) as unknown as Product[];
  }

  async findById(id: number): Promise<ProductWithRelations | null> {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { category: true, supplier: true },
    });
    return fromPrismaMoney(product) as unknown as ProductWithRelations | null;
  }

  async findByIds(ids: number[]): Promise<Product[]> {
    const products = await this.prisma.product.findMany({
      where: { id: { in: ids } },
    });
    return fromPrismaMoney(products) as unknown as Product[];
  }

  async findBySku(sku: string): Promise<Product | null> {
    const product = await this.prisma.product.findUnique({ where: { sku } });
    return fromPrismaMoney(product) as unknown as Product | null;
  }

  async findLowStock(): Promise<ProductWithRelations[]> {
    const products = await this.prisma.product.findMany({
      where: { stock: { lte: this.prisma.product.fields.min_stock } },
      include: { category: true },
      orderBy: { stock: 'asc' },
    });
    return fromPrismaMoney(products) as unknown as ProductWithRelations[];
  }

  async create(data: CreateProductDTO): Promise<Product> {
    const initialStock = data.stock || 0;
    const product = await this.prisma.product.create({
      data: {
        sku: data.sku, name: data.name,
        price_sale: toMinorUnits(data.price_sale), price_purchase: toMinorUnits(data.price_purchase),
        description: data.description, category_id: data.category_id,
        supplier_id: data.supplier_id, min_stock: data.min_stock,
        stock: initialStock,
      },
    });
    return fromPrismaMoney(product) as unknown as Product;
  }

  async update(id: number, data: UpdateProductDTO): Promise<ProductWithRelations> {
    const product = await this.prisma.product.update({
      where: { id }, data: toPrismaMoney(data),
      include: { category: true, supplier: true },
    });
    return fromPrismaMoney(product) as unknown as ProductWithRelations;
  }

  async delete(id: number): Promise<void> {
    await this.prisma.product.delete({ where: { id } });
  }

  async getSalesCount(id: number): Promise<number> {
    return this.prisma.saleItem.count({ where: { product_id: id } });
  }

  async updateStock(id: number, delta: number): Promise<void> {
    if (delta < 0) {
      const result = await this.prisma.product.updateMany({
        where: { id, stock: { gte: Math.abs(delta) } },
        data: { stock: { increment: delta } },
      });
      if (result.count === 0) {
        throw new BusinessRuleError('Stock insuficiente');
      }
    } else {
      await this.prisma.product.update({
        where: { id },
        data: { stock: { increment: delta } },
      });
    }
  }

  async createMovement(data: StockMovementDTO): Promise<void> {
    await this.prisma.inventoryMovement.create({ data });
  }

  async getMovements(productId: number, limit = 50): Promise<any[]> {
    return this.prisma.inventoryMovement.findMany({
      where: { product_id: productId },
      orderBy: { created_at: 'desc' },
      take: limit,
    });
  }

  async getInventoryValuation(): Promise<{ units_in_stock: number; cost_value: number; potential_revenue: number }> {
    const products = await this.prisma.product.findMany({
      select: { stock: true, price_purchase: true, price_sale: true },
    });

    const round = (n: number) => Math.round(n * 100) / 100;
    let units = 0;
    let costValue = 0;
    let revenue = 0;
    for (const p of products) {
      if (p.stock <= 0) continue;
      units += p.stock;
      const purchasePrice = fromMinorUnits(p.price_purchase);
      const salePrice = fromMinorUnits(p.price_sale);
      costValue += p.stock * purchasePrice;
      revenue += p.stock * salePrice;
    }

    return { units_in_stock: units, cost_value: round(costValue), potential_revenue: round(revenue) };
  }
}
