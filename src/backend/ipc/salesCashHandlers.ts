import { ipcMain } from "electron";
import { wrapIpc, sanitizedCatch } from "../utils/ipcWrapper.js";
import { getCurrentUser } from "../auth/session.js";
import { requireRole, UnauthorizedError, ForbiddenError } from "../auth/authorize.js";
import { logger } from "../../shared/logger.js";
import { saleSchema } from "../../shared/schemas.js";
import { $, getSessionUserId, requireAdmin, requireSession } from "./shared.js";

export function registerSalesCashHandlers() {
  /**
   * CASH REGISTERS
   */
  ipcMain.handle("cash:getOpen", requireSession(async () => {
    try {
      return await $.cashRegisterService.getOpenRegister();
    } catch (error: any) {
      return null;
    }
  }));

  ipcMain.handle("cash:getAll", requireAdmin(async (_, startDate?: Date, endDate?: Date) => {
    try {
      const user = getCurrentUser();
      if (!user) throw new UnauthorizedError();
      if (user.role !== 'ADMIN') throw new ForbiddenError(['ADMIN']);
      return await $.cashRegisterService.getAllRegisters(startDate, endDate);
    } catch (error: any) {
      logger.error('[Cash] getAll error:', error);
      return sanitizedCatch(error, 'Error al obtener cajas');
    }
  }));

  ipcMain.handle("cash:getDetails", requireAdmin(async (_, id) => {
    try {
      const user = getCurrentUser();
      if (!user) throw new UnauthorizedError();
      if (user.role !== 'ADMIN') throw new ForbiddenError(['ADMIN']);
      return await $.cashRegisterService.getRegisterDetails(id);
    } catch (error: any) {
      logger.error('[Cash] getDetails error:', error);
      return sanitizedCatch(error, 'Error al obtener detalles de caja');
    }
  }));

  ipcMain.handle("cash:getDailySummary", requireAdmin(async (_, registerId) => {
    try {
      const user = getCurrentUser();
      if (!user) throw new UnauthorizedError();
      if (user.role !== 'ADMIN') throw new ForbiddenError(['ADMIN']);
      return await $.cashRegisterService.getDailySummary(registerId);
    } catch (error: any) {
      logger.error('[Cash] getDailySummary error:', error);
      return sanitizedCatch(error, 'Error al obtener resumen del día');
    }
  }));

  ipcMain.handle("cash:open", wrapIpc(requireRole('ADMIN')((amount: number) =>
    $.cashRegisterService.openRegister(amount, getSessionUserId())
  )));

  ipcMain.handle("cash:close", wrapIpc(requireRole('ADMIN')((id: number, amount: number) =>
    $.cashRegisterService.closeRegister(id, amount, getSessionUserId())
  )));

  /**
   * SALES
   */
  ipcMain.handle("sales:getAll", requireSession(async (_, startDate?: Date, endDate?: Date, clientId?: number, cashRegisterId?: number) => {
    try {
      return await $.saleService.getAllSales(startDate, endDate, clientId, cashRegisterId);
    } catch (error: any) {
      logger.error('[Sales] getAll error:', error);
      return sanitizedCatch(error, 'Error al obtener ventas');
    }
  }));

  ipcMain.handle("sales:getToday", requireSession(async () => {
    try {
      return await $.saleService.getTodaySales();
    } catch (error: any) {
      logger.error('[Sales] getToday error:', error);
      return sanitizedCatch(error, 'Error al obtener ventas del día');
    }
  }));

  ipcMain.handle("sales:getLast", requireSession(async () => {
    try {
      return await $.saleService.getLastSale();
    } catch (error: any) {
      logger.error('[Sales] getLast error:', error);
      return null;
    }
  }));

  ipcMain.handle("sales:getStats", requireSession(async (_, startDate?: Date, endDate?: Date) => {
    try {
      return await $.saleService.getSalesStats(startDate, endDate);
    } catch (error: any) {
      logger.error('[Sales] getStats error:', error);
      return sanitizedCatch(error, 'Error al obtener estadísticas');
    }
  }));

  ipcMain.handle("sales:getDetails", requireSession(async (_, saleId) => {
    try {
      return await $.saleService.getSaleDetails(saleId);
    } catch (error: any) {
      logger.error('[Sales] getDetails error:', error);
      return sanitizedCatch(error, 'Error al obtener detalles de venta');
    }
  }));

  ipcMain.handle("sales:register", wrapIpc(
    requireSession(async (saleData, itemsData) => $.saleService.registerSale(saleData, itemsData, getSessionUserId())),
    saleSchema.omit({ items: true }),
  ));

  ipcMain.handle("sales:cancel", requireAdmin(async (_, saleId) => {
    try {
      return await $.saleService.cancelSale(saleId, getSessionUserId());
    } catch (error: any) {
      logger.error('[Sales] cancel error:', error);
      return sanitizedCatch(error, 'Error al cancelar venta');
    }
  }));
}