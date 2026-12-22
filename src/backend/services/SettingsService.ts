import { ISettingsRepository } from '../../domain/ports/ISettingsRepository.js';
import { taxSettingsSchema } from '../../shared/schemas.js';

export class SettingsService {
  constructor(private settingsRepo: ISettingsRepository) {}

  async getSettings() {
    return this.settingsRepo.getAll();
  }

  async updateSettings(settings: Record<string, string>) {
    if (['tax_rate', 'tax_type', 'tax_included'].some((key) => key in settings)) {
      const currentTaxSettings = await this.settingsRepo.getTaxSettings();
      const taxIncluded = settings.tax_included === undefined
        ? currentTaxSettings.taxIncluded
        : settings.tax_included === 'true'
          ? true
          : settings.tax_included === 'false'
            ? false
            : undefined;

      taxSettingsSchema.parse({
        taxRate: settings.tax_rate === undefined ? currentTaxSettings.taxRate : Number(settings.tax_rate),
        taxType: settings.tax_type ?? currentTaxSettings.taxType,
        taxIncluded,
      });
    }

    await this.settingsRepo.upsertMany(settings);
    return { success: true };
  }

  async getSetting(key: string, defaultValue = '') {
    return this.settingsRepo.get(key, defaultValue);
  }

  async getTaxSettings() {
    return this.settingsRepo.getTaxSettings();
  }

  async updateTaxSettings(taxRate: number, taxType: string, taxIncluded: boolean) {
    const validated = taxSettingsSchema.parse({ taxRate, taxType, taxIncluded });
    await this.settingsRepo.updateTaxSettings(validated.taxRate, validated.taxType, validated.taxIncluded);
    return { success: true };
  }
}
