'use client';

import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useSettings } from '@/providers/settings-provider';
import { useLlmSettings } from '@/hooks/use-llm-settings';
import { LlmProviderCard } from './llm-provider-card';
import { LlmProviderKey } from './llm-provider-key';
import { LlmProviderModels } from './llm-provider-models';
import { LlmProviderTest } from './llm-provider-test';

/**
 * The provider section of the settings page: the active provider on top, then
 * one tab per provider (the active one first) with its key, models and test.
 * Activating a provider only moves the pointer; every profile stays saved.
 */
export function LlmProviderSettings() {
  const { t } = useSettings();
  const { data: view, isError } = useLlmSettings();

  if (isError) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-destructive">{t('llmLoadFailed')}</CardContent>
      </Card>
    );
  }
  if (!view) return null;

  const activeId = view.active.value;
  const active = view.providers.find((p) => p.id === activeId);

  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold">{t('llmProviderTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('llmActiveProvider')}</p>
        </div>
        {active && !active.ready && (
          <p className="text-xs text-destructive">
            {t('llmActiveMissingKey').replace('{provider}', active.label)}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {view.providers.map((provider) => (
            <LlmProviderCard key={provider.id} provider={provider} activeId={activeId} />
          ))}
        </div>

        <Tabs defaultValue={activeId}>
          <TabsList>
            {view.providers.map((provider) => (
              <TabsTrigger key={provider.id} value={provider.id}>
                {provider.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {view.providers.map((provider) => (
            <TabsContent key={provider.id} value={provider.id} className="space-y-4 pt-2">
              <LlmProviderKey provider={provider} secretsEnabled={view.secretsEnabled} />
              <Separator />
              <LlmProviderModels
                key={JSON.stringify(provider.models)}
                provider={provider}
                tasks={view.tasks}
              />
              <Separator />
              <LlmProviderTest providerId={provider.id} />
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
}
