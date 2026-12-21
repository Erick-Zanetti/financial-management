import { describe, it, expect, vi, beforeEach } from 'vitest';
import { randomBytes } from 'node:crypto';

let doc: Record<string, unknown> | null = null;
const updateOne = vi.fn(async (_filter: unknown, update: MongoUpdate) => {
  doc = applyUpdate(doc ?? {}, update);
  return { acknowledged: true };
});
vi.mock('../../models/system-config.model', () => ({
  SystemConfig: {
    collection: {
      findOne: async () => (doc ? structuredClone(doc) : null),
      updateOne: (f: unknown, u: MongoUpdate) => updateOne(f, u),
    },
  },
}));
vi.mock('../../config/logger.config', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { migrateLlmSettings, planLlmSettingsMigration } from '../llm-settings.migration';
import { LlmSettingsService } from '../../services/llm-settings/llm-settings.service';
import { mongoLlmSettingsStore } from '../../services/llm-settings/llm-settings.store';
import { logger } from '../../config/logger.config';

type MongoUpdate = { $set?: Record<string, unknown>; $unset?: Record<string, unknown> };

/** Applies $set/$unset with dotted paths, as Mongo does. */
function applyUpdate(source: Record<string, unknown>, update: MongoUpdate): Record<string, unknown> {
  const out = structuredClone(source);
  for (const [path, value] of Object.entries(update.$set ?? {})) {
    const keys = path.split('.');
    let node = out as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) {
      node[k] = (node[k] as Record<string, unknown>) ?? {};
      node = node[k] as Record<string, unknown>;
    }
    node[keys.at(-1)!] = value;
  }
  for (const path of Object.keys(update.$unset ?? {})) {
    const keys = path.split('.');
    let node = out as Record<string, unknown> | undefined;
    for (const k of keys.slice(0, -1)) node = node?.[k] as Record<string, unknown> | undefined;
    if (node) delete node[keys.at(-1)!];
  }
  return out;
}

const TOKEN = 'sk-or-v1-0123456789abcdef0123456789abcdef0123456789abcdef01234567beef';
const PROMPT = 'p'.repeat(1158);

/** The live production document before the change. */
const production = () => ({
  _id: 'cfg',
  aiIntegrationEnabled: true,
  openRouterToken: TOKEN,
  aiCustomPrompt: PROMPT,
  aiModel: 'anthropic/claude-sonnet-5.5',
  aiOutputLanguage: 'pt',
  agentModel: 'anthropic/claude-sonnet-5.5',
  __v: 0,
});

const serviceWith = (settingsKey: Buffer | null) =>
  new LlmSettingsService({
    store: mongoLlmSettingsStore,
    env: () => ({}),
    settingsKey: () => settingsKey,
    createClient: vi.fn().mockReturnValue({}),
  });

beforeEach(() => {
  vi.clearAllMocks();
  doc = null;
});

describe('migrateLlmSettings com o documento de produção', () => {
  it('com SETTINGS_KEY: modelos no perfil openrouter, ativo openrouter, token cifrado e campos antigos removidos', async () => {
    const key = randomBytes(32);
    doc = production();
    await migrateLlmSettings(key);

    expect(doc).toMatchObject({
      aiIntegrationEnabled: true,
      aiCustomPrompt: PROMPT,
      aiOutputLanguage: 'pt',
      activeProvider: 'openrouter',
      providerProfiles: {
        openrouter: {
          models: { classification: 'anthropic/claude-sonnet-5.5', agent: 'anthropic/claude-sonnet-5.5' },
        },
      },
      providerSecrets: { openrouter: { last4: 'beef' } },
    });
    expect(doc).not.toHaveProperty('openRouterToken');
    expect(doc).not.toHaveProperty('aiModel');
    expect(doc).not.toHaveProperty('agentModel');
    expect(JSON.stringify(doc)).not.toContain(TOKEN);

    const service = serviceWith(key);
    const view = await service.view();
    expect(view.active).toEqual({ value: 'openrouter', source: 'db' });
    expect(view.providers[1].models).toEqual({
      classification: { value: 'anthropic/claude-sonnet-5.5', source: 'db' },
      agent: { value: 'anthropic/claude-sonnet-5.5', source: 'db' },
    });
    expect(view.providers[1].key).toMatchObject({ configured: true, source: 'db', last4: 'beef' });

    const llm = await service.clientFor('agent');
    expect(llm.provider.id).toBe('openrouter');
    expect(llm.model).toBe('anthropic/claude-sonnet-5.5');
  });

  it('é idempotente: a segunda rodada não muda nada', async () => {
    const key = randomBytes(32);
    doc = production();
    await migrateLlmSettings(key);
    const after = structuredClone(doc);
    updateOne.mockClear();
    await migrateLlmSettings(key);
    expect(updateOne).not.toHaveBeenCalled();
    expect(doc).toEqual(after);
  });

  it('sem SETTINGS_KEY: move os modelos, mantém o token em texto puro e avisa', async () => {
    doc = production();
    await migrateLlmSettings(null);
    expect(doc).toMatchObject({ openRouterToken: TOKEN, activeProvider: 'openrouter' });
    expect(doc).not.toHaveProperty('aiModel');
    expect(doc).not.toHaveProperty('providerSecrets');
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('SETTINGS_KEY'));

    const llm = await serviceWith(null).clientFor('classification');
    expect(llm.model).toBe('anthropic/claude-sonnet-5.5');

    // Later, with the env set, the next startup encrypts it.
    const key = randomBytes(32);
    await migrateLlmSettings(key);
    expect(doc).not.toHaveProperty('openRouterToken');
    expect(doc).toHaveProperty('providerSecrets.openrouter.last4', 'beef');
  });
});

describe('planLlmSettingsMigration', () => {
  it('documento novo, sem campos antigos: nada a fazer', () => {
    expect(planLlmSettingsMigration({ aiIntegrationEnabled: false }, randomBytes(32))).toBeNull();
    expect(planLlmSettingsMigration(null, null)).toBeNull();
  });

  it('modelos vazios só saem; não viram perfil', () => {
    const plan = planLlmSettingsMigration({ aiModel: '', agentModel: '', openRouterToken: '' }, null);
    expect(plan).toEqual({
      $set: { activeProvider: 'openrouter' },
      $unset: { aiModel: '', agentModel: '', openRouterToken: '' },
    });
  });

  it('não sobrescreve modelo, ativo ou segredo que já existem', () => {
    const plan = planLlmSettingsMigration(
      {
        activeProvider: 'anthropic',
        aiModel: 'old/model',
        providerProfiles: { openrouter: { models: { classification: 'new/model' } } },
        providerSecrets: { openrouter: { last4: 'xxxx' } },
        openRouterToken: TOKEN,
      },
      randomBytes(32),
    );
    expect(plan).toEqual({ $unset: { aiModel: '', openRouterToken: '' } });
  });
});
