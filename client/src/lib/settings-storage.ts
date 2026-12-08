import type { Language } from '@/lib/translations';

export type Currency = 'BRL' | 'USD';

export interface StoredSettings {
  language: Language;
  currency: Currency;
}

export const DEFAULT_SETTINGS: StoredSettings = { language: 'pt', currency: 'BRL' };

export function readStoredSettings(raw: string | null): StoredSettings {
  if (!raw) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<keyof StoredSettings, unknown>>;
    return {
      language:
        parsed.language === 'pt' || parsed.language === 'en'
          ? parsed.language
          : DEFAULT_SETTINGS.language,
      currency:
        parsed.currency === 'BRL' || parsed.currency === 'USD'
          ? parsed.currency
          : DEFAULT_SETTINGS.currency,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

