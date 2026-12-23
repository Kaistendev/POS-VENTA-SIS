import { ipcMain, dialog } from "electron";
import fs from "node:fs/promises";
import { wrapIpc } from "../utils/ipcWrapper.js";
import { requireRole } from "../auth/authorize.js";
import { $ } from "./shared.js";

export function registerReportHandlers() {
  ipcMain.handle("reports:generate", wrapIpc(requireRole('ADMIN')(async (raw: any) => {
    const startDate = raw.startDate ? new Date(raw.startDate) : undefined;
    let endDate: Date | undefined;
    if (raw.endDate) {
      endDate = new Date(raw.endDate);
      endDate.setHours(23, 59, 59, 999);
    } else if (startDate) {
      endDate = new Date(startDate);
      endDate.setHours(23, 59, 59, 999);
    }
    const request: import('../../domain/dtos.js').ReportRequestDTO = {
      ...raw,
      startDate,
      endDate,
    };
    const buffer = await $.reportService.generateReport(request);
    const ext = request.format === 'pdf' ? 'pdf' : 'xlsx';
    const { filePath, canceled } = await dialog.showSaveDialog({
      defaultPath: `${request.type}-${Date.now()}.${ext}`,
      filters: request.format === 'pdf'
        ? [{ name: 'PDF', extensions: ['pdf'] }]
        : [{ name: 'Excel', extensions: ['xlsx'] }],
    });
    if (canceled || !filePath) {
      return { success: false, message: 'Cancelado por el usuario' };
    }
    await fs.writeFile(filePath, buffer);
    return { success: true, path: filePath };
  })));

  ipcMain.handle("reports:generateReceipt", wrapIpc(requireRole('ADMIN')(async (saleId: number) => {
    const request: import('../../domain/dtos.js').ReportRequestDTO = {
      type: 'sale_receipt',
      format: 'pdf',
      saleId,
    };
    const buffer = await $.reportService.generateReport(request);
    const { filePath, canceled } = await dialog.showSaveDialog({
      defaultPath: `comprobante-${saleId}-${Date.now()}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) {
      return { success: false, message: 'Cancelado por el usuario' };
    }
    await fs.writeFile(filePath, buffer);
    return { success: true, path: filePath };
  })));

  ipcMain.handle("reports:generateCashClose", wrapIpc(requireRole('ADMIN')(async (registerId: number) => {
    const request: import('../../domain/dtos.js').ReportRequestDTO = {
      type: 'cash_close',
      format: 'pdf',
      registerId,
    };
    const buffer = await $.reportService.generateReport(request);
    const { filePath, canceled } = await dialog.showSaveDialog({
      defaultPath: `cierre-caja-${registerId}-${Date.now()}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) {
      return { success: false, message: 'Cancelado por el usuario' };
    }
    await fs.writeFile(filePath, buffer);
    return { success: true, path: filePath };
  })));

  ipcMain.handle("reports:generatePurchaseInvoice", wrapIpc(requireRole('ADMIN')(async (purchaseId: number) => {
    const request: import('../../domain/dtos.js').ReportRequestDTO = {
      type: 'purchase_invoice',
      format: 'pdf',
      purchaseId,
    };
    const buffer = await $.reportService.generateReport(request);
    const { filePath, canceled } = await dialog.showSaveDialog({
      defaultPath: `factura-compra-${purchaseId}-${Date.now()}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) {
      return { success: false, message: 'Cancelado por el usuario' };
    }
    await fs.writeFile(filePath, buffer);
    return { success: true, path: filePath };
  })));

  ipcMain.handle("reports:generatePaymentReceipt", wrapIpc(requireRole('ADMIN')(async (paymentIds: number[]) => {
    const request: import('../../domain/dtos.js').ReportRequestDTO = {
      type: 'payment_receipt',
      format: 'pdf',
      paymentIds,
    };
    const buffer = await $.reportService.generateReport(request);
    const { filePath, canceled } = await dialog.showSaveDialog({
      defaultPath: `recibo-pago-${Date.now()}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) {
      return { success: false, message: 'Cancelado por el usuario' };
    }
    await fs.writeFile(filePath, buffer);
    return { success: true, path: filePath };
  })));
}