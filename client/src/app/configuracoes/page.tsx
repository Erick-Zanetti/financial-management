'use client';

import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  FloatingSelect,
  FloatingSelectTrigger,
  FloatingSelectValue,
  FloatingSelectContent,
  FloatingSelectItem,
} from '@/components/ui/floating-select';
import { FloatingTextarea } from '@/components/ui/floating-textarea';
import { useSettings } from '@/providers/settings-provider';
import { Language } from '@/lib/translations';
import { useSystemConfig, useUpdateSystemConfig } from '@/hooks/use-system-config';
import { useLlmSettings } from '@/hooks/use-llm-settings';
import { LlmProviderSettings } from '@/components/settings/llm-provider-settings';

export default function ConfiguracoesPage() {
  const { language, currency, setLanguage, setCurrency, t } = useSettings();
  const { theme, setTheme } = useTheme();

  const { data: systemConfig } = useSystemConfig();
  const updateConfigMutation = useUpdateSystemConfig();
  const { data: llmSettings } = useLlmSettings();

  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiCustomPrompt, setAiCustomPrompt] = useState('');
  const [aiOutputLanguage, setAiOutputLanguage] = useState('pt');

  // Re-sync the form whenever the query hands over a new config object (first load and
  // refetch after saving), adjusting state during render instead of in an effect:
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  const [syncedConfig, setSyncedConfig] = useState<typeof systemConfig>(undefined);
  if (systemConfig && systemConfig !== syncedConfig) {
    setSyncedConfig(systemConfig);
    setAiEnabled(systemConfig.aiIntegrationEnabled);
    setAiCustomPrompt(systemConfig.aiCustomPrompt);
    setAiOutputLanguage(systemConfig.aiOutputLanguage);
  }

  const activeProvider = llmSettings?.providers.find((p) => p.id === llmSettings.active.value);

  const handleSaveAiConfig = async () => {
    if (aiEnabled && activeProvider && !activeProvider.ready) {
      toast.error(t('aiActiveProviderKeyRequired').replace('{provider}', activeProvider.label));
      return;
    }

    try {
      await updateConfigMutation.mutateAsync({
        aiIntegrationEnabled: aiEnabled,
        aiCustomPrompt,
        aiOutputLanguage,
      });
      toast.success(t('aiConfigSaved'));
    } catch {
      toast.error(t('aiConfigSaveFailed'));
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-8 px-4">
      <div className="space-y-4">
        <Card>
          <CardContent className="pt-6 space-y-4">
            <FloatingSelect value={language} onValueChange={(v) => setLanguage(v as Language)}>
              <FloatingSelectTrigger label={t('language')}>
                <FloatingSelectValue />
              </FloatingSelectTrigger>
              <FloatingSelectContent>
                <FloatingSelectItem value="pt">{t('portuguese')}</FloatingSelectItem>
                <FloatingSelectItem value="en">{t('english')}</FloatingSelectItem>
              </FloatingSelectContent>
            </FloatingSelect>

            <FloatingSelect value={currency} onValueChange={(v) => setCurrency(v as 'BRL' | 'USD')}>
              <FloatingSelectTrigger label={t('currency')}>
                <FloatingSelectValue />
              </FloatingSelectTrigger>
              <FloatingSelectContent>
                <FloatingSelectItem value="BRL">R$ — BRL</FloatingSelectItem>
                <FloatingSelectItem value="USD">$ — USD</FloatingSelectItem>
              </FloatingSelectContent>
            </FloatingSelect>

            <div className="relative">
              <Button
                variant="outline"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="h-12 w-full justify-start pt-5 pb-1 gap-2"
              >
                <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
                <span className="ml-4">{t('toggleTheme')}</span>
              </Button>
              <span className="absolute left-3 top-2.5 text-xs text-muted-foreground pointer-events-none">
                {t('theme')}
              </span>
            </div>
          </CardContent>
        </Card>

        <LlmProviderSettings />

        <Card>
          <CardContent className="pt-6 space-y-4">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={aiEnabled}
                onChange={(e) => setAiEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
              />
              <span className="text-sm">{t('aiIntegrationEnabled')}</span>
            </label>

            {aiEnabled && (
              <>
                <FloatingSelect value={aiOutputLanguage} onValueChange={setAiOutputLanguage}>
                  <FloatingSelectTrigger label={t('aiOutputLanguage')}>
                    <FloatingSelectValue />
                  </FloatingSelectTrigger>
                  <FloatingSelectContent>
                    <FloatingSelectItem value="pt">{t('portuguese')}</FloatingSelectItem>
                    <FloatingSelectItem value="en">{t('english')}</FloatingSelectItem>
                  </FloatingSelectContent>
                </FloatingSelect>

                <div className="relative">
                  <FloatingTextarea
                    label={t('aiCustomPrompt')}
                    maxLength={5000}
                    value={aiCustomPrompt}
                    onChange={(e) => setAiCustomPrompt(e.target.value)}
                    placeholder={t('aiCustomPromptPlaceholder')}
                    className="min-h-[200px]"
                  />
                  <div className="text-xs text-muted-foreground text-right mt-1">
                    {aiCustomPrompt.length}/5000
                  </div>
                </div>
              </>
            )}

            <Button
              onClick={handleSaveAiConfig}
              disabled={updateConfigMutation.isPending}
              className="w-full"
            >
              {updateConfigMutation.isPending ? t('saving') : t('save')}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
