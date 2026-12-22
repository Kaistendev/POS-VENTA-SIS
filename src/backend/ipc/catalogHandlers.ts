import { ipcMain } from "electron";
import { wrapIpc, sanitizedCatch } from "../utils/ipcWrapper.js";
import { getCurrentUser } from "../auth/session.js";
import { requireRole, UnauthorizedError, ForbiddenError } from "../auth/authorize.js";
import { logger } from "../../shared/logger.js";
import { clientSchema, productSchema, discountSchema, categorySchema } from "../../shared/schemas.js";
import { $, getSessionUserId, requireAdmin, requireSession } from "./shared.js";

export function registerCatalogHandlers() {
  /**
   * CLIENTS
   */
  ipcMain.handle("clients:getAll", requireSession(async (_, search?: string) => {
    try {
      return await $.clientService.getAllClients(search);
    } catch (error: any) {
      logger.error('[Clients] getAll error:', error);
      return sanitizedCatch(error, 'Error al obtener clientes');
    }
  }));

  ipcMain.handle("clients:getById", requireSession(async (_, id) => {
    try {
      return await $.clientService.getClientById(id);
    } catch (error: any) {
      logger.error('[Clients] getById error:', error);
      return sanitizedCatch(error, 'Error al obtener cliente');
    }
  }));

  ipcMain.handle("clients:create", wrapIpc(
    requireSession((clientData) => $.clientService.createClient(clientData, getSessionUserId())),
    clientSchema,
  ));

  ipcMain.handle("clients:update", wrapIpc(requireSession((id, clientData) =>
    $.clientService.updateClient(id, clientData, getSessionUserId())
  )));

  ipcMain.handle("clients:delete", requireAdmin(async (_, id) => {
    try {
      return await $.clientService.deleteClient(id, getSessionUserId());
    } catch (error: any) {
      logger.error('[Clients] delete error:', error);
      return sanitizedCatch(error, 'Error al eliminar cliente');
    }
  }));

  /**
   * PRODUCTS
   */
  ipcMain.handle("products:getAll", requireSession(async (_, search?: string, categoryId?: number) => {
    try {
      return await $.productService.getAllProducts(search, categoryId);
    } catch (error: any) {
      logger.error('[Products] getAll error:', error);
      return sanitizedCatch(error, 'Error al obtener productos');
    }
  }));

  ipcMain.handle("products:getById", requireSession(async (_, id) => {
    try {
      return await $.productService.getProductById(id);
    } catch (error: any) {
      logger.error('[Products] getById error:', error);
      return sanitizedCatch(error, 'Error al obtener producto');
    }
  }));

  ipcMain.handle("products:getLowStock", requireSession(async () => {
    try {
      return await $.dashboardService.getLowStockProducts(50);
    } catch (error: any) {
      logger.error('Get low stock products error:', error);
      return [];
    }
  }));

  ipcMain.handle("products:create", wrapIpc(
    requireAdmin((productData) => $.productService.createProduct(productData, getSessionUserId())),
    productSchema,
  ));

  ipcMain.handle("products:update", wrapIpc(requireAdmin((id, productData) =>
    $.productService.updateProduct(id, productData, getSessionUserId())
  )));

  ipcMain.handle("products:delete", requireAdmin(async (_, id) => {
    try {
      return await $.productService.deleteProduct(id, getSessionUserId());
    } catch (error: any) {
      logger.error('[Products] delete error:', error);
      return sanitizedCatch(error, 'Error al eliminar producto');
    }
  }));

  ipcMain.handle("products:addStock", requireAdmin(async (_, productId, quantity, reasonOrUserId, legacyReason) => {
    try {
      const reason = legacyReason ?? (typeof reasonOrUserId === 'string' ? reasonOrUserId : undefined);
      return await $.productService.addStock(productId, quantity, getSessionUserId(), reason);
    } catch (error: any) {
      logger.error('[Products] addStock error:', error);
      return sanitizedCatch(error, 'Error al añadir stock');
    }
  }));

  ipcMain.handle("products:removeStock", requireAdmin(async (_, productId, quantity, reasonOrUserId, legacyReason) => {
    try {
      const reason = legacyReason ?? (typeof reasonOrUserId === 'string' ? reasonOrUserId : undefined);
      return await $.productService.removeStock(productId, quantity, getSessionUserId(), reason);
    } catch (error: any) {
      logger.error('[Products] removeStock error:', error);
      return sanitizedCatch(error, 'Error al reducir stock');
    }
  }));

  ipcMain.handle("products:getMovements", requireSession(async (_, productId, limit) => {
    try {
      return await $.productService.getInventoryMovements(productId, limit);
    } catch (error: any) {
      logger.error('[Products] getMovements error:', error);
      return sanitizedCatch(error, 'Error al obtener movimientos');
    }
  }));

  /**
   * DISCOUNTS
   */
  ipcMain.handle("discounts:getAll", requireSession(async (_, activeOnly?: boolean) => {
    try {
      const user = getCurrentUser();
      if (!user) throw new UnauthorizedError();
      return await $.discountService.getAllDiscounts(activeOnly);
    } catch (error: any) {
      logger.error('[Discounts] getAll error:', error);
      return sanitizedCatch(error, 'Error al obtener descuentos');
    }
  }));

  ipcMain.handle("discounts:getById", requireSession(async (_, id: number) => {
    try {
      const user = getCurrentUser();
      if (!user) throw new UnauthorizedError();
      return await $.discountService.getDiscountById(id);
    } catch (error: any) {
      logger.error('[Discounts] getById error:', error);
      return sanitizedCatch(error, 'Error al obtener descuento');
    }
  }));

  ipcMain.handle("discounts:create", wrapIpc(requireRole('ADMIN')(async (data) => {
    const parsed = discountSchema.parse(data);
    return await $.discountService.createDiscount(parsed);
  })));

  ipcMain.handle("discounts:update", wrapIpc(requireRole('ADMIN')(async (id: number, data) => {
    const parsed = discountSchema.partial().parse(data);
    return await $.discountService.updateDiscount(id, parsed);
  })));

  ipcMain.handle("discounts:delete", wrapIpc(requireRole('ADMIN')(async (id: number) => {
    return await $.discountService.deleteDiscount(id);
  })));

  ipcMain.handle("discounts:getApplicable", requireSession(async (_, productId: number, totalAmount?: number) => {
    try {
      const user = getCurrentUser();
      if (!user) throw new UnauthorizedError();
      return await $.discountService.getApplicableDiscounts(productId, totalAmount);
    } catch (error: any) {
      logger.error('[Discounts] getApplicable error:', error);
      return [];
    }
  }));

  /**
   * CATEGORIES
   */
  ipcMain.handle("categories:getAll", requireSession(async (_, search?: string) => {
    return await $.categoryService.getAllCategories(search);
  }));

  ipcMain.handle("categories:getById", requireSession(async (_, id) => {
    try {
      return await $.categoryService.getCategoryById(id);
    } catch (error: any) {
      logger.error('[Categories] getById error:', error);
      return sanitizedCatch(error, 'Error al obtener categoría');
    }
  }));

  ipcMain.handle("categories:create", wrapIpc(requireRole('ADMIN')(async (categoryData) => {
    return await $.categoryService.createCategory(categoryData, getSessionUserId());
  }), categorySchema));

  ipcMain.handle("categories:update", wrapIpc(requireRole('ADMIN')(async (id, categoryData) => {
    const parsed = categorySchema.parse(categoryData);
    return await $.categoryService.updateCategory(id, parsed, getSessionUserId());
  })));

  ipcMain.handle("categories:delete", wrapIpc(requireRole('ADMIN')(async (id) => {
    return await $.categoryService.deleteCategory(id, getSessionUserId());
  })));

  /**
   * INVENTORY MOVEMENTS
   */
  ipcMain.handle("movements:getAll", requireAdmin(async () => {
    try {
      const user = getCurrentUser();
      if (!user) throw new UnauthorizedError();
      if (user.role !== 'ADMIN') throw new ForbiddenError(['ADMIN']);
      return await $.prisma.inventoryMovement.findMany({
        include: {
          product: { select: { id: true, name: true, sku: true } },
        },
        orderBy: { created_at: 'desc' },
        take: 500,
      });
    } catch (error: any) {
      return [];
    }
  }));
}