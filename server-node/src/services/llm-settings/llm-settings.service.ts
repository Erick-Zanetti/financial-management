import { AppError } from '../../middlewares/error-handler.middleware';
import { logger } from '../../config/logger.config';
import { LlmClient } from '../llm/llm.types';
import { maskSecret, MissingApiKeyError } from '../llm/llm-errors';
import {
  createLlm,
  isProviderId,
  LLM_TASKS,
  LlmTaskId,
  PROVIDER_REGISTRY,
  ProviderEntry,
  ProviderId,
} from '../llm/provider-registry';
import { openSecret, sealSecret } from './settings-crypto';
import { readSettingsKey } from './settings-key';
import {
  buildLlmSettingsView,
  effectiveActive,
  effectiveModel,
} from './llm-settings.view';
import {
  LlmEnv,
  LlmSettingsStore,
  LlmSettingsView,
  StoredLlmSettings,
} from './llm-settings.types';
import { mongoLlmSettingsStore } from './llm-settings.store';
import { PING_REQUEST } from './connection-ping';

export interface LlmSettingsDeps {
  store: LlmSettingsStore;
  env: () => LlmEnv;
  settingsKey: () => Buffer | null;
  createClient: (provider: ProviderId, apiKey: string) => LlmClient;
}

/** What a call needs: the provider, the model of its task and a ready client. */
export interface ResolvedLlm {
  provider: ProviderEntry;
  model: string;
  client: LlmClient;
}

export interface ConnectionTestResult {
  ok: boolean;
  provider: ProviderId;
  model: string;
  costUsd?: number | null;
  error?: string;
}

export function providerEntryOf(id: string): ProviderEntry {
  if (!isProviderId(id)) {
    throw new AppError(404, `Provedor desconhecido: ${id}`);
  }
  return PROVIDER_REGISTRY[id];
}

export class LlmSettingsService {
  constructor(private readonly deps: LlmSettingsDeps) {}

  private async buildView(stored?: StoredLlmSettings): Promise<LlmSettingsView> {
    return buildLlmSettingsView(
      stored ?? (await this.deps.store.read()),
      this.deps.env(),
      this.deps.settingsKey() !== null,
    );
  }

  view(): Promise<LlmSettingsView> {
    return this.buildView();
  }

  async setActive(id: string): Promise<LlmSettingsView> {
    const entry = providerEntryOf(id);
    const current = await this.buildView();
    const target = current.providers.find((p) => p.id === entry.id);
    if (!target?.ready) {
      throw new AppError(
        400,
        `Sem chave para ${entry.label}: salve a chave antes de ativar.`,
      );
    }
    await this.deps.store.setActive(entry.id);
    return this.buildView();
  }

  async updateModels(
    id: string,
    models: Partial<Record<LlmTaskId, string | null>>,
  ): Promise<LlmSettingsView> {
    const entry = providerEntryOf(id);
    await this.deps.store.updateModels(entry.id, models);
    return this.buildView();
  }

  async setKey(
    id: string,
    value: string,
  ): Promise<{ configured: true; last4: string; updatedAt: string }> {
    const entry = providerEntryOf(id);
    const settingsKey = this.deps.settingsKey();
    if (!settingsKey) {
      throw new AppError(
        503,
        'Salvar chaves está desligado: defina SETTINGS_KEY no ambiente da API.',
      );
    }
    const updatedAt = new Date();
    const last4 = value.slice(-4);
    await this.deps.store.saveSecret(entry.id, {
      ...sealSecret(settingsKey, entry.secretName, value),
      last4,
      updatedAt,
    });
    return { configured: true, last4, updatedAt: updatedAt.toISOString() };
  }

  async deleteKey(id: string): Promise<{ deleted: boolean }> {
    const entry = providerEntryOf(id);
    return { deleted: await this.deps.store.deleteSecret(entry.id) };
  }

  /** The saved key (sealed, else plaintext legacy), then the env's. */
  private apiKeyOf(stored: StoredLlmSettings, entry: ProviderEntry): string {
    const settingsKey = this.deps.settingsKey();
    const sealed = stored.secrets[entry.id];
    if (sealed && settingsKey) {
      try {
        return openSecret(settingsKey, entry.secretName, sealed);
      } catch {
        throw new AppError(
          500,
          `A chave salva do ${entry.label} não abre com este SETTINGS_KEY: salve de novo na tela de Configurações.`,
        );
      }
    }
    const plain =
      stored.legacySecrets[entry.id] || this.deps.env()[entry.secretName];
    if (plain) return plain;
    throw new MissingApiKeyError(entry.label);
  }

  /** The active provider's client and model for a task, read now (next call sees changes). */
  async clientFor(task: LlmTaskId): Promise<ResolvedLlm> {
    const stored = await this.deps.store.read();
    const entry = PROVIDER_REGISTRY[effectiveActive(stored, this.deps.env()).value];
    const apiKey = this.apiKeyOf(stored, entry);
    return {
      provider: entry,
      model: effectiveModel(stored, entry.id, task).value,
      client: this.deps.createClient(entry.id, apiKey),
    };
  }

  /** A tiny JSON call with that provider's own profile, active or not. */
  async testProvider(id: string): Promise<ConnectionTestResult> {
    const entry = providerEntryOf(id);
    const stored = await this.deps.store.read();
    const task = LLM_TASKS[0];
    const model = effectiveModel(stored, entry.id, task).value;
    let apiKey = '';
    try {
      apiKey = this.apiKeyOf(stored, entry);
      const client = this.deps.createClient(entry.id, apiKey);
      const { costUsd } = await client.completeJson({ ...PING_REQUEST, model });
      return { ok: true, provider: entry.id, model, costUsd };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const error = maskSecret(message, apiKey);
      logger.warn('LLM connection test failed', { provider: entry.id, error });
      return { ok: false, provider: entry.id, model, error };
    }
  }
}

export const llmSettingsService = new LlmSettingsService({
  store: mongoLlmSettingsStore,
  env: () => process.env,
  settingsKey: () => readSettingsKey(),
  createClient: createLlm,
});
