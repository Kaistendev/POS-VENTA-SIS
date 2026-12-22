import { ipcMain } from "electron";
import { wrapIpc, sanitizedCatch } from "../utils/ipcWrapper.js";
import { setCurrentUser, clearCurrentUser, getCurrentUser } from "../auth/session.js";
import { requireRole } from "../auth/authorize.js";
import { logger } from "../../shared/logger.js";
import { $ } from "./shared.js";

export function registerAuthSetupHandlers() {
  /**
   * AUTH
   */
  ipcMain.handle("auth:login", async (_, username, password) => {
    try {
      const result = await $.authService.login(username, password);
      if (result.success && result.user) {
        setCurrentUser({ id: result.user.id, username: result.user.username, role: result.user.role });
      }
      return result;
    } catch (error: any) {
      logger.error('[Auth] Login error:', error);
      return sanitizedCatch(error, 'Error de autenticación');
    }
  });

  ipcMain.handle("auth:logout", async () => {
    clearCurrentUser();
    return { success: true };
  });

  ipcMain.handle("auth:checkSession", async () => {
    const user = getCurrentUser();
    return { authenticated: !!user, user };
  });

  ipcMain.handle("auth:getSecurityQuestion", async (_, username) => {
    try {
      return await $.authService.getSecurityQuestion(username);
    } catch (error: any) {
      return sanitizedCatch(error, 'Error al obtener pregunta de seguridad');
    }
  });

  ipcMain.handle("auth:verifySecurityAnswer", async (_, username, answer) => {
    try {
      return await $.authService.verifySecurityAnswer(username, answer);
    } catch (error: any) {
      return sanitizedCatch(error, 'Error al verificar respuesta');
    }
  });

  ipcMain.handle("auth:resetPassword", async (_, token, newPassword) => {
    try {
      return await $.authService.resetPassword(token, newPassword);
    } catch (error: any) {
      return sanitizedCatch(error, 'Error al restablecer contraseña');
    }
  });

  ipcMain.handle("auth:setSecurityQuestion", wrapIpc(requireRole('ADMIN')(async (_, userId, question, answer) => {
    return await $.authService.setSecurityQuestion(userId, question, answer);
  })));

  /**
   * SETUP (First-run wizard)
   */
  ipcMain.handle("setup:status", async () => {
    try {
      const count = await $.userRepo.count();
      return { needsSetup: count === 0 };
    } catch (error: any) {
      logger.error('[Setup] Status error:', error);
      return { needsSetup: true };
    }
  });

  ipcMain.handle("setup:complete", async (_, data: { user: { username: string, password: string, security_question?: string, security_answer?: string }, settings: Record<string, string> }) => {
    try {
      const result = await $.authService.registerInitialAdmin({
        username: data.user.username,
        password: data.user.password,
        role: 'ADMIN',
        security_question: data.user.security_question,
        security_answer: data.user.security_answer,
      });

      if (!result.success || !result.user) {
        return { success: false, message: result.error || 'Error al crear el usuario' };
      }

      const user = result.user;
      logger.info({ userId: user.id }, 'User created during setup');
      setCurrentUser({ id: user.id, username: user.username, role: user.role });

      try {
        await $.settingsService.updateSettings(data.settings);
        logger.info({ settings: Object.keys(data.settings) }, 'Settings saved during setup');
      } catch (settingsErr: any) {
        logger.error({ err: settingsErr, settings: Object.keys(data.settings) }, '[Setup] Settings save error');
        return { success: false, message: 'Error al guardar la configuración del negocio: ' + (settingsErr?.message || String(settingsErr)) };
      }

      return { success: true, user };
    } catch (error: any) {
      logger.error({ err: error }, '[Setup] Complete error');
      return sanitizedCatch(error, 'Error durante la configuración inicial');
    }
  });
}