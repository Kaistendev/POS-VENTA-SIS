import { ipcMain } from "electron";
import { sanitizedCatch } from "../utils/ipcWrapper.js";
import { getCurrentUser } from "../auth/session.js";
import { UnauthorizedError, ForbiddenError } from "../auth/authorize.js";
import { logger } from "../../shared/logger.js";
import { settingsSchema } from "../../shared/schemas.js";
import { $, requireAdmin, requireSession } from "./shared.js";

export function registerSettingsHandlers() {
  ipcMain.handle("settings:getAll", requireSession(async () => {
    try {
      return await $.settingsService.getSettings();
    } catch (error: any) {
      logger.error('[Settings] getAll error:', error);
      return sanitizedCatch(error, 'Error al obtener configuración');
    }
  }));

  ipcMain.handle("settings:update", requireAdmin(async (_, settings: Record<string, string>) => {
    try {
      const user = getCurrentUser();
      if (!user) throw new UnauthorizedError();
      if (user.role !== 'ADMIN') throw new ForbiddenError(['ADMIN']);
      const parsed = settingsSchema.safeParse(settings);
      if (!parsed.success) {
        return { success: false, message: 'Error de validación: ' + parsed.error.issues.map(e => e.message).join(', ') };
      }
      await $.settingsService.updateSettings(parsed.data);
      logger.info('Settings saved successfully');
      return { success: true };
    } catch (error: any) {
      logger.error({ err: error, settings: Object.keys(settings) }, '[Settings] update error');
      return sanitizedCatch(error, 'Error al guardar configuración');
    }
  }));

  ipcMain.handle("settings:getTax", requireSession(async () => {
    try {
      return await $.settingsService.getTaxSettings();
    } catch (error: any) {
      logger.error('[Settings] getTax error:', error);
      return sanitizedCatch(error, 'Error al obtener configuración de impuestos');
    }
  }));

  ipcMain.handle("settings:updateTax", requireAdmin(async (_, taxRate: number, taxType: string, taxIncluded: boolean) => {
    try {
      const user = getCurrentUser();
      if (!user) throw new UnauthorizedError();
      if (user.role !== 'ADMIN') throw new ForbiddenError(['ADMIN']);
      return await $.settingsService.updateTaxSettings(taxRate, taxType, taxIncluded);
    } catch (error: any) {
      logger.error({ err: error }, '[Settings] updateTax error');
      return sanitizedCatch(error, 'Error al guardar configuración de impuestos');
    }
  }));
}