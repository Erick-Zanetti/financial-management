import { LlmModelsPatch, LlmProviderView, LlmTask } from '@/types/llm-settings';

export type ProviderStatus = 'active' | 'ready' | 'missingKey';

const MODEL_ID = /^\S{1,100}$/;
const API_KEY = /^[\x21-\x7E]{8,500}$/;

export function providerStatus(provider: LlmProviderView, activeId: string): ProviderStatus {
  if (provider.id === activeId) return 'active';
  return provider.ready ? 'ready' : 'missingKey';
}

/** The model fields: only what was saved here; the rest shows the effective value as placeholder. */
export function initialModelForm(provider: LlmProviderView, tasks: LlmTask[]): Record<string, string> {
  return Object.fromEntries(
    tasks.map((task) => {
      const model = provider.models[task.id];
      return [task.id, model?.source === 'db' ? model.value : ''];
    }),
  );
}

/** What changed in the form: new values are saved, cleared saved values go back to the default. */
export function modelsPatch(
  provider: LlmProviderView,
  tasks: LlmTask[],
  form: Record<string, string>,
): LlmModelsPatch {
  return Object.fromEntries(
    tasks.flatMap((task): Array<[string, string | null]> => {
      const value = (form[task.id] ?? '').trim();
      const model = provider.models[task.id];
      const saved = model?.source === 'db' ? model.value : null;
      if (value === '') return saved === null ? [] : [[task.id, null]];
      return value === saved ? [] : [[task.id, value]];
    }),
  );
}

export function invalidModelTasks(form: Record<string, string>): string[] {
  return Object.entries(form)
    .filter(([, value]) => value.trim() !== '' && !MODEL_ID.test(value.trim()))
    .map(([task]) => task);
}

export function isValidApiKey(value: string): boolean {
  return API_KEY.test(value.trim());
}

export function formatCostUsd(costUsd: number | null | undefined): string | null {
  if (costUsd === null || costUsd === undefined) return null;
  return `US$ ${Number(costUsd.toPrecision(3))}`;
}
