'use client';

import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useSettings } from '@/providers/settings-provider';
import { useSetActiveProvider } from '@/hooks/use-llm-settings';
import { providerStatus, ProviderStatus } from '@/lib/llm-settings';
import { TranslationKey } from '@/lib/translations';
import { LlmProviderView } from '@/types/llm-settings';
import { errorDetail } from './llm-source';

const STATUS: Record<ProviderStatus, { key: TranslationKey; variant: 'default' | 'secondary' | 'outline' }> = {
  active: { key: 'llmStatusActive', variant: 'default' },
  ready: { key: 'llmStatusReady', variant: 'secondary' },
  missingKey: { key: 'llmStatusMissingKey', variant: 'outline' },
};

interface LlmProviderCardProps {
  provider: LlmProviderView;
  activeId: string;
}

/** One provider of the "Provedor ativo" row: label, status and the activate button. */
export function LlmProviderCard({ provider, activeId }: LlmProviderCardProps) {
  const { t } = useSettings();
  const activate = useSetActiveProvider();
  const status = providerStatus(provider, activeId);
  const { key, variant } = STATUS[status];

  const handleActivate = async () => {
    try {
      await activate.mutateAsync(provider.id);
      toast.success(t('llmActivated').replace('{provider}', provider.label));
    } catch (error) {
      toast.error(t('llmActivateFailed'), { description: errorDetail(error) });
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{provider.label}</span>
        <Badge variant={variant} className={status === 'missingKey' ? 'text-destructive' : undefined}>
          {t(key)}
        </Badge>
      </div>
      {status !== 'active' && (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={handleActivate}
            disabled={!provider.ready || activate.isPending}
          >
            {t('llmActivate')}
          </Button>
          {!provider.ready && (
            <span className="text-xs text-muted-foreground">{t('llmActivateNeedsKey')}</span>
          )}
        </div>
      )}
    </div>
  );
}
