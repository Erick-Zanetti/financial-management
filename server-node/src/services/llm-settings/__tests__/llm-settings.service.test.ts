import { describe, it, expect, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { LlmSettingsService } from '../llm-settings.service';
import { memoryStore } from './memory-store';
import { LlmClient } from '../../llm/llm.types';
import { LlmProviderError, MissingApiKeyError } from '../../llm/llm-errors';
import { AppError } from '../../../middlewares/error-handler.middleware';
import { StoredLlmSettings } from '../llm-settings.types';

const SETTINGS_KEY = randomBytes(32);
const ANTHROPIC_KEY = 'sk-ant-api03-anthropic1111';
const OPENROUTER_KEY = 'sk-or-v1-openrouter2222';

function fakeClient(over: Partial<LlmClient> = {}): LlmClient {
  return {
    completeJson: vi.fn().mockResolvedValue({ data: { ok: true }, costUsd: 0.0001 }),
    streamChat: vi.fn(),
    ...over,
  };
}

function setup(
  opts: {
    initial?: Partial<StoredLlmSettings>;
    env?: Record<string, string>;
    settingsKey?: Buffer | null;
    client?: LlmClient;
  } = {},
) {
  const mem = memoryStore(opts.initial);
  const client = opts.client ?? fakeClient();
  const createClient = vi.fn().mockReturnValue(client);
  const service = new LlmSettingsService({
    store: mem.store,
    env: () => opts.env ?? {},
    settingsKey: () => (opts.settingsKey === undefined ? SETTINGS_KEY : opts.settingsKey),
    createClient,
  });
  return { service, mem, client, createClient };
}

const statusOf = (err: unknown) => (err as AppError).statusCode;

describe('LlmSettingsService: chaves', () => {
  it('salva cifrada e devolve só configured, last4 e updatedAt', async () => {
    const { service, mem } = setup();
    const res = await service.setKey('anthropic', ANTHROPIC_KEY);
    expect(res).toEqual({ configured: true, last4: '1111', updatedAt: expect.any(String) });
    const saved = mem.state().secrets.anthropic!;
    expect(JSON.stringify(saved)).not.toContain(ANTHROPIC_KEY);
    expect(saved.last4).toBe('1111');
  });

  it('sem SETTINGS_KEY recusa salvar com 503', async () => {
    const { service } = setup({ settingsKey: null });
    const err = await service.setKey('anthropic', ANTHROPIC_KEY).catch((e) => e);
    expect(statusOf(err)).toBe(503);
  });

  it('provedor desconhecido: 404 em toda operação', async () => {
    const { service } = setup();
    const ops = [
      () => service.setKey('openai', ANTHROPIC_KEY),
      () => service.deleteKey('openai'),
      () => service.setActive('openai'),
      () => service.updateModels('openai', {}),
      () => service.testProvider('openai'),
    ];
    for (const op of ops) {
      expect(statusOf(await op().catch((e) => e))).toBe(404);
    }
  });

  it('remover diz se havia chave, inclusive o token antigo em texto puro', async () => {
    const { service, mem } = setup({ initial: { legacySecrets: { openrouter: OPENROUTER_KEY } } });
    expect(await service.deleteKey('openrouter')).toEqual({ deleted: true });
    expect(mem.state().legacySecrets.openrouter).toBeUndefined();
    expect(await service.deleteKey('openrouter')).toEqual({ deleted: false });
  });
});

describe('LlmSettingsService: provedor ativo e perfis', () => {
  it('ativar sem chave: 400 com o motivo', async () => {
    const { service } = setup();
    const err = await service.setActive('anthropic').catch((e) => e);
    expect(statusOf(err)).toBe(400);
    expect(err.message).toContain('Anthropic');
  });

  it('trocar de provedor e voltar recupera chave e modelos do primeiro', async () => {
    const { service } = setup();
    await service.setKey('anthropic', ANTHROPIC_KEY);
    await service.updateModels('anthropic', { agent: 'claude-opus-5-5' });
    await service.setKey('openrouter', OPENROUTER_KEY);
    await service.updateModels('openrouter', { classification: 'google/gemini-2.5-flash' });

    await service.setActive('anthropic');
    const before = (await service.view()).providers;
    await service.setActive('openrouter');
    const back = await service.setActive('anthropic');

    expect(back.active).toEqual({ value: 'anthropic', source: 'db' });
    expect(back.providers).toEqual(before);
    expect(back.providers[0].models.agent).toEqual({ value: 'claude-opus-5-5', source: 'db' });
    expect(back.providers[1].models.classification).toEqual({ value: 'google/gemini-2.5-flash', source: 'db' });
  });

  it('salvar o perfil de um provedor não toca no outro nem no ativo; null volta ao padrão', async () => {
    const { service } = setup({ initial: { activeProvider: 'openrouter', legacySecrets: { openrouter: OPENROUTER_KEY } } });
    await service.updateModels('anthropic', { agent: 'claude-haiku-5-5', classification: 'claude-opus-5-5' });
    const view = await service.updateModels('anthropic', { classification: null });
    expect(view.active.value).toBe('openrouter');
    expect(view.providers[0].models).toEqual({
      classification: { value: 'claude-sonnet-5-5', source: 'default' },
      agent: { value: 'claude-haiku-5-5', source: 'db' },
    });
    expect(view.providers[1].models.agent.source).toBe('default');
  });

  it('editar o perfil de um provedor inativo não muda o que a app usa', async () => {
    const { service, createClient } = setup({ initial: { activeProvider: 'openrouter', legacySecrets: { openrouter: OPENROUTER_KEY } } });
    await service.updateModels('anthropic', { agent: 'claude-haiku-5-5' });
    const llm = await service.clientFor('agent');
    expect(llm.provider.id).toBe('openrouter');
    expect(llm.model).toBe('anthropic/claude-sonnet-5.5');
    expect(createClient).toHaveBeenCalledWith('openrouter', OPENROUTER_KEY);
  });
});

describe('LlmSettingsService.clientFor', () => {
  it('usa a chave cifrada do provedor ativo e o modelo da tarefa', async () => {
    const { service, createClient } = setup();
    await service.setKey('anthropic', ANTHROPIC_KEY);
    await service.setActive('anthropic');
    await service.updateModels('anthropic', { classification: 'claude-haiku-5-5' });
    const llm = await service.clientFor('classification');
    expect(llm.model).toBe('claude-haiku-5-5');
    expect(createClient).toHaveBeenCalledWith('anthropic', ANTHROPIC_KEY);
  });

  it('cai para o token antigo em texto puro e depois para o env', async () => {
    const legacy = setup({ initial: { legacySecrets: { openrouter: OPENROUTER_KEY } }, settingsKey: null });
    await legacy.service.clientFor('agent');
    expect(legacy.createClient).toHaveBeenCalledWith('openrouter', OPENROUTER_KEY);

    const fromEnv = setup({ env: { OPENROUTER_API_KEY: 'sk-or-env-3333' } });
    await fromEnv.service.clientFor('agent');
    expect(fromEnv.createClient).toHaveBeenCalledWith('openrouter', 'sk-or-env-3333');
  });

  it('ativo sem chave (removida depois de ativar): MissingApiKeyError com o nome do provedor', async () => {
    const { service } = setup();
    await service.setKey('anthropic', ANTHROPIC_KEY);
    await service.setActive('anthropic');
    await service.deleteKey('anthropic');
    const err = await service.clientFor('agent').catch((e) => e);
    expect(err).toBeInstanceOf(MissingApiKeyError);
    expect(err.message).toBe('Sem chave para Anthropic: salve na tela de Configurações.');
  });

  it('chave salva que não abre com o SETTINGS_KEY atual: erro claro', async () => {
    const first = setup();
    await first.service.setKey('openrouter', OPENROUTER_KEY);
    const { service } = setup({ initial: first.mem.state(), settingsKey: randomBytes(32) });
    const err = await service.clientFor('agent').catch((e) => e);
    expect(statusOf(err)).toBe(500);
    expect(err.message).toContain('SETTINGS_KEY');
  });
});

describe('LlmSettingsService.testProvider', () => {
  it('usa o perfil daquele provedor mesmo inativo, com o modelo da primeira tarefa', async () => {
    const { service, createClient, client } = setup({ initial: { activeProvider: 'openrouter', legacySecrets: { openrouter: OPENROUTER_KEY } } });
    await service.setKey('anthropic', ANTHROPIC_KEY);
    await service.updateModels('anthropic', { classification: 'claude-haiku-5-5', agent: 'claude-opus-5-5' });
    const res = await service.testProvider('anthropic');
    expect(res).toEqual({ ok: true, provider: 'anthropic', model: 'claude-haiku-5-5', costUsd: 0.0001 });
    expect(createClient).toHaveBeenCalledWith('anthropic', ANTHROPIC_KEY);
    expect(vi.mocked(client.completeJson).mock.calls[0][0].model).toBe('claude-haiku-5-5');
  });

  it('falha volta ok=false com o erro mascarado', async () => {
    const client = fakeClient({
      completeJson: vi.fn().mockRejectedValue(new LlmProviderError('Anthropic', `401 key ${ANTHROPIC_KEY}`, 401)),
    });
    const { service } = setup({ client });
    await service.setKey('anthropic', ANTHROPIC_KEY);
    const res = await service.testProvider('anthropic');
    expect(res.ok).toBe(false);
    expect(res.model).toBe('claude-sonnet-5-5');
    expect(res.error).toContain('…1111');
    expect(JSON.stringify(res)).not.toContain(ANTHROPIC_KEY);
  });

  it('sem chave: ok=false dizendo que falta a chave', async () => {
    const { service } = setup();
    const res = await service.testProvider('anthropic');
    expect(res).toEqual({
      ok: false,
      provider: 'anthropic',
      model: 'claude-sonnet-5-5',
      error: 'Sem chave para Anthropic: salve na tela de Configurações.',
    });
  });
});
