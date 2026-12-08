import { describe, expect, it } from 'vitest';
import {
  CURRENT_BALANCE_KEY,
  readCurrentBalance,
  removeStaleCurrentBalance,
  writeCurrentBalance,
} from '../current-balance-storage';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const DEC_2026 = new Date(2026, 11, 8);

describe('current balance storage', () => {
  it('returns 0 when nothing is stored', () => {
    expect(readCurrentBalance(DEC_2026, memoryStorage())).toBe(0);
  });

  it('round-trips the value for the current month', () => {
    const storage = memoryStorage();
    writeCurrentBalance(1234.56, DEC_2026, storage);
    expect(JSON.parse(storage.data.get(CURRENT_BALANCE_KEY)!)).toEqual({
      month: 12,
      year: 2026,
      value: 1234.56,
    });
    expect(readCurrentBalance(DEC_2026, storage)).toBe(1234.56);
  });

  it('ignores a value stored for another month', () => {
    const storage = memoryStorage({
      [CURRENT_BALANCE_KEY]: JSON.stringify({ month: 11, year: 2026, value: 50 }),
    });
    expect(readCurrentBalance(DEC_2026, storage)).toBe(0);
  });

  it('treats corrupted JSON as absent', () => {
    const storage = memoryStorage({ [CURRENT_BALANCE_KEY]: '{not json' });
    expect(readCurrentBalance(DEC_2026, storage)).toBe(0);
  });

  it('removes stale or corrupted entries but keeps the current one', () => {
    const stale = memoryStorage({
      [CURRENT_BALANCE_KEY]: JSON.stringify({ month: 11, year: 2026, value: 50 }),
    });
    removeStaleCurrentBalance(DEC_2026, stale);
    expect(stale.data.has(CURRENT_BALANCE_KEY)).toBe(false);

    const corrupted = memoryStorage({ [CURRENT_BALANCE_KEY]: 'x' });
    removeStaleCurrentBalance(DEC_2026, corrupted);
    expect(corrupted.data.has(CURRENT_BALANCE_KEY)).toBe(false);

    const current = memoryStorage();
    writeCurrentBalance(10, DEC_2026, current);
    removeStaleCurrentBalance(DEC_2026, current);
    expect(readCurrentBalance(DEC_2026, current)).toBe(10);
  });

  it('is a no-op without storage (server render)', () => {
    expect(readCurrentBalance(DEC_2026, null)).toBe(0);
    expect(() => writeCurrentBalance(1, DEC_2026, null)).not.toThrow();
  });
});
