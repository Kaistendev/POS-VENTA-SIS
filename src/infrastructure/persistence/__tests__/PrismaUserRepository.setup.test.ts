import type { PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { PrismaUserRepository } from '../PrismaUserRepository.js';

describe('PrismaUserRepository.createInitial', () => {
  it('uses a conditional insert and returns the created user', async () => {
    const user = {
      id: 1,
      username: 'admin',
      role: 'ADMIN',
      created_at: new Date(),
      updated_at: new Date(),
    };
    const executeRaw = vi.fn().mockResolvedValue(1);
    const findUnique = vi.fn().mockResolvedValue(user);
    const prisma = {
      $executeRaw: executeRaw,
      user: { findUnique },
    } as unknown as PrismaClient;
    const repository = new PrismaUserRepository(prisma);

    const result = await repository.createInitial({
      username: user.username,
      password_hash: 'hashed-password',
      role: user.role,
    });

    const [queryTemplate] = executeRaw.mock.calls[0] as unknown as [TemplateStringsArray];
    const sql = queryTemplate.join(' ');
    expect(sql).toContain('WHERE NOT EXISTS (SELECT 1 FROM "users")');
    expect(result).toBe(user);
    expect(findUnique).toHaveBeenCalledOnce();
  });

  it('returns null when the conditional insert creates no row', async () => {
    const executeRaw = vi.fn().mockResolvedValue(0);
    const findUnique = vi.fn();
    const prisma = {
      $executeRaw: executeRaw,
      user: { findUnique },
    } as unknown as PrismaClient;
    const repository = new PrismaUserRepository(prisma);

    const result = await repository.createInitial({
      username: 'second-admin',
      password_hash: 'hashed-password',
      role: 'ADMIN',
    });

    expect(result).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });
});