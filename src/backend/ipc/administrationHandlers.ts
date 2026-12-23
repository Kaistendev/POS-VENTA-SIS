import { ipcMain } from "electron";
import { wrapIpc, sanitizedCatch } from "../utils/ipcWrapper.js";
import { requireRole } from "../auth/authorize.js";
import { logger } from "../../shared/logger.js";
import { supplierSchema, purchaseSchema, userCreateSchema } from "../../shared/schemas.js";
import { $, getSessionUserId, requireAdmin, requireSession } from "./shared.js";

export function registerAdministrationHandlers() {
  ipcMain.handle("users:getAll", requireAdmin(async () => {
    try {
      return await requireRole('ADMIN')(async () => {
        return await $.userService.getAllUsers();
      })();
    } catch (error: any) {
      logger.error('[Users] getAll error:', error);
      return sanitizedCatch(error, 'Error al obtener usuarios');
    }
  }));

  ipcMain.handle("users:getById", requireAdmin(async (_, id) => {
    try {
      return await requireRole('ADMIN')(async () => {
        return await $.userService.getUserById(id);
      })();
    } catch (error: any) {
      logger.error('[Users] getById error:', error);
      return sanitizedCatch(error, 'Error al obtener usuario');
    }
  }));

  ipcMain.handle("users:create", wrapIpc(requireRole('ADMIN')((userData) =>
    $.userService.createUser(userData, getSessionUserId())
  ), userCreateSchema));

  ipcMain.handle("users:update", wrapIpc(requireRole('ADMIN')(async (id, userData) => {
    const parsed = userCreateSchema.partial().parse(userData);
    return await $.userService.updateUser(id, parsed, getSessionUserId());
  })));

  ipcMain.handle("users:delete", wrapIpc(requireRole('ADMIN')((id) =>
    $.userService.deleteUser(id, getSessionUserId())
  )));

  ipcMain.handle("users:changePassword", wrapIpc(requireRole('ADMIN')((userId, newPassword) =>
    $.userService.changePassword(userId, newPassword, getSessionUserId())
  )));

  ipcMain.handle("suppliers:getAll", requireSession(async (_, search?: string) => {
    try {
      return await $.supplierService.getAllSuppliers(search);
    } catch (error: any) {
      return [];
    }
  }));

  ipcMain.handle("suppliers:getById", requireSession(async (_, id) => {
    try {
      return await $.supplierService.getSupplierById(id);
    } catch (error: any) {
      return null;
    }
  }));

  ipcMain.handle("suppliers:create", wrapIpc(requireRole('ADMIN')((data) =>
    $.supplierService.createSupplier(data, getSessionUserId())
  ), supplierSchema));

  ipcMain.handle("suppliers:update", wrapIpc(requireRole('ADMIN')(async (id, data) => {
    const parsed = supplierSchema.partial().parse(data);
    return await $.supplierService.updateSupplier(id, parsed, getSessionUserId());
  })));

  ipcMain.handle("suppliers:delete", wrapIpc(requireRole('ADMIN')((id) =>
    $.supplierService.deleteSupplier(id, getSessionUserId())
  )));

  // Cuentas por pagar
  ipcMain.handle("suppliers:getAccountsPayable", requireSession(async () => {
    try {
      return await $.supplierService.getAccountsPayable();
    } catch (error: any) {
      logger.error('[Suppliers] getAccountsPayable error:', error);
      return { payables: [], cashPosition: { total_inflow: 0, paid_to_suppliers: 0, available: 0 } };
    }
  }));

  ipcMain.handle("suppliers:getDebt", requireSession(async (_, supplierId: number) => {
    try {
      return await $.supplierService.getSupplierDebt(supplierId);
    } catch (error: any) {
      logger.error('[Suppliers] getDebt error:', error);
      return null;
    }
  }));

  ipcMain.handle("suppliers:getPayments", requireSession(async (_, supplierId: number) => {
    try {
      return await $.supplierService.getSupplierPayments(supplierId);
    } catch (error: any) {
      logger.error('[Suppliers] getPayments error:', error);
      return [];
    }
  }));

  ipcMain.handle("suppliers:pay", wrapIpc(requireRole('ADMIN')((supplierId: number, amount: number, note?: string) =>
    $.supplierService.paySupplier(supplierId, amount, getSessionUserId(), note)
  )));

  ipcMain.handle("purchases:getAll", requireAdmin(async (_, supplierId?, status?) => {
    try {
      return await $.purchaseService.getAllPurchases(supplierId, status);
    } catch (error: any) {
      return [];
    }
  }));

  ipcMain.handle("purchases:getById", requireAdmin(async (_, id) => {
    try {
      return await $.purchaseService.getPurchaseById(id);
    } catch (error: any) {
      return null;
    }
  }));

  ipcMain.handle("purchases:create", wrapIpc(requireRole('ADMIN')((data) =>
    $.purchaseService.createPurchase(data, getSessionUserId())
  ), purchaseSchema));

  ipcMain.handle("purchases:receive", wrapIpc(requireRole('ADMIN')((purchaseId) =>
    $.purchaseService.receivePurchase(purchaseId, getSessionUserId())
  )));

  ipcMain.handle("purchases:cancel", wrapIpc(requireRole('ADMIN')((purchaseId) =>
    $.purchaseService.cancelPurchase(purchaseId, getSessionUserId())
  )));

  ipcMain.handle("purchases:updatePaymentStatus", wrapIpc(requireRole('ADMIN')((purchaseId, paymentStatus) =>
    $.purchaseService.updatePaymentStatus(purchaseId, paymentStatus)
  )));

  ipcMain.handle("backup:create", wrapIpc(requireRole('ADMIN')((label?: string) =>
    $.backupService.createBackup(label)
  )));

  ipcMain.handle("backup:list", requireAdmin(async () => {
    try {
      return await $.backupService.listBackups();
    } catch (error: any) {
      logger.error('[IPC] Error listing backups:', error);
      return [];
    }
  }));

  ipcMain.handle("backup:restore", wrapIpc(requireRole('ADMIN')((backupPath: string) =>
    $.backupService.restoreBackup(backupPath)
  )));

  ipcMain.handle("backup:delete", wrapIpc(requireRole('ADMIN')((backupPath: string) =>
    $.backupService.deleteBackup(backupPath)
  )));
}