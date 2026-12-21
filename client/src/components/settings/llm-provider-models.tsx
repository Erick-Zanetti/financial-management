'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FloatingInput } from '@/components/ui/floating-input';
import { useSettings } from '@/providers/settings-provider';
import { useUpdateProviderModels } from '@/hooks/use-llm-settings';
import { initialModelForm, invalidModelTasks, modelsPatch } from '@/lib/llm-settings';
import { LlmProviderView, LlmTask } from '@/types/llm-settings';
import { errorDetail, sourceKey } from './llm-source';

interface LlmProviderModelsProps {
  provider: LlmProviderView;
  tasks: LlmTask[];
}

/**
 * One field per task, with the provider's suggestions; an empty field uses the
 * effective value shown as placeholder. Saves only this provider's profile.
 * The parent remounts it (key) when the saved models change.
 */
export function LlmProviderModels({ provider, tasks }: LlmProviderModelsProps) {
  const { t } = useSettings();
  const [form, setForm] = useState(() => initialModelForm(provider, tasks));
  const updateModels = useUpdateProviderModels();
  const listId = `llm-models-${provider.id}`;

  const handleSave = async () => {
    if (invalidModelTasks(form).length > 0) {
      toast.error(t('llmModelInvalid'));
      return;
    }
    const models = modelsPatch(provider, tasks, form);
    if (Object.keys(models).length === 0) return;
    try {
      await updateModels.mutateAsync({ id: provider.id, models });
      toast.success(t('llmModelsSaved'));
    } catch (error) {
      toast.error(t('llmModelsSaveFailed'), { description: errorDetail(error) });
    }
  };

  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-sm font-medium">{t('llmModels')}</h3>
        <p className="text-xs text-muted-foreground">{t('llmModelsHint')}</p>
      </div>
      <datalist id={listId}>
        {provider.suggestions.map((model) => (
          <option key={model} value={model} />
        ))}
      </datalist>
      {tasks.map((task) => {
        const effective = provider.models[task.id];
        return (
          <div key={task.id}>
            <FloatingInput
              label={task.label}
              list={listId}
              autoComplete="off"
              placeholder={effective?.value}
              value={form[task.id] ?? ''}
              onChange={(e) => setForm({ ...form, [task.id]: e.target.value })}
            />
            {effective && (
              <p className="mt-1 px-1 text-xs text-muted-foreground">
                {effective.value} · {t(sourceKey(effective.source))}
              </p>
            )}
          </div>
        );
      })}
      <Button onClick={handleSave} disabled={updateModels.isPending} className="w-full">
        {updateModels.isPending ? t('saving') : t('llmSaveModels')}
      </Button>
    </section>
  );
}
