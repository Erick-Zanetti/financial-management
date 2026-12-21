import { TranslationKey } from '@/lib/translations';
import { SettingSource } from '@/types/llm-settings';

const SOURCE_KEYS: Record<SettingSource, TranslationKey> = {
  db: 'llmSourceDb',
  env: 'llmSourceEnv',
  default: 'llmSourceDefault',
};

/** Where a value comes from, as a translation key ("salvo aqui", "do .env", "padrão"). */
export const sourceKey = (source: SettingSource): TranslationKey => SOURCE_KEYS[source];

/** The server's message of a failed request, shown under the toast title. */
export const errorDetail = (error: unknown): string | undefined =>
  error instanceof Error ? error.message : undefined;
