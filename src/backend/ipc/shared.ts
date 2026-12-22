import { getContainer } from "../di/registry.js";
import { getCurrentUser } from "../auth/session.js";
import { requireRole, UnauthorizedError } from "../auth/authorize.js";
import { handleIpcError } from "../utils/ipcWrapper.js";

export const $ = new Proxy({} as ReturnType<typeof getContainer>, {
  get(_, prop) {
    return getContainer()[prop as keyof ReturnType<typeof getContainer>];
  },
});

export function withRoles<T extends (...args: any[]) => any>(roles: string[], handler: T): T {
  const authorizedHandler = requireRole(...roles)(handler);
  return (async (...args: Parameters<T>) => {
    try {
      return await authorizedHandler(...args);
    } catch (error) {
      return handleIpcError(error);
    }
  }) as T;
}

export const requireSession = <T extends (...args: any[]) => any>(handler: T): T =>
  withRoles(['ADMIN', 'VENDEDOR'], handler);
export const requireAdmin = <T extends (...args: any[]) => any>(handler: T): T =>
  withRoles(['ADMIN'], handler);

export function getSessionUserId(): number {
  const user = getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return user.id;
}