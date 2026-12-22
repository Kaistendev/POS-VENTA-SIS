import { describe, expect, it, vi } from 'vitest';
import type { ISettingsRepository } from '../../../domain/ports/ISettingsRepository.js';
import { SettingsService } from '../SettingsService.js';

const makeSettingsService = () => {
  const settingsRepo = {
    getTaxSettings: vi.fn().mockResolvedValue({ taxRate: 0.16, taxType: 'iva', taxIncluded: false }),
    updateTaxSettings: vi.fn().mockResolvedValue(undefined),
    upsertMany: vi.fn().mockResolvedValue(undefined),
  } as unknown as ISettingsRepository & {
    getTaxSettings: ReturnType<typeof vi.fn>;
    updateTaxSettings: ReturnType<typeof vi.fn>;
    upsertMany: ReturnType<typeof vi.fn>;
  };

  return { service: new SettingsService(settingsRepo), settingsRepo };
};

describe('SettingsService tax settings', () => {
  it('rejects invalid tax settings before persisting through the dedicated API', async () => {
    const { service, settingsRepo } = makeSettingsService();

    await expect(service.updateTaxSettings(1.5, 'iva', false)).rejects.toThrow();

    expect(settingsRepo.updateTaxSettings).not.toHaveBeenCalled();
  });

  it('rejects invalid tax settings through the generic settings API', async () => {
    const { service, settingsRepo } = makeSettingsService();

    await expect(service.updateSettings({ tax_rate: '1.5' })).rejects.toThrow();

    expect(settingsRepo.upsertMany).not.toHaveBeenCalled();
  });

  it('validates a partial tax settings update against the persisted configuration', async () => {
    const { service, settingsRepo } = makeSettingsService();

    await service.updateSettings({ tax_type: 'igv' });

    expect(settingsRepo.getTaxSettings).toHaveBeenCalledOnce();
    expect(settingsRepo.upsertMany).toHaveBeenCalledWith({ tax_type: 'igv' });
  });
});