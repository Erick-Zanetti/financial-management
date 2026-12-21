import { SystemConfig } from '../models/system-config.model';
import { logger } from '../config/logger.config';
import {
  LlmTaskId,
  PROVIDER_IDS,
  PROVIDER_REGISTRY,
  ProviderId,
} from '../services/llm/provider-registry';
import { sealSecret } from '../services/llm-settings/settings-crypto';
import { readSettingsKey } from '../services/llm-settings/settings-key';
import { LLM_SETTINGS_FIELDS } from '../services/llm-settings/llm-settings.store';

/** The provider every setting from before provider profiles belonged to. */
const LEGACY_PROVIDER: ProviderId = 'openrouter';

/** Top-level model fields from before profiles, and the task each one became. */
const LEGACY_MODEL_FIELDS: Readonly<Record<string, LlmTaskId>> = {
  aiModel: 'classification',
  agentModel: 'agent',
};

type RawConfig = Record<string, unknown> | null;

export interface MigrationPlan {
  $set?: Record<string, unknown>;
  $unset?: Record<string, ''>;
}

function nested(raw: RawConfig, ...path: string[]): unknown {
  return path.reduce<unknown>(
    (node, key) =>
      node && typeof node === 'object'
        ? (node as Record<string, unknown>)[key]
        : undefined,
    raw,
  );
}

const nonEmpty = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

function planModels(raw: RawConfig) {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ''> = {};
  for (const [field, task] of Object.entries(LEGACY_MODEL_FIELDS)) {
    if (!raw || !(field in raw)) continue;
    unset[field] = '';
    const value = raw[field];
    const saved = nested(raw, LLM_SETTINGS_FIELDS.profiles, LEGACY_PROVIDER, 'models', task);
    if (nonEmpty(value) && saved === undefined) {
      set[`${LLM_SETTINGS_FIELDS.profiles}.${LEGACY_PROVIDER}.models.${task}`] =
        value.trim();
    }
  }
  return { set, unset };
}

/** Plaintext keys: sealed when SETTINGS_KEY is set; empty ones just go. */
function planSecrets(raw: RawConfig, settingsKey: Buffer | null) {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ''> = {};
  for (const id of PROVIDER_IDS) {
    const entry = PROVIDER_REGISTRY[id];
    const field = entry.legacySecretField;
    if (!field || !raw || !(field in raw)) continue;
    const value = raw[field];
    if (!nonEmpty(value)) {
      unset[field] = '';
      continue;
    }
    if (!settingsKey) continue;
    unset[field] = '';
    if (nested(raw, LLM_SETTINGS_FIELDS.secrets, id) === undefined) {
      set[`${LLM_SETTINGS_FIELDS.secrets}.${id}`] = {
        ...sealSecret(settingsKey, entry.secretName, value),
        last4: value.slice(-4),
        updatedAt: new Date(),
      };
    }
  }
  return { set, unset };
}

/**
 * The update that moves the settings from before provider profiles into the
 * openrouter profile, or null when there is nothing left to move.
 */
export function planLlmSettingsMigration(
  raw: RawConfig,
  settingsKey: Buffer | null,
): MigrationPlan | null {
  const models = planModels(raw);
  const secrets = planSecrets(raw, settingsKey);
  const hadLegacy = Object.keys(models.unset).length > 0 || Object.keys(secrets.unset).length > 0;
  const needsActive =
    hadLegacy && !nonEmpty(raw?.[LLM_SETTINGS_FIELDS.active]);
  const $set = {
    ...(needsActive ? { [LLM_SETTINGS_FIELDS.active]: LEGACY_PROVIDER } : {}),
    ...models.set,
    ...secrets.set,
  };
  const $unset = { ...models.unset, ...secrets.unset };
  if (Object.keys($set).length === 0 && Object.keys($unset).length === 0) {
    return null;
  }
  return {
    ...(Object.keys($set).length > 0 ? { $set } : {}),
    ...(Object.keys($unset).length > 0 ? { $unset } : {}),
  };
}

export async function migrateLlmSettings(
  settingsKey: Buffer | null = readSettingsKey(),
): Promise<void> {
  const raw = (await SystemConfig.collection.findOne({})) as RawConfig;
  const plan = planLlmSettingsMigration(raw, settingsKey);
  if (plan) {
    await SystemConfig.collection.updateOne({}, plan);
    logger.info(
      `Moved LLM settings into provider profiles: ${[
        ...Object.keys(plan.$set ?? {}),
        ...Object.keys(plan.$unset ?? {}).map((k) => `-${k}`),
      ].join(', ')}`,
    );
  }
  const stillPlain = PROVIDER_IDS.filter((id) => {
    const field = PROVIDER_REGISTRY[id].legacySecretField;
    return field && nonEmpty(raw?.[field]) && !settingsKey;
  });
  if (stillPlain.length > 0) {
    logger.warn(
      `SETTINGS_KEY is not set: the ${stillPlain.join(', ')} key stays in plaintext and read-only until it is set`,
    );
  }
}
