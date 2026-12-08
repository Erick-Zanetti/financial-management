'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { readCurrentBalance, removeStaleCurrentBalance } from '@/lib/current-balance-storage';

export type ViewTab = 'releases' | 'timeline' | 'comparison';

interface MonthContextValue {
  currentYear: number;
  currentMonth: number;
  setMonth: (year: number, month: number) => void;
  activeTab: ViewTab;
  setActiveTab: (tab: ViewTab) => void;
  currentBalance: number;
  setCurrentBalance: (value: number) => void;
}

interface YearMonth {
  year: number;
  month: number;
}

const MonthContext = createContext<MonthContextValue | undefined>(undefined);

function todayYearMonth(): YearMonth {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function MonthProvider({ children }: { children: ReactNode }) {
  const [yearMonth, setYearMonth] = useState<YearMonth>(todayYearMonth);
  const [activeTab, setActiveTab] = useState<ViewTab>('releases');
  // Only rendered on the client (SettingsProvider waits for hydration), so the
  // lazy initialiser can read localStorage directly.
  const [currentBalance, setCurrentBalance] = useState(() => readCurrentBalance());

  useEffect(() => {
    removeStaleCurrentBalance();
  }, []);

  const setMonth = useCallback((year: number, month: number) => {
    setYearMonth({ year, month });
  }, []);

  const value = useMemo<MonthContextValue>(
    () => ({
      currentYear: yearMonth.year,
      currentMonth: yearMonth.month,
      setMonth,
      activeTab,
      setActiveTab,
      currentBalance,
      setCurrentBalance,
    }),
    [yearMonth, setMonth, activeTab, currentBalance],
  );

  return <MonthContext.Provider value={value}>{children}</MonthContext.Provider>;
}

export function useMonth() {
  const context = useContext(MonthContext);
  if (!context) {
    throw new Error('useMonth must be used within a MonthProvider');
  }
  return context;
}
