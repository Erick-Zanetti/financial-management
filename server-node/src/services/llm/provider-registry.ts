import { LlmClient } from './llm.types';
import { createAnthropicLlm } from './anthropic/anthropic.client';
import { createOpenRouterLlm } from './openrouter/openrouter.client';

/** Each job of the app with a model of its own; the first one is used by the connection test. */
export const LLM_TASKS = ['classification', 'agent'] as const;
export type LlmTaskId = (typeof LLM_TASKS)[number];

export const TASK_LABELS: Readonly<Record<LlmTaskId, string>> = {
  classification: 'Classificação de fatura',
  agent: 'Assistente (chat)',
};

export const PROVIDER_IDS = ['anthropic', 'openrouter'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

/** A model id as the providers take it: no spaces, 1 to 100 characters. */
export const MODEL_ID_PATTERN = /^\S{1,100}$/;

/** The active provider when neither the database nor the env names one. */
export const DEFAULT_PROVIDER: ProviderId = 'openrouter';

export interface ProviderEntry {
  readonly id: ProviderId;
  readonly label: string;
  /** The key's name: the env fallback and the encryption's associated data. */
  readonly secretName: string;
  /** A plaintext key field of the config document that is read until it is migrated. */
  readonly legacySecretField?: string;
  /** The last step of the model precedence (database → these). */
  readonly defaults: Readonly<Record<LlmTaskId, string>>;
  readonly suggestions: readonly string[];
  readonly create: (apiKey: string) => LlmClient;
}

export const PROVIDER_REGISTRY: Readonly<Record<ProviderId, ProviderEntry>> = {
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    secretName: 'ANTHROPIC_API_KEY',
    defaults: {
      classification: 'claude-sonnet-5-5',
      agent: 'claude-sonnet-5-5',
    },
    suggestions: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
    create: createAnthropicLlm,
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    secretName: 'OPENROUTER_API_KEY',
    legacySecretField: 'openRouterToken',
    defaults: {
      classification: 'anthropic/claude-sonnet-5.5',
      agent: 'anthropic/claude-sonnet-5.5',
    },
    suggestions: [
      'anthropic/claude-sonnet-5.5',
      'anthropic/claude-sonnet-4.5',
      'google/gemini-2.5-flash',
    ],
    create: createOpenRouterLlm,
  },
};

export const isProviderId = (value: unknown): value is ProviderId =>
  typeof value === 'string' &&
  (PROVIDER_IDS as readonly string[]).includes(value);

export const isTaskId = (value: unknown): value is LlmTaskId =>
  typeof value === 'string' && (LLM_TASKS as readonly string[]).includes(value);

export function createLlm(provider: ProviderId, apiKey: string): LlmClient {
  return PROVIDER_REGISTRY[provider].create(apiKey);
}
