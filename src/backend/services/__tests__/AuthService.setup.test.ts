import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../AuthService.js';
import { IUserRepository } from '../../../domain/ports/IUserRepository.js';

const initialAdminData = {
  username: 'admin',
  password: 'Admin123!',
  role: 'ADMIN',
};

function createUserRepository(createInitial: () => Promise<{ id: number; username: string; role: string; created_at: Date; updated_at: Date } | null>) {
  return {
    createInitial: vi.fn(createInitial),
  } as unknown as IUserRepository;
}

describe('AuthService.registerInitialAdmin', () => {
  it('creates the initial administrator when no users exist', async () => {
    const userRepo = createUserRepository(async () => ({
      id: 1,
      username: 'admin',
      role: 'ADMIN',
      created_at: new Date(),
      updated_at: new Date(),
    }));
    const authService = new AuthService(userRepo);

    const result = await authService.registerInitialAdmin(initialAdminData);

    expect(result.success).toBe(true);
    expect(userRepo.createInitial).toHaveBeenCalledOnce();
  });

  it('rejects initial setup when a user already exists', async () => {
    const userRepo = createUserRepository(async () => null);
    const authService = new AuthService(userRepo);

    const result = await authService.registerInitialAdmin(initialAdminData);

    expect(result).toEqual({ success: false, error: 'La configuración inicial ya fue completada' });
    expect(userRepo.createInitial).toHaveBeenCalledOnce();
  });

  it('does not register an administrator if the setup state cannot be checked', async () => {
    const userRepo = createUserRepository(() => Promise.reject(new Error('database unavailable')));
    const authService = new AuthService(userRepo);

    const result = await authService.registerInitialAdmin(initialAdminData);

    expect(result).toEqual({ success: false, error: 'Error interno del servidor' });
    expect(userRepo.createInitial).toHaveBeenCalledOnce();
  });

  it('allows only one initial administrator when setup requests run concurrently', async () => {
    const users: Array<{ id: number; username: string; role: string; created_at: Date; updated_at: Date }> = [];
    const userRepo = {
      createInitial: vi.fn(async (data: { username: string; role: string }) => {
        if (users.length > 0) return null;
        const user = {
          id: users.length + 1,
          username: data.username,
          role: data.role,
          created_at: new Date(),
          updated_at: new Date(),
        };
        users.push(user);
        return user;
      }),
    } as unknown as IUserRepository;
    const authService = new AuthService(userRepo);

    const results = await Promise.all([
      authService.registerInitialAdmin(initialAdminData),
      authService.registerInitialAdmin({ ...initialAdminData, username: 'second-admin' }),
    ]);

    expect(results.filter((result) => result.success)).toHaveLength(1);
    expect(users).toHaveLength(1);
  });
});