import { registerAccountingHandlers } from "./ipc/accountingHandlers.js";
import { registerAdministrationHandlers } from "./ipc/administrationHandlers.js";
import { registerAuthSetupHandlers } from "./ipc/authSetupHandlers.js";
import { registerCatalogHandlers } from "./ipc/catalogHandlers.js";
import { registerReportHandlers } from "./ipc/reportHandlers.js";
import { registerSalesCashHandlers } from "./ipc/salesCashHandlers.js";
import { registerSettingsHandlers } from "./ipc/settingsHandlers.js";
import { registerSystemHandlers } from "./ipc/systemHandlers.js";

export function setupIpcHandlers() {
  registerSystemHandlers();

  registerSettingsHandlers();

  registerSalesCashHandlers();

  registerAuthSetupHandlers();

  registerCatalogHandlers();

  registerAdministrationHandlers();
  registerAccountingHandlers();
  registerReportHandlers();
}
