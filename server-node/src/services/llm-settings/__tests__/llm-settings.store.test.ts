import { describe, it, expect, vi, beforeEach } from 'vitest';

const findOne = vi.fn();
const updateOne = vi.fn();
vi.mock('../../../models/system-config.model', () => ({
  SystemConfig: { collection: { findOne: (...a: unknown[]) => findOne(...a), updateOne: (...a: unknown[]) => updateOne(...a) } },
}));

import { mongoLlmSettingsStore as store } from '../llm-settings.store';

const secret = {
  ciphertext: 'c',
  iv: 'i',
  tag: 't',
  last4: 'ab12',
  updatedAt: new Date('2026-12-21T12:00:00Z'),
};

beforeEach(() => {
  vi.clearAllMocks();
  updateOne.mockResolvedValue({ acknowledged: true });
});

describe('mongoLlmSettingsStore.read', () => {
  it('lê o documento de config: ativo, perfis, segredos e o token antigo', async () => {
    findOne.mockResolvedValue({
      _id: 'x',
      aiIntegrationEnabled: true,
      activeProvider: 'anthropic',
      providerProfiles: { anthropic: { models: { agent: 'claude-opus-5-5' } } },
      providerSecrets: { anthropic: secret },
      openRouterToken: 'sk-or-v1-old',
    });
    expect(await store.read()).toEqual({
      activeProvider: 'anthropic',
      profiles: { anthropic: { models: { agent: 'claude-opus-5-5' } } },
      secrets: { anthropic: secret },
      legacySecrets: { openrouter: 'sk-or-v1-old' },
    });
  });

  it('sem documento ou campos: tudo vazio', async () => {
    findOne.mockResolvedValue(null);
    expect(await store.read()).toEqual({ profiles: {}, secrets: {}, legacySecrets: {} });
  });

  it('token antigo vazio não conta', async () => {
    findOne.mockResolvedValue({ openRouterToken: '' });
    expect((await store.read()).legacySecrets).toEqual({});
  });
});

describe('mongoLlmSettingsStore: escritas', () => {
  it('setActive grava só o ponteiro', async () => {
    await store.setActive('anthropic');
    expect(updateOne).toHaveBeenCalledWith({}, { $set: { activeProvider: 'anthropic' } }, { upsert: true });
  });

  it('updateModels grava strings e limpa nulls no perfil do provedor', async () => {
    await store.updateModels('openrouter', { agent: 'x/y', classification: null });
    expect(updateOne).toHaveBeenCalledWith(
      {},
      {
        $set: { 'providerProfiles.openrouter.models.agent': 'x/y' },
        $unset: { 'providerProfiles.openrouter.models.classification': '' },
      },
      { upsert: true },
    );
  });

  it('updateModels vazio não escreve', async () => {
    await store.updateModels('openrouter', {});
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('saveSecret grava o segredo e apaga o token antigo do provedor', async () => {
    await store.saveSecret('openrouter', secret);
    expect(updateOne).toHaveBeenCalledWith(
      {},
      { $set: { 'providerSecrets.openrouter': secret }, $unset: { openRouterToken: '' } },
      { upsert: true },
    );
  });

  it('saveSecret de provedor sem campo antigo só grava', async () => {
    await store.saveSecret('anthropic', secret);
    expect(updateOne).toHaveBeenCalledWith({}, { $set: { 'providerSecrets.anthropic': secret } }, { upsert: true });
  });

  it('deleteSecret apaga as duas formas e diz se havia', async () => {
    findOne.mockResolvedValueOnce({ openRouterToken: 'sk-old' }).mockResolvedValueOnce({});
    expect(await store.deleteSecret('openrouter')).toBe(true);
    expect(updateOne).toHaveBeenCalledWith({}, { $unset: { 'providerSecrets.openrouter': '', openRouterToken: '' } });
    expect(await store.deleteSecret('openrouter')).toBe(false);
  });
});
