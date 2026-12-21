'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FloatingInput } from '@/components/ui/floating-input';
import { useSettings } from '@/providers/settings-provider';
import { useDeleteProviderKey, useSetProviderKey } from '@/hooks/use-llm-settings';
import { isValidApiKey } from '@/lib/llm-settings';
import { LlmProviderView } from '@/types/llm-settings';
import { errorDetail, sourceKey } from './llm-source';

interface LlmProviderKeyProps {
  provider: LlmProviderView;
  secretsEnabled: boolean;
}

/** The provider's key: …last4 and origin, a field to paste a new one, and remove. */
export function LlmProviderKey({ provider, secretsEnabled }: LlmProviderKeyProps) {
  const { t } = useSettings();
  const [value, setValue] = useState('');
  const saveKey = useSetProviderKey();
  const deleteKey = useDeleteProviderKey();
  const { key } = provider;

  const handleSave = async () => {
    if (!isValidApiKey(value)) {
      toast.error(t('llmKeyInvalid'));
      return;
    }
    try {
      await saveKey.mutateAsync({ id: provider.id, value: value.trim() });
      setValue('');
      toast.success(t('llmKeySaved'));
    } catch (error) {
      toast.error(t('llmKeySaveFailed'), { description: errorDetail(error) });
    }
  };

  const handleRemove = async () => {
    try {
      await deleteKey.mutateAsync(provider.id);
      toast.success(t('llmKeyRemoved'));
    } catch (error) {
      toast.error(t('llmKeyRemoveFailed'), { description: errorDetail(error) });
    }
  };

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{t('llmKey')}</h3>
        <span className="text-xs text-muted-foreground">
          {key.configured && key.source
            ? `…${key.last4} · ${t(sourceKey(key.source))}`
            : t('llmKeyNone')}
        </span>
      </div>
      {!secretsEnabled && (
        <p className="text-xs text-muted-foreground">{t('llmSecretsDisabled')}</p>
      )}
      <div className="flex gap-2">
        <div className="flex-1">
          <FloatingInput
            label={t('llmKeyNew')}
            type="password"
            autoComplete="off"
            value={value}
            disabled={!secretsEnabled}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <Button
          className="h-12"
          onClick={handleSave}
          disabled={!secretsEnabled || !value.trim() || saveKey.isPending}
        >
          {t('llmKeySave')}
        </Button>
      </div>
      {key.configured && key.source === 'db' && (
        <Button
          variant="outline"
          size="sm"
          onClick={handleRemove}
          disabled={deleteKey.isPending}
        >
          {t('llmKeyRemove')}
        </Button>
      )}
    </section>
  );
}
