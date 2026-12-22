import { ipcMain, dialog } from "electron";
import { sanitizedCatch } from "../utils/ipcWrapper.js";
import { logger } from "../../shared/logger.js";
import { $, requireAdmin, requireSession } from "./shared.js";

export function registerSystemHandlers() {
  ipcMain.handle("dialog:showConfirm", async (_, options: { message: string, title?: string }) => {
    const result = await dialog.showMessageBox({
      type: 'question',
      buttons: ['Sí', 'No'],
      defaultId: 0,
      cancelId: 1,
      title: options.title || 'Confirmación',
      message: options.message,
    });
    return result.response === 0;
  });

  ipcMain.handle("health:check", async () => {
    try {
      await $.prisma.$queryRaw`SELECT 1`;
      return {
        success: true,
        database: 'connected',
        timestamp: new Date().toISOString()
      };
    } catch (error: any) {
      logger.error('[Health] Database check failed:', error);
      return {
        success: false,
        database: 'disconnected',
        timestamp: new Date().toISOString()
      };
    }
  });

  ipcMain.handle("dashboard:getStats", requireAdmin(async (_, startDate?: Date, endDate?: Date) => {
    try {
      return await $.dashboardService.getStats(startDate, endDate);
    } catch (error: any) {
      logger.error('[Dashboard] getStats error:', error);
      return sanitizedCatch(error, 'Error al obtener estadísticas del dashboard');
    }
  }));

  ipcMain.handle("dashboard:getWeeklySales", requireAdmin(async (_, days?: number) => {
    try {
      return await $.dashboardService.getWeeklySales(days);
    } catch (error: any) {
      logger.error('[Dashboard] getWeeklySales error:', error);
      return [];
    }
  }));

  ipcMain.handle("dashboard:getLowStock", requireSession(async (_, limit?: number) => {
    try {
      return await $.dashboardService.getLowStockProducts(limit || 50);
    } catch (error: any) {
      logger.error('[Dashboard] getLowStock error:', error);
      return [];
    }
  }));

  ipcMain.handle("dashboard:getSalesByPayment", requireAdmin(async (_, startDate?: Date, endDate?: Date) => {
    try {
      return await $.dashboardService.getSalesByPaymentMethod(startDate, endDate);
    } catch (error: any) {
      logger.error('[Dashboard] getSalesByPayment error:', error);
      return [];
    }
  }));

  ipcMain.handle("dashboard:getTopProducts", requireAdmin(async (_, limit?: number, startDate?: Date, endDate?: Date) => {
    try {
      return await $.dashboardService.getTopProducts(limit, startDate, endDate);
    } catch (error: any) {
      logger.error('[Dashboard] getTopProducts error:', error);
      return [];
    }
  }));

  ipcMain.handle("dashboard:getTopClients", requireAdmin(async (_, limit?: number, startDate?: Date, endDate?: Date) => {
    try {
      return await $.dashboardService.getTopClients(limit, startDate, endDate);
    } catch (error: any) {
      logger.error('[Dashboard] getTopClients error:', error);
      return [];
    }
  }));

  ipcMain.handle("dashboard:getSalesByHour", requireAdmin(async (_, startDate?: Date, endDate?: Date) => {
    try {
      return await $.dashboardService.getSalesByHour(startDate, endDate);
    } catch (error: any) {
      logger.error('[Dashboard] getSalesByHour error:', error);
      return [];
    }
  }));

  ipcMain.handle("dashboard:getCashSummary", requireAdmin(async (_, startDate?: Date, endDate?: Date) => {
    try {
      return await $.dashboardService.getCashRegisterSummary(startDate, endDate);
    } catch (error: any) {
      logger.error('[Dashboard] getCashSummary error:', error);
      return sanitizedCatch(error, 'Error al obtener resumen de caja');
    }
  }));

  ipcMain.handle("dashboard:getInventoryMetrics", requireAdmin(async () => {
    try {
      return await $.dashboardService.getInventoryMetrics();
    } catch (error: any) {
      logger.error('[Dashboard] getInventoryMetrics error:', error);
      return sanitizedCatch(error, 'Error al obtener métricas de inventario');
    }
  }));

  ipcMain.handle("dashboard:invalidateCache", requireAdmin(async () => {
    try {
      $.dashboardService.invalidateCache();
      return { success: true };
    } catch (error: any) {
      logger.error('[Dashboard] invalidateCache error:', error);
      return sanitizedCatch(error, 'Error al limpiar caché');
    }
  }));
}