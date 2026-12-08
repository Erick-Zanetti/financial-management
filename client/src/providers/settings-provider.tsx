'use client';

import { createContext, useContext, useState, useCallback, useMemo, useSyncExternalStore } from 'react';
import translations, { Language, TranslationKey } from '@/lib/translations';
import {
  Currency,
  DEFAULT_SETTINGS,
  readStoredSettings,
  StoredSettings,
} from '@/lib/settings-storage';

interface SettingsContextValue {
  language: Language;
  currency: Currency;
  setLanguage: (lang: Language) => void;
  setCurrency: (cur: Currency) => void;
  t: (key: TranslationKey) => string;
  formatCurrency: (value: number) => string;
  parseCurrency: (value: string) => number;
  getMonthLabel: (month: number) => string;
  formatDisplayValue: (value: number) => string;
}

const STORAGE_KEY = 'financial-management-settings';

const SettingsContext = createContext<SettingsContextValue | null>(null);

const monthKeys: TranslationKey[] = [
  'monthJan', 'monthFeb', 'monthMar', 'monthApr',
  'monthMay', 'monthJun', 'monthJul', 'monthAug',
  'monthSep', 'monthOct', 'monthNov', 'monthDec',
];

function loadSettings(): StoredSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  return readStoredSettings(window.localStorage.getItem(STORAGE_KEY));
}

const subscribeNothing = () => () => {};

/**
 * false on the server and during hydration, true afterwards. The app depends on
 * localStorage-backed settings, so nothing is rendered until the client has taken over
 * (same as before), which also lets descendants read localStorage in lazy initialisers.
 */
function useIsHydrated(): boolean {
  return useSyncExternalStore(subscribeNothing, () => true, () => false);
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  // The initialiser re-runs on the client, where it reads localStorage; until then the
  // provider renders nothing, so the server/client difference never reaches the markup.
  const [settings, setSettings] = useState<StoredSettings>(loadSettings);
  const { language, currency } = settings;
  const hydrated = useIsHydrated();

  const update = useCallback((next: StoredSettings) => {
    setSettings(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);

  const setLanguage = useCallback(
    (lang: Language) => update({ ...settings, language: lang }),
    [settings, update],
  );

  const setCurrency = useCallback(
    (cur: Currency) => update({ ...settings, currency: cur }),
    [settings, update],
  );

  const t = useCallback((key: TranslationKey): string => {
    return translations[language][key] ?? key;
  }, [language]);

  const formatCurrencyFn = useCallback((value: number): string => {
    const locale = currency === 'BRL' ? 'pt-BR' : 'en-US';
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
    }).format(value);
  }, [currency]);

  const parseCurrencyFn = useCallback((value: string): number => {
    if (currency === 'USD') {
      const clean = value.replace(/[$,\s]/g, '');
      return parseFloat(clean) || 0;
    }
    const clean = value
      .replace(/[R$\s]/g, '')
      .replace(/\./g, '')
      .replace(',', '.');
    return parseFloat(clean) || 0;
  }, [currency]);

  const getMonthLabel = useCallback((month: number): string => {
    const key = monthKeys[month - 1];
    if (!key) return '';
    return translations[language][key];
  }, [language]);

  const formatDisplayValue = useCallback((value: number): string => {
    if (value === 0) return '';
    const locale = currency === 'BRL' ? 'pt-BR' : 'en-US';
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  }, [currency]);

  const ctx = useMemo<SettingsContextValue>(() => ({
    language,
    currency,
    setLanguage,
    setCurrency,
    t,
    formatCurrency: formatCurrencyFn,
    parseCurrency: parseCurrencyFn,
    getMonthLabel,
    formatDisplayValue,
  }), [language, currency, setLanguage, setCurrency, t, formatCurrencyFn, parseCurrencyFn, getMonthLabel, formatDisplayValue]);

  if (!hydrated) {
    return null;
  }

  return (
    <SettingsContext.Provider value={ctx}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used within SettingsProvider');
  }
  return ctx;
}
