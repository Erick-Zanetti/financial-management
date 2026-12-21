'use client';

import { Button } from '@/components/ui/button';
import { useSettings } from '@/providers/settings-provider';
import { useTestProvider } from '@/hooks/use-llm-settings';
import { formatCostUsd } from '@/lib/llm-settings';
import { errorDetail } from './llm-source';

interface LlmProviderTestProps {
  providerId: string;
}

/** Calls this provider with its own key and model, active or not, and shows the outcome. */
export function LlmProviderTest({ providerId }: LlmProviderTestProps) {
  const { t } = useSettings();
  const test = useTestProvider();
  const result = test.data;
  const cost = formatCostUsd(result?.costUsd);

  return (
    <section className="space-y-2">
      <Button
        variant="outline"
        onClick={() => test.mutate(providerId)}
        disabled={test.isPending}
      >
        {test.isPending ? t('llmTesting') : t('llmTestConnection')}
      </Button>
      {result && !test.isPending && (
        <div className="space-y-1 text-xs">
          <p className={result.ok ? 'text-primary' : 'text-destructive'}>
            {result.ok ? t('llmTestOk') : `${t('llmTestFailed')}: ${result.error ?? ''}`}
          </p>
          <p className="text-muted-foreground">
            {t('llmTestModel')}: {result.model}
            {cost ? ` · ${t('llmTestCost')}: ${cost}` : ''}
          </p>
        </div>
      )}
      {test.isError && !test.isPending && (
        <p className="text-xs text-destructive">
          {t('llmTestFailed')}: {errorDetail(test.error) ?? ''}
        </p>
      )}
    </section>
  );
}
