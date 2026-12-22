import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { PrismaSettingsRepository } from '../PrismaSettingsRepository.js';

const makeRepository = (values: Record<string, string>) => {
  const prisma = {
    setting: {
      findUnique: vi.fn().mockImplementation(({ where }: { where: { key: string } }) => (
        values[where.key] === undefined ? null : { value: values[where.key] }
      )),
    },
  } as unknown as PrismaClient;

  return new PrismaSettingsRepository(prisma);
};

describe('PrismaSettingsRepository.getTaxSettings', () => {
  it('reads and validates persisted fiscal settings', async () => {
    const repository = makeRepository({ tax_rate: '0.16', tax_type: 'iva', tax_included: 'true' });

    await expect(repository.getTaxSettings()).resolves.toEqual({
      taxRate: 0.16,
      taxType: 'iva',
      taxIncluded: true,
    });
  });

  it('rejects malformed or out-of-range persisted tax settings', async () => {
    const repository = makeRepository({ tax_rate: 'no-es-numero', tax_type: 'iva', tax_included: 'false' });

    await expect(repository.getTaxSettings()).rejects.toThrow();
  });

  it('rejects an unsupported persisted tax-included value', async () => {
    const repository = makeRepository({ tax_rate: '0.16', tax_type: 'iva', tax_included: 'yes' });

    await expect(repository.getTaxSettings()).rejects.toThrow();
  });
});