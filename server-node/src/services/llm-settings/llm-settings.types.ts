import { SealedSecret } from './settings-crypto';
import { LlmTaskId, ProviderId } from '../llm/provider-registry';

export interface StoredSecret extends SealedSecret {
  last4: string;
  updatedAt: Date;
}

/**
 * What the config document holds about LLM providers. Ids come from the
 * database as plain strings; readers check them against the registry.
 */
export interface StoredLlmSettings {
  activeProvider?: string;
  profiles: Partial<Record<string, { models: Partial<Record<string, string>> }>>;
  secrets: Partial<Record<string, StoredSecret>>;
  /** Plaintext keys from before encryption, by provider, until migrated. */
  legacySecrets: Partial<Record<string, string>>;
}

export interface LlmSettingsStore {
  read(): Promise<StoredLlmSettings>;
  setActive(provider: ProviderId): Promise<void>;
  /** A string saves the model of a task; null clears it back to the default. */
  updateModels(
    provider: ProviderId,
    patch: Partial<Record<LlmTaskId, string | null>>,
  ): Promise<void>;
  /** Saves the sealed key and drops the provider's plaintext one. */
  saveSecret(provider: ProviderId, secret: StoredSecret): Promise<void>;
  /** Drops the sealed and the plaintext key; true when there was one. */
  deleteSecret(provider: ProviderId): Promise<boolean>;
}

/** The env values the settings fall back to (process.env in production). */
export type LlmEnv = Readonly<Record<string, string | undefined>>;

export type SettingSource = 'db' | 'env' | 'default';

export interface Sourced<T> {
  value: T;
  source: SettingSource;
}

export interface KeyView {
  configured: boolean;
  source: 'db' | 'env' | null;
  last4: string | null;
  updatedAt: string | null;
}

export interface ProviderView {
  id: ProviderId;
  label: string;
  ready: boolean;
  key: KeyView;
  models: Record<LlmTaskId, Sourced<string>>;
  defaults: Record<LlmTaskId, string>;
  suggestions: string[];
}

/** GET /llm-settings: effective values with their source, never a key's value. */
export interface LlmSettingsView {
  active: Sourced<ProviderId>;
  /** False without SETTINGS_KEY: keys can only come from the env (or the legacy field). */
  secretsEnabled: boolean;
  tasks: Array<{ id: LlmTaskId; label: string }>;
  providers: ProviderView[];
}
