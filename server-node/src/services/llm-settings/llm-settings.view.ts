import {
  DEFAULT_PROVIDER,
  isProviderId,
  LLM_TASKS,
  LlmTaskId,
  MODEL_ID_PATTERN,
  PROVIDER_IDS,
  PROVIDER_REGISTRY,
  ProviderEntry,
  ProviderId,
  TASK_LABELS,
} from '../llm/provider-registry';
import {
  KeyView,
  LlmEnv,
  LlmSettingsView,
  ProviderView,
  Sourced,
  StoredLlmSettings,
} from './llm-settings.types';

const ACTIVE_ENV = 'LLM_PROVIDER';

/** Database → env → code default. */
export function effectiveActive(
  stored: StoredLlmSettings,
  env: LlmEnv,
): Sourced<ProviderId> {
  if (isProviderId(stored.activeProvider)) {
    return { value: stored.activeProvider, source: 'db' };
  }
  const fromEnv = env[ACTIVE_ENV];
  if (isProviderId(fromEnv)) return { value: fromEnv, source: 'env' };
  return { value: DEFAULT_PROVIDER, source: 'default' };
}

/** Database → code default; the env never named models in this app. */
export function effectiveModel(
  stored: StoredLlmSettings,
  provider: ProviderId,
  task: LlmTaskId,
): Sourced<string> {
  const saved = stored.profiles[provider]?.models?.[task];
  if (typeof saved === 'string' && MODEL_ID_PATTERN.test(saved)) {
    return { value: saved, source: 'db' };
  }
  return { value: PROVIDER_REGISTRY[provider].defaults[task], source: 'default' };
}

function keyView(
  stored: StoredLlmSettings,
  env: LlmEnv,
  secretsEnabled: boolean,
  entry: ProviderEntry,
): KeyView {
  const sealed = secretsEnabled ? stored.secrets[entry.id] : undefined;
  if (sealed) {
    return {
      configured: true,
      source: 'db',
      last4: sealed.last4,
      updatedAt: new Date(sealed.updatedAt).toISOString(),
    };
  }
  const plain = stored.legacySecrets[entry.id] || env[entry.secretName];
  if (!plain) {
    return { configured: false, source: null, last4: null, updatedAt: null };
  }
  return {
    configured: true,
    source: stored.legacySecrets[entry.id] ? 'db' : 'env',
    last4: plain.slice(-4),
    updatedAt: null,
  };
}

function providerView(
  stored: StoredLlmSettings,
  env: LlmEnv,
  secretsEnabled: boolean,
  entry: ProviderEntry,
): ProviderView {
  const key = keyView(stored, env, secretsEnabled, entry);
  const models = Object.fromEntries(
    LLM_TASKS.map((task) => [task, effectiveModel(stored, entry.id, task)]),
  ) as Record<LlmTaskId, Sourced<string>>;
  return {
    id: entry.id,
    label: entry.label,
    ready: key.configured,
    key,
    models,
    defaults: { ...entry.defaults },
    suggestions: [...entry.suggestions],
  };
}

export function buildLlmSettingsView(
  stored: StoredLlmSettings,
  env: LlmEnv,
  secretsEnabled: boolean,
): LlmSettingsView {
  return {
    active: effectiveActive(stored, env),
    secretsEnabled,
    tasks: LLM_TASKS.map((id) => ({ id, label: TASK_LABELS[id] })),
    providers: PROVIDER_IDS.map((id) =>
      providerView(stored, env, secretsEnabled, PROVIDER_REGISTRY[id]),
    ),
  };
}
