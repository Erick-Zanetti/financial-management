export type SettingSource = 'db' | 'env' | 'default';

export interface Sourced<T> {
  value: T;
  source: SettingSource;
}

export interface LlmKeyView {
  configured: boolean;
  source: 'db' | 'env' | null;
  last4: string | null;
  updatedAt: string | null;
}

export interface LlmProviderView {
  id: string;
  label: string;
  ready: boolean;
  key: LlmKeyView;
  models: Record<string, Sourced<string>>;
  defaults: Record<string, string>;
  suggestions: string[];
}

export interface LlmTask {
  id: string;
  label: string;
}

export interface LlmSettingsView {
  active: Sourced<string>;
  secretsEnabled: boolean;
  tasks: LlmTask[];
  providers: LlmProviderView[];
}

export interface LlmKeySaved {
  configured: boolean;
  last4: string;
  updatedAt: string;
}

export interface LlmConnectionTest {
  ok: boolean;
  provider: string;
  model: string;
  costUsd?: number | null;
  error?: string;
}

/** A string saves the task's model; null clears it back to the default. */
export type LlmModelsPatch = Record<string, string | null>;
