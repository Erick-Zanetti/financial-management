export const CURRENT_BALANCE_KEY = 'financial-management-current-balance';

interface StoredBalance {
  month: number;
  year: number;
  value: number;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function browserStorage(): StorageLike | null {
  return typeof window === 'undefined' ? null : window.localStorage;
}

function parse(raw: string | null): StoredBalance | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredBalance>;
    if (
      typeof parsed.month === 'number' &&
      typeof parsed.year === 'number' &&
      typeof parsed.value === 'number'
    ) {
      return { month: parsed.month, year: parsed.year, value: parsed.value };
    }
  } catch {
    // corrupted entry: treated as absent
  }
  return null;
}

function isCurrent(entry: StoredBalance, now: Date): boolean {
  return entry.month === now.getMonth() + 1 && entry.year === now.getFullYear();
}

/** The balance typed for the current calendar month, or 0 when absent/stale/corrupted. */
export function readCurrentBalance(
  now: Date = new Date(),
  storage: StorageLike | null = browserStorage(),
): number {
  const entry = parse(storage?.getItem(CURRENT_BALANCE_KEY) ?? null);
  return entry && isCurrent(entry, now) ? entry.value : 0;
}

export function writeCurrentBalance(
  value: number,
  now: Date = new Date(),
  storage: StorageLike | null = browserStorage(),
): void {
  storage?.setItem(
    CURRENT_BALANCE_KEY,
    JSON.stringify({ month: now.getMonth() + 1, year: now.getFullYear(), value }),
  );
}

/** Drops an entry left over from a previous month (or unreadable). */
export function removeStaleCurrentBalance(
  now: Date = new Date(),
  storage: StorageLike | null = browserStorage(),
): void {
  const raw = storage?.getItem(CURRENT_BALANCE_KEY) ?? null;
  if (raw === null) return;
  const entry = parse(raw);
  if (!entry || !isCurrent(entry, now)) storage?.removeItem(CURRENT_BALANCE_KEY);
}
