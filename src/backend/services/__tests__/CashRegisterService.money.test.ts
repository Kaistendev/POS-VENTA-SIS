import { describe, expect, it, vi } from 'vitest';
import { CashRegisterService } from '../CashRegisterService.js';

const createService = () => {
  const register = {
    id: 1,
    opened_at: new Date('2026-01-01T10:00:00.000Z'),
    opening_amount: 0.1,
    total_sales: 0.2,
  };
  const cashRegisterRepo = {
    findById: vi.fn(async () => register),
    getSalesCount: vi.fn(async () => 1),
    close: vi.fn(async () => undefined),
  };
  const auditLogRepo = { create: vi.fn(async () => undefined) };
  const service = new CashRegisterService(cashRegisterRepo as any, auditLogRepo as any);

  return { service, cashRegisterRepo };
};

describe('CashRegisterService exact money calculations', () => {
  it('compares opening, sales, and closing amounts without floating point drift', async () => {
    const { service, cashRegisterRepo } = createService();

    const result = await service.closeRegister(1, 0.3);

    expect(result).toMatchObject({
      expectedCash: 0.3,
      realCash: 0.3,
      difference: 0,
      status: 'PERFECT',
    });
    expect(cashRegisterRepo.close).toHaveBeenCalledWith(1, 0.3, 0, 'PERFECT');
  });

  it('preserves a signed one-cent difference when closing cash is short', async () => {
    const { service, cashRegisterRepo } = createService();

    const result = await service.closeRegister(1, 0.29);

    expect(result.difference).toBe(-0.01);
    expect(result.status).toBe('MISSING');
    expect(cashRegisterRepo.close).toHaveBeenCalledWith(1, 0.29, -0.01, 'MISSING');
  });
});