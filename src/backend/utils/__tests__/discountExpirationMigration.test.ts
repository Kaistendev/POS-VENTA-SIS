import { describe, expect, it, vi } from 'vitest';
import { addDiscountExpiryColumn } from '../discountExpirationMigration.js';
import { runMigrations } from '../migrationRunner.js';

vi.mock('electron', () => ({ app: { isPackaged: false } }));
vi.mock('../exactMoneyMigration.js', () => ({
  migrateExactMoneyColumns: vi.fn().mockResolvedValue({ applied: false }),
}));

describe('addDiscountExpiryColumn', () => {
  it('adds the nullable field when upgrading an existing discounts table', async () => {
    const prisma = {
      $queryRawUnsafe: vi.fn().mockResolvedValue([{ name: 'id' }, { name: 'is_active' }]),
      $executeRawUnsafe: vi.fn().mockResolvedValue(0),
    };

    await expect(addDiscountExpiryColumn(prisma)).resolves.toBe(true);
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'ALTER TABLE "discounts" ADD COLUMN "expires_at" DATETIME',
    );
  });

  it('does not reapply the migration when the field already exists', async () => {
    const prisma = {
      $queryRawUnsafe: vi.fn().mockResolvedValue([{ name: 'id' }, { name: 'expires_at' }]),
      $executeRawUnsafe: vi.fn(),
    };

    await expect(addDiscountExpiryColumn(prisma)).resolves.toBe(false);
    expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  it('leaves databases without the discounts table unchanged', async () => {
    const prisma = {
      $queryRawUnsafe: vi.fn().mockResolvedValue([]),
      $executeRawUnsafe: vi.fn(),
    };

    await expect(addDiscountExpiryColumn(prisma)).resolves.toBe(false);
    expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  it('runs the incremental change for an initialized database', async () => {
    const prisma = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([{ name: 'users' }])
        .mockResolvedValueOnce([{ name: 'id' }]),
      $executeRawUnsafe: vi.fn().mockResolvedValue(0),
    };

    await expect(runMigrations(prisma)).resolves.toEqual({ applied: true });
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'ALTER TABLE "discounts" ADD COLUMN "expires_at" DATETIME',
    );
  });
});