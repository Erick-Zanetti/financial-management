'use client';

import { useState } from 'react';
import { writeCurrentBalance } from '@/lib/current-balance-storage';
import { useMonthNavigation } from '@/hooks/use-month-navigation';
import { useMonth, ViewTab } from '@/providers/month-provider';
import { useSettings } from '@/providers/settings-provider';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  FloatingSelect,
  FloatingSelectTrigger,
  FloatingSelectContent,
  FloatingSelectItem,
  FloatingSelectValue,
} from '@/components/ui/floating-select';
import { FloatingInput } from '@/components/ui/floating-input';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function MonthNavigation() {
  const { months, currentYear, currentMonth, currentIndex, navigateToMonth } = useMonthNavigation();
  const { activeTab, setActiveTab, currentBalance, setCurrentBalance } = useMonth();
  const { currency, getMonthLabel, t, formatDisplayValue, parseCurrency } = useSettings();

  const now = new Date();
  const isCurrentMonth = currentMonth === now.getMonth() + 1 && currentYear === now.getFullYear();

  // Text being typed, tied to the currency it was typed in. Until the user types (or after
  // the currency changes) the field shows the stored balance formatted for the currency.
  const [draft, setDraft] = useState<{ text: string; currency: string } | null>(null);
  const displayBalance =
    draft && draft.currency === currency ? draft.text : formatDisplayValue(currentBalance);

  const monthValue = `${currentYear}-${currentMonth}`;

  return (
    <div>
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as ViewTab)}
      >
        <TabsList className="w-full rounded-none h-10">
          <TabsTrigger value="releases" className="w-1/3 rounded-sm data-[state=active]:text-primary data-[state=active]:border-b-2 data-[state=active]:border-primary">
            {t('releases')}
          </TabsTrigger>
          <TabsTrigger value="timeline" className="w-1/3 rounded-sm data-[state=active]:text-primary data-[state=active]:border-b-2 data-[state=active]:border-primary">
            {t('timeline')}
          </TabsTrigger>
          <TabsTrigger value="comparison" className="w-1/3 rounded-sm data-[state=active]:text-primary data-[state=active]:border-b-2 data-[state=active]:border-primary">
            {t('comparison')}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex items-center gap-3 px-4 py-3 border-b bg-muted/30">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={currentIndex <= 0}
          onClick={() => {
            const prev = months[currentIndex - 1];
            if (prev) navigateToMonth(prev.year, prev.month);
          }}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        <FloatingSelect
          value={monthValue}
          onValueChange={(v) => {
            const [y, m] = v.split('-').map(Number);
            navigateToMonth(y, m);
          }}
        >
          <FloatingSelectTrigger label={t('month')} className="w-[160px]">
            <FloatingSelectValue />
          </FloatingSelectTrigger>
          <FloatingSelectContent>
            {months.map((m) => (
              <FloatingSelectItem key={`${m.year}-${m.month}`} value={`${m.year}-${m.month}`}>
                {getMonthLabel(m.month)}/{m.year}
              </FloatingSelectItem>
            ))}
          </FloatingSelectContent>
        </FloatingSelect>

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={currentIndex >= months.length - 1}
          onClick={() => {
            const next = months[currentIndex + 1];
            if (next) navigateToMonth(next.year, next.month);
          }}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>

        {isCurrentMonth && (
          <FloatingInput
            label={t('currentBalance')}
            inputMode="numeric"
            value={displayBalance}
            onChange={(e) => {
              const raw = e.target.value;
              setDraft({ text: raw, currency });
              const numeric = parseCurrency(raw);
              setCurrentBalance(numeric);
              writeCurrentBalance(numeric);
            }}
            className="flex-1"
          />
        )}
      </div>
    </div>
  );
}
