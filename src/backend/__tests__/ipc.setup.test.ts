import { beforeEach, describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import type { IUserRepository } from '../../domain/ports/IUserRepository.js';
import { AuthService } from '../services/AuthService.js';

const { handlers, registeredChannels, container } = vi.hoisted(() => ({
  handlers: new Map<string, (...args: any[]) => any>(),
  registeredChannels: [] as string[],
  container: {
    authService: {
      registerInitialAdmin: vi.fn(),
      login: vi.fn(),
    },
    userRepo: {
      count: vi.fn(),
      findByUsername: vi.fn(),
    },
    settingsService: {
      updateSettings: vi.fn(),
      getSettings: vi.fn(),
      getTaxSettings: vi.fn(),
    },
    productService: {
      createProduct: vi.fn(),
      getAllProducts: vi.fn(),
      updateProduct: vi.fn(),
      addStock: vi.fn(),
    },
    clientService: {
      getAllClients: vi.fn(),
      createClient: vi.fn(),
      deleteClient: vi.fn(),
    },
    categoryService: {
      createCategory: vi.fn(),
    },
    saleService: {
      getAllSales: vi.fn(),
      registerSale: vi.fn(),
      cancelSale: vi.fn(),
    },
    cashRegisterService: {
      openRegister: vi.fn(),
      closeRegister: vi.fn(),
    },
    userService: {
      createUser: vi.fn(),
      changePassword: vi.fn(),
    },
    supplierService: {
      createSupplier: vi.fn(),
    },
    purchaseService: {
      createPurchase: vi.fn(),
    },
    dashboardService: {
      getStats: vi.fn(),
      getLowStockProducts: vi.fn(),
      getInventoryMetrics: vi.fn(),
    },
    discountService: {
      getApplicableDiscounts: vi.fn(),
    },
  },
}));

vi.mock('electron', () => ({
  ipcMain: {
    handle: vi.fn((channel: string, handler: (...args: any[]) => any) => {
      registeredChannels.push(channel);
      handlers.set(channel, handler);
    }),
  },
  dialog: { showMessageBox: vi.fn() },
}));

vi.mock('../di/registry.js', () => ({ getContainer: vi.fn(() => container) }));

import { setupIpcHandlers } from '../ipc.js';
import { clearCurrentUser, getCurrentUser, setCurrentUser } from '../auth/session.js';

const setupPayload = {
  user: { username: 'admin', password: 'Admin123!' },
  settings: { businessName: 'Test Store' },
};

async function invoke(channel: string, ...args: unknown[]) {
  const handler = handlers.get(channel);
  if (!handler) throw new Error(`Handler not registered: ${channel}`);
  return handler({}, ...args);
}

function useAtomicSetupService() {
  const users: Array<{ id: number; username: string; role: string }> = [];
  container.authService.registerInitialAdmin.mockImplementation(async (data: { username: string; role: string }) => {
    if (users.length > 0) {
      return { success: false, error: 'La configuración inicial ya fue completada' };
    }

    const user = { id: 1, username: data.username, role: data.role };
    users.push(user);
    return { success: true, user };
  });
  return users;
}

describe('setup:complete IPC handler', () => {
  beforeEach(() => {
    handlers.clear();
    registeredChannels.length = 0;
    vi.clearAllMocks();
    clearCurrentUser();
    setupIpcHandlers();
  });

  it('does not reuse an existing user or establish a session when setup fails', async () => {
    container.authService.registerInitialAdmin.mockResolvedValue({
      success: false,
      error: "El usuario 'admin' ya existe",
    });
    container.userRepo.findByUsername.mockResolvedValue({
      id: 1,
      username: 'admin',
      role: 'ADMIN',
    });

    const result = await invoke('setup:complete', setupPayload);

    expect(result).toEqual({ success: false, message: "El usuario 'admin' ya existe" });
    expect(container.userRepo.findByUsername).not.toHaveBeenCalled();
    expect(container.settingsService.updateSettings).not.toHaveBeenCalled();
    expect(getCurrentUser()).toBeNull();
  });

  it('creates the initial administrator when setup is incomplete', async () => {
    const users = useAtomicSetupService();

    const result = await invoke('setup:complete', setupPayload);

    expect(result).toMatchObject({ success: true, user: { id: 1, username: 'admin', role: 'ADMIN' } });
    expect(users).toHaveLength(1);
    expect(container.settingsService.updateSettings).toHaveBeenCalledOnce();
    expect(getCurrentUser()).toEqual({ id: 1, username: 'admin', role: 'ADMIN' });
  });

  it('rejects repeated setup without changing the existing user or session', async () => {
    const users = useAtomicSetupService();
    await invoke('setup:complete', setupPayload);
    const sessionAfterSetup = getCurrentUser();

    const result = await invoke('setup:complete', setupPayload);

    expect(result).toEqual({ success: false, message: 'La configuración inicial ya fue completada' });
    expect(users).toHaveLength(1);
    expect(container.authService.registerInitialAdmin).toHaveBeenCalledTimes(2);
    expect(container.settingsService.updateSettings).toHaveBeenCalledOnce();
    expect(getCurrentUser()).toEqual(sessionAfterSetup);
  });

  it('allows only one administrator when setup requests arrive concurrently', async () => {
    const users = useAtomicSetupService();

    const results = await Promise.all([
      invoke('setup:complete', setupPayload),
      invoke('setup:complete', setupPayload),
    ]);

    expect(results.filter((result: any) => result.success)).toHaveLength(1);
    expect(users).toHaveLength(1);
    expect(container.settingsService.updateSettings).toHaveBeenCalledOnce();
    expect(getCurrentUser()).toEqual({ id: 1, username: 'admin', role: 'ADMIN' });
  });

  it('only establishes a login session after authentication succeeds', async () => {
    container.userRepo.findByUsername.mockResolvedValue({
      id: 1,
      username: 'admin',
      role: 'ADMIN',
      password_hash: await bcrypt.hash('correct-password', 4),
    });
    const authService = new AuthService(container.userRepo as unknown as IUserRepository);
    container.authService.login.mockImplementation((username: string, password: string) =>
      authService.login(username, password)
    );

    const failedLogin = await invoke('auth:login', 'admin', 'wrong-password');

    expect(failedLogin).toMatchObject({ success: false });
    expect(getCurrentUser()).toBeNull();

    const successfulLogin = await invoke('auth:login', 'admin', 'correct-password');

    expect(successfulLogin).toEqual({
      success: true,
      user: { id: 1, username: 'admin', role: 'ADMIN' },
    });
    expect(getCurrentUser()).toEqual({ id: 1, username: 'admin', role: 'ADMIN' });
  });

  it('registers each domain channel once through the shared IPC setup', () => {
    expect(registeredChannels).toHaveLength(95);
    expect(new Set(registeredChannels).size).toBe(registeredChannels.length);
    expect(registeredChannels).toEqual(expect.arrayContaining([
      'dialog:showConfirm',
      'dashboard:getStats',
      'settings:updateTax',
      'auth:login',
      'setup:complete',
      'clients:create',
      'products:addStock',
      'discounts:getApplicable',
      'categories:create',
      'sales:register',
      'cash:open',
      'users:create',
      'suppliers:create',
      'suppliers:pay',
      'accounting:getSummary',
      'purchases:create',
      'backup:create',
      'reports:generate',
      'reports:generatePurchaseInvoice',
    ]));
  });
});

describe('sensitive IPC authorization', () => {
  beforeEach(() => {
    handlers.clear();
    registeredChannels.length = 0;
    vi.clearAllMocks();
    clearCurrentUser();
    setupIpcHandlers();
  });

  it('rejects unauthenticated domain reads and sales before invoking services', async () => {
    const unauthorizedRead = await invoke('products:getAll');
    const unauthorizedSales = await invoke('sales:getAll');
    const unauthorizedRegister = await invoke(
      'sales:register',
      { cash_register_id: 1 },
      [{ product_id: 5, quantity: 1, unit_price: 10 }],
      1,
    );
    const unauthorizedDiscounts = await invoke('discounts:getApplicable', 5);

    expect(unauthorizedRead).toMatchObject({ success: false, code: 'UNAUTHORIZED' });
    expect(unauthorizedSales).toMatchObject({ success: false, code: 'UNAUTHORIZED' });
    expect(unauthorizedRegister).toMatchObject({ success: false, code: 'UNAUTHORIZED' });
    expect(unauthorizedDiscounts).toMatchObject({ success: false, code: 'UNAUTHORIZED' });
    expect(container.productService.getAllProducts).not.toHaveBeenCalled();
    expect(container.saleService.getAllSales).not.toHaveBeenCalled();
    expect(container.saleService.registerSale).not.toHaveBeenCalled();
    expect(container.discountService.getApplicableDiscounts).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated writes across auditable domains before invoking services', async () => {
    const productData = { sku: 'SKU-1', name: 'Producto', price_purchase: 5, price_sale: 10 };
    const clientData = { dni: '123', name: 'Cliente', code: 'CLI-1' };
    const categoryData = { name: 'Categoría' };
    const userData = { username: 'operator', password: 'StrongPass123!', role: 'VENDEDOR' };
    const supplierData = { name: 'Proveedor' };
    const purchaseData = { supplier_id: 1, items: [{ product_id: 5, quantity: 1, unit_cost: 5 }] };

    const results = await Promise.all([
      invoke('products:create', productData, 999),
      invoke('clients:create', clientData, 999),
      invoke('cash:open', 100, 999),
      invoke('categories:create', categoryData, 999),
      invoke('users:create', userData, 999),
      invoke('suppliers:create', supplierData, 999),
      invoke('purchases:create', purchaseData, 999),
    ]);

    for (const result of results) {
      expect(result).toMatchObject({ success: false });
    }
    expect(container.productService.createProduct).not.toHaveBeenCalled();
    expect(container.clientService.createClient).not.toHaveBeenCalled();
    expect(container.cashRegisterService.openRegister).not.toHaveBeenCalled();
    expect(container.categoryService.createCategory).not.toHaveBeenCalled();
    expect(container.userService.createUser).not.toHaveBeenCalled();
    expect(container.supplierService.createSupplier).not.toHaveBeenCalled();
    expect(container.purchaseService.createPurchase).not.toHaveBeenCalled();
  });

  it('allows VENDEDOR operational reads and registering a sale', async () => {
    setCurrentUser({ id: 2, username: 'seller', role: 'VENDEDOR' });
    container.productService.getAllProducts.mockResolvedValue([]);
    container.saleService.registerSale.mockResolvedValue({ id: 15 });
    container.clientService.createClient.mockResolvedValue({ id: 8 });
    container.settingsService.getSettings.mockResolvedValue({ exchange_rate_usd_ves: '40' });
    container.settingsService.getTaxSettings.mockResolvedValue({ taxRate: 0.16, taxType: 'iva', taxIncluded: false });

    const products = await invoke('products:getAll');
    const settings = await invoke('settings:getAll');
    const tax = await invoke('settings:getTax');
    const clientData = { dni: '123', name: 'Cliente', code: 'CLI-1' };
    const client = await invoke('clients:create', clientData, 999);
    const saleData = { cash_register_id: 1, payment_method: 'CASH' };
    const itemsData = [{ product_id: 5, quantity: 1, unit_price: 10 }];
    const sale = await invoke(
      'sales:register',
      saleData,
      itemsData,
      999,
    );

    expect(products).toEqual([]);
    expect(settings).toEqual({ exchange_rate_usd_ves: '40' });
    expect(tax).toEqual({ taxRate: 0.16, taxType: 'iva', taxIncluded: false });
    expect(client).toEqual({ success: true, data: { id: 8 } });
    expect(sale).toEqual({ success: true, data: { id: 15 } });
    expect(container.productService.getAllProducts).toHaveBeenCalledOnce();
    expect(container.clientService.createClient).toHaveBeenCalledWith(clientData, 2);
    expect(container.saleService.registerSale).toHaveBeenCalledWith(saleData, itemsData, 2);
  });

  it('denies VENDEDOR administrative inventory, cancellation, client deletion, and financial metrics', async () => {
    setCurrentUser({ id: 2, username: 'seller', role: 'VENDEDOR' });

    const deniedResults = await Promise.all([
      invoke('products:update', 5, { name: 'Updated' }),
      invoke('products:addStock', 5, 1, 2, 'Ajuste'),
      invoke('clients:delete', 3, 2),
      invoke('sales:cancel', 15, 2),
      invoke('dashboard:getStats'),
      invoke('dashboard:getInventoryMetrics'),
    ]);

    expect(deniedResults).toHaveLength(6);
    for (const result of deniedResults) {
      expect(result).toMatchObject({ success: false, code: 'FORBIDDEN' });
    }
    expect(container.productService.updateProduct).not.toHaveBeenCalled();
    expect(container.productService.addStock).not.toHaveBeenCalled();
    expect(container.clientService.deleteClient).not.toHaveBeenCalled();
    expect(container.saleService.cancelSale).not.toHaveBeenCalled();
    expect(container.dashboardService.getStats).not.toHaveBeenCalled();
    expect(container.dashboardService.getInventoryMetrics).not.toHaveBeenCalled();
  });

  it('denies VENDEDOR changes to categories, users, suppliers, purchases, and cash', async () => {
    setCurrentUser({ id: 2, username: 'seller', role: 'VENDEDOR' });
    const results = await Promise.all([
      invoke('categories:create', { name: 'Categoría' }, 999),
      invoke('users:create', { username: 'operator', password: 'StrongPass123!', role: 'VENDEDOR' }, 999),
      invoke('suppliers:create', { name: 'Proveedor' }, 999),
      invoke('purchases:create', { supplier_id: 1, items: [{ product_id: 5, quantity: 1, unit_cost: 5 }] }, 999),
      invoke('cash:open', 100, 999),
    ]);

    for (const result of results) {
      expect(result).toMatchObject({ success: false, code: 'FORBIDDEN' });
    }
    expect(container.categoryService.createCategory).not.toHaveBeenCalled();
    expect(container.userService.createUser).not.toHaveBeenCalled();
    expect(container.supplierService.createSupplier).not.toHaveBeenCalled();
    expect(container.purchaseService.createPurchase).not.toHaveBeenCalled();
    expect(container.cashRegisterService.openRegister).not.toHaveBeenCalled();
  });

  it('allows ADMIN to perform protected product changes and access financial metrics', async () => {
    setCurrentUser({ id: 1, username: 'admin', role: 'ADMIN' });
    container.productService.updateProduct.mockResolvedValue({ id: 5 });
    container.productService.addStock.mockResolvedValue({ success: true });
    container.clientService.deleteClient.mockResolvedValue({ success: true });
    container.saleService.cancelSale.mockResolvedValue({ success: true });
    container.dashboardService.getStats.mockResolvedValue({ todayRevenue: 50 });
    container.dashboardService.getInventoryMetrics.mockResolvedValue({ potentialProfit: 25 });
    container.cashRegisterService.openRegister.mockResolvedValue({ success: true, id: 8 });
    container.cashRegisterService.closeRegister.mockResolvedValue({ success: true });
    container.userService.changePassword.mockResolvedValue({ success: true });
    container.categoryService.createCategory.mockResolvedValue({ id: 4, name: 'Categoría' });
    container.supplierService.createSupplier.mockResolvedValue({ success: true, supplier: { id: 6 } });
    container.purchaseService.createPurchase.mockResolvedValue({ success: true, purchase: { id: 9 } });

    const product = await invoke('products:update', 5, { name: 'Updated' });
    const stock = await invoke('products:addStock', 5, 1, 999, 'Ajuste');
    const client = await invoke('clients:delete', 3, 1);
    const sale = await invoke('sales:cancel', 15, 1);
    const categoryData = { name: 'Categoría' };
    const supplierData = { name: 'Proveedor' };
    const purchaseData = { supplier_id: 1, items: [{ product_id: 5, quantity: 1, unit_cost: 5 }] };
    const category = await invoke('categories:create', categoryData, 999);
    const supplier = await invoke('suppliers:create', supplierData, 999);
    const purchase = await invoke('purchases:create', purchaseData, 999);
    await invoke('cash:open', 100, 999);
    await invoke('cash:close', 8, 100, 999);
    await invoke('users:changePassword', 20, 'NewPassword123!', 999);
    const stats = await invoke('dashboard:getStats');
    const inventoryMetrics = await invoke('dashboard:getInventoryMetrics');

    expect(product).toEqual({ success: true, data: { id: 5 } });
    expect(stock).toEqual({ success: true });
    expect(client).toEqual({ success: true });
    expect(sale).toEqual({ success: true });
    expect(category).toMatchObject({ success: true });
    expect(supplier).toMatchObject({ success: true });
    expect(purchase).toMatchObject({ success: true });
    expect(stats).toEqual({ todayRevenue: 50 });
    expect(inventoryMetrics).toEqual({ potentialProfit: 25 });
    expect(container.productService.updateProduct).toHaveBeenCalledOnce();
    expect(container.productService.addStock).toHaveBeenCalledWith(5, 1, 1, 'Ajuste');
    expect(container.clientService.deleteClient).toHaveBeenCalledOnce();
    expect(container.saleService.cancelSale).toHaveBeenCalledOnce();
    expect(container.categoryService.createCategory).toHaveBeenCalledWith(categoryData, 1);
    expect(container.supplierService.createSupplier).toHaveBeenCalledWith(supplierData, 1);
    expect(container.purchaseService.createPurchase).toHaveBeenCalledWith({ ...purchaseData, payment_status: 'UNPAID' }, 1);
    expect(container.cashRegisterService.openRegister).toHaveBeenCalledWith(100, 1);
    expect(container.cashRegisterService.closeRegister).toHaveBeenCalledWith(8, 100, 1);
    expect(container.userService.changePassword).toHaveBeenCalledWith(20, 'NewPassword123!', 1);
    expect(container.dashboardService.getStats).toHaveBeenCalledOnce();
  });

  it('keeps the session check channel public for the login flow', async () => {
    const result = await invoke('auth:checkSession');

    expect(result).toEqual({ authenticated: false, user: null });
  });
});