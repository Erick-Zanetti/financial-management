import { SystemConfig } from '../../models/system-config.model';
import { PROVIDER_IDS, PROVIDER_REGISTRY } from '../llm/provider-registry';
import { LlmSettingsStore, StoredLlmSettings } from './llm-settings.types';

/**
 * The LLM settings live in the single system-config document, read and
 * written through the native collection: the Mongoose schema only knows the
 * app's own AI fields.
 */
export const LLM_SETTINGS_FIELDS = {
  active: 'activeProvider',
  profiles: 'providerProfiles',
  secrets: 'providerSecrets',
} as const;

const UPSERT = { upsert: true } as const;

type RawConfig = Record<string, unknown> | null;

function objectAt(raw: RawConfig, field: string): Record<string, never> {
  const value = raw?.[field];
  return value && typeof value === 'object' ? (value as Record<string, never>) : {};
}

function legacySecretsOf(raw: RawConfig): StoredLlmSettings['legacySecrets'] {
  return Object.fromEntries(
    PROVIDER_IDS.flatMap((id) => {
      const field = PROVIDER_REGISTRY[id].legacySecretField;
      const value = field ? raw?.[field] : undefined;
      return typeof value === 'string' && value ? [[id, value]] : [];
    }),
  );
}

const readRaw = (): Promise<RawConfig> =>
  SystemConfig.collection.findOne({}) as Promise<RawConfig>;

export const mongoLlmSettingsStore: LlmSettingsStore = {
  async read() {
    const raw = await readRaw();
    const active = raw?.[LLM_SETTINGS_FIELDS.active];
    return {
      ...(typeof active === 'string' ? { activeProvider: active } : {}),
      profiles: objectAt(raw, LLM_SETTINGS_FIELDS.profiles),
      secrets: objectAt(raw, LLM_SETTINGS_FIELDS.secrets),
      legacySecrets: legacySecretsOf(raw),
    };
  },

  async setActive(provider) {
    await SystemConfig.collection.updateOne(
      {},
      { $set: { [LLM_SETTINGS_FIELDS.active]: provider } },
      UPSERT,
    );
  },

  async updateModels(provider, patch) {
    const path = (task: string) =>
      `${LLM_SETTINGS_FIELDS.profiles}.${provider}.models.${task}`;
    const entries = Object.entries(patch);
    if (entries.length === 0) return;
    const $set = Object.fromEntries(
      entries.filter(([, v]) => typeof v === 'string').map(([t, v]) => [path(t), v]),
    );
    const $unset = Object.fromEntries(
      entries.filter(([, v]) => v === null).map(([t]) => [path(t), '']),
    );
    await SystemConfig.collection.updateOne(
      {},
      {
        ...(Object.keys($set).length > 0 ? { $set } : {}),
        ...(Object.keys($unset).length > 0 ? { $unset } : {}),
      },
      UPSERT,
    );
  },

  async saveSecret(provider, secret) {
    const legacy = PROVIDER_REGISTRY[provider].legacySecretField;
    await SystemConfig.collection.updateOne(
      {},
      {
        $set: { [`${LLM_SETTINGS_FIELDS.secrets}.${provider}`]: secret },
        ...(legacy ? { $unset: { [legacy]: '' } } : {}),
      },
      UPSERT,
    );
  },

  async deleteSecret(provider) {
    const raw = await readRaw();
    const legacy = PROVIDER_REGISTRY[provider].legacySecretField;
    const existed = Boolean(
      objectAt(raw, LLM_SETTINGS_FIELDS.secrets)[provider] ||
        (legacy && raw?.[legacy]),
    );
    await SystemConfig.collection.updateOne(
      {},
      {
        $unset: {
          [`${LLM_SETTINGS_FIELDS.secrets}.${provider}`]: '',
          ...(legacy ? { [legacy]: '' } : {}),
        },
      },
    );
    return existed;
  },
};
