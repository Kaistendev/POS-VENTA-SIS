import bcrypt from 'bcryptjs';
import { describe, expect, it, vi } from 'vitest';
import type { UpdateUserDTO } from '../../../domain/dtos.js';
import type { IUserRepository } from '../../../domain/ports/IUserRepository.js';
import { AuthService } from '../AuthService.js';

const genericRecoveryPrompt = 'Ingresa la respuesta de seguridad que configuraste para tu cuenta.';
const genericVerificationError = 'No se pudo verificar la respuesta';

const makeRepository = (
  findByUsername: (username: string) => Promise<unknown>,
  updateByUsername: (username: string, data: UpdateUserDTO) => Promise<unknown> = vi.fn(async () => ({})),
) => ({
  findByUsername: vi.fn(findByUsername),
  updateByUsername,
}) as unknown as IUserRepository;

describe('AuthService recovery protections', () => {
  it('returns the same generic prompt regardless of whether a user has a security question', async () => {
    const findByUsername = vi.fn(async (username: string) => (
      username === 'configured-user'
        ? { security_question: '¿Cuál es tu color favorito?' }
        : null
    ));
    const authService = new AuthService(makeRepository(findByUsername));

    const configured = await authService.getSecurityQuestion('configured-user');
    const missing = await authService.getSecurityQuestion('missing-user');
    const unconfigured = await authService.getSecurityQuestion('unconfigured-user');

    expect(configured).toEqual({ success: true, question: genericRecoveryPrompt });
    expect(missing).toEqual(configured);
    expect(unconfigured).toEqual(configured);
    expect(findByUsername).not.toHaveBeenCalled();
  });

  it('returns the same verification error for an unknown user, an unconfigured user, and a wrong answer', async () => {
    const answerHash = await bcrypt.hash('respuesta correcta', 4);
    const findByUsername = vi.fn(async (username: string) => {
      if (username === 'configured-user') {
        return { security_answer_hash: answerHash };
      }
      if (username === 'unconfigured-user') {
        return { security_answer_hash: null };
      }
      return null;
    });
    const authService = new AuthService(makeRepository(findByUsername));

    const configured = await authService.verifySecurityAnswer('configured-user', 'incorrecta');
    const missing = await authService.verifySecurityAnswer('missing-user', 'incorrecta');
    const unconfigured = await authService.verifySecurityAnswer('unconfigured-user', 'incorrecta');

    expect(configured).toEqual({ success: false, error: genericVerificationError });
    expect(missing).toEqual(configured);
    expect(unconfigured).toEqual(configured);
  });

  it('limits recovery queries and answers, then allows a valid recovery after the cooldown', async () => {
    const answerHash = await bcrypt.hash('respuesta correcta', 4);
    const findByUsername = vi.fn(async () => ({
      security_question: '¿Cuál es tu color favorito?',
      security_answer_hash: answerHash,
    }));
    const authService = new AuthService(makeRepository(findByUsername));
    vi.useFakeTimers({ toFake: ['Date'] });

    try {
      const prompts = await Promise.all(
        Array.from({ length: 5 }, () => authService.getSecurityQuestion('cooldown-user')),
      );
      expect(prompts).toEqual(Array.from({ length: 5 }, () => ({
        success: true,
        question: genericRecoveryPrompt,
      })));

      await expect(authService.getSecurityQuestion('cooldown-user'))
        .resolves.toEqual({ success: false, error: 'No se pudo continuar con la recuperación' });
      await expect(authService.verifySecurityAnswer('cooldown-user', 'respuesta correcta'))
        .resolves.toEqual({ success: false, error: genericVerificationError });
      expect(findByUsername).not.toHaveBeenCalled();

      vi.advanceTimersByTime(60_001);

      const recovered = await authService.verifySecurityAnswer('cooldown-user', 'respuesta correcta');
      expect(recovered.success).toBe(true);
      expect(recovered.token).toEqual(expect.any(String));
      expect(findByUsername).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('reserves recovery attempts before concurrent answer checks can bypass the limit', async () => {
    const answerHash = await bcrypt.hash('respuesta correcta', 4);
    const findByUsername = vi.fn(async () => ({ security_answer_hash: answerHash }));
    const authService = new AuthService(makeRepository(findByUsername));

    const results = await Promise.all(
      Array.from({ length: 10 }, () => authService.verifySecurityAnswer('parallel-user', 'incorrecta')),
    );

    expect(results.every((result) => result.error === genericVerificationError)).toBe(true);
    expect(findByUsername).toHaveBeenCalledTimes(5);
  });

  it('resets the password after a valid answer and invalidates the recovery token', async () => {
    const answerHash = await bcrypt.hash('respuesta correcta', 4);
    const findByUsername = vi.fn(async () => ({ security_answer_hash: answerHash }));
    const updateByUsername = vi.fn(async () => ({}));
    const authService = new AuthService(makeRepository(findByUsername, updateByUsername));
    const newPassword = 'NuevaClave123!';

    const verification = await authService.verifySecurityAnswer('recover-user', ' RESPUESTA CORRECTA ');
    expect(verification.success).toBe(true);
    expect(verification.token).toEqual(expect.any(String));
    if (!verification.token) throw new Error('Expected a recovery token');

    await expect(authService.resetPassword(verification.token, newPassword))
      .resolves.toEqual({ success: true });

    expect(updateByUsername).toHaveBeenCalledOnce();
    expect(updateByUsername).toHaveBeenCalledWith(
      'recover-user',
      expect.objectContaining({ password_hash: expect.any(String) }),
    );
    const savedPasswordHash = updateByUsername.mock.calls[0]?.[1].password_hash;
    expect(savedPasswordHash).toBeTruthy();
    expect(await bcrypt.compare(newPassword, savedPasswordHash ?? '')).toBe(true);

    await expect(authService.resetPassword(verification.token, newPassword))
      .resolves.toEqual({ success: false, error: 'Token inválido o expirado' });
    expect(updateByUsername).toHaveBeenCalledOnce();
  });
});