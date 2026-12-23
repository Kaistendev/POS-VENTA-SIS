import { ipcMain } from "electron";
import { sanitizedCatch } from "../utils/ipcWrapper.js";
import { getCurrentUser } from "../auth/session.js";
import { UnauthorizedError, ForbiddenError } from "../auth/authorize.js";
import { logger } from "../../shared/logger.js";
import { $, requireSession } from "./shared.js";

export function registerAccountingHandlers() {
  ipcMain.handle("accounting:getSummary", requireSession(async () => {
    try {
      const user = getCurrentUser();
      if (!user) throw new UnauthorizedError();
      if (user.role !== 'ADMIN') throw new ForbiddenError(['ADMIN']);
      return await $.accountingService.getSummary();
    } catch (error: any) {
      logger.error('[Accounting] getSummary error:', error);
      return sanitizedCatch(error, 'Error al obtener resumen contable');
    }
  }));
}
