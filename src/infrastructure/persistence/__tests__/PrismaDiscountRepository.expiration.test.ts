import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { PrismaDiscountRepository } from '../PrismaDiscountRepository.js';

const makeRepository = () => {
  const findMany = vi.fn().mockResolvedValue([]);
  const prisma = {
    product: { findUnique: vi.fn().mockResolvedValue({ category_id: null }) },
    discount: { findMany },
  } as unknown as PrismaClient;

  return { repository: new PrismaDiscountRepository(prisma), findMany };
};

describe('PrismaDiscountRepository.findApplicableToProduct', () => {
  it('filters expired discounts while retaining those with no expiration', async () => {
    const { repository, findMany } = makeRepository();

    await repository.findApplicableToProduct(5);

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        AND: [{
          OR: [
            { expires_at: null },
            { expires_at: { gt: expect.any(Date) } },
          ],
        }],
      }),
    }));
  });
});