import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, readStoredSettings } from '../settings-storage';

describe('readStoredSettings', () => {
  it('falls back to pt/BRL when nothing is stored', () => {
    expect(readStoredSettings(null)).toEqual({ language: 'pt', currency: 'BRL' });
    expect(readStoredSettings(null)).toBe(DEFAULT_SETTINGS);
  });

  it('reads valid stored values', () => {
    expect(readStoredSettings(JSON.stringify({ language: 'en', currency: 'USD' }))).toEqual({
      language: 'en',
      currency: 'USD',
    });
  });

  it('keeps each valid field and defaults the invalid one', () => {
    expect(readStoredSettings(JSON.stringify({ language: 'en', currency: 'EUR' }))).toEqual({
      language: 'en',
      currency: 'BRL',
    });
    expect(readStoredSettings(JSON.stringify({ language: 'fr', currency: 'USD' }))).toEqual({
      language: 'pt',
      currency: 'USD',
    });
  });

  it('ignores corrupted JSON', () => {
    expect(readStoredSettings('{oops')).toEqual(DEFAULT_SETTINGS);
  });
});
