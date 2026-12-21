import { describe, it, expect } from 'vitest';
import { buildLlmSettingsView } from '../llm-settings.view';
import { StoredLlmSettings } from '../llm-settings.types';

const empty: StoredLlmSettings = { profiles: {}, secrets: {}, legacySecrets: {} };
const sealed = (last4: string) => ({
  ciphertext: 'c',
  iv: 'i',
  tag: 't',
  last4,
  updatedAt: new Date('2026-12-21T12:00:00Z'),
});

describe('buildLlmSettingsView', () => {
  it('sem nada salvo: OpenRouter ativo por padrão, modelos padrão, sem chave', () => {
    const view = buildLlmSettingsView(empty, {}, true);
    expect(view.active).toEqual({ value: 'openrouter', source: 'default' });
    expect(view.secretsEnabled).toBe(true);
    expect(view.tasks).toEqual([
      { id: 'classification', label: 'Classificação de fatura' },
      { id: 'agent', label: 'Assistente (chat)' },
    ]);
    expect(view.providers.map((p) => p.id)).toEqual(['anthropic', 'openrouter']);
    const anthropic = view.providers[0];
    expect(anthropic).toEqual({
      id: 'anthropic',
      label: 'Anthropic',
      ready: false,
      key: { configured: false, source: null, last4: null, updatedAt: null },
      models: {
        classification: { value: 'claude-sonnet-5-6', source: 'default' },
        agent: { value: 'claude-sonnet-5-6', source: 'default' },
      },
      defaults: { classification: 'claude-sonnet-5-6', agent: 'claude-sonnet-5-6' },
      suggestions: ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'],
    });
  });

  it('banco ganha do env e do padrão; o perfil de cada provedor é só dele', () => {
    const view = buildLlmSettingsView(
      {
        activeProvider: 'anthropic',
        profiles: { anthropic: { models: { agent: 'claude-opus-5-6' } } },
        secrets: { anthropic: sealed('ab12') },
        legacySecrets: {},
      },
      { LLM_PROVIDER: 'openrouter', ANTHROPIC_API_KEY: 'sk-env-zzzz' },
      true,
    );
    expect(view.active).toEqual({ value: 'anthropic', source: 'db' });
    const [anthropic, openrouter] = view.providers;
    expect(anthropic.ready).toBe(true);
    expect(anthropic.key).toEqual({
      configured: true,
      source: 'db',
      last4: 'ab12',
      updatedAt: '2026-12-21T12:00:00.000Z',
    });
    expect(anthropic.models.agent).toEqual({ value: 'claude-opus-5-6', source: 'db' });
    expect(anthropic.models.classification).toEqual({ value: 'claude-sonnet-5-6', source: 'default' });
    expect(openrouter.models.agent).toEqual({ value: 'anthropic/claude-sonnet-5.6', source: 'default' });
  });

  it('chave do env quando não há salva; o env também aponta o ativo', () => {
    const view = buildLlmSettingsView(empty, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'sk-env-zzzz' }, true);
    expect(view.active).toEqual({ value: 'anthropic', source: 'env' });
    expect(view.providers[0].key).toEqual({ configured: true, source: 'env', last4: 'zzzz', updatedAt: null });
    expect(view.providers[0].ready).toBe(true);
  });

  it('sem SETTINGS_KEY a chave cifrada não vale; o token antigo em texto puro vale', () => {
    const view = buildLlmSettingsView(
      { ...empty, secrets: { anthropic: sealed('ab12') }, legacySecrets: { openrouter: 'sk-or-v1-old9876' } },
      {},
      false,
    );
    expect(view.secretsEnabled).toBe(false);
    expect(view.providers[0].key.configured).toBe(false);
    expect(view.providers[1].key).toEqual({ configured: true, source: 'db', last4: '9876', updatedAt: null });
  });

  it('valores inválidos salvos são ignorados', () => {
    const view = buildLlmSettingsView(
      {
        activeProvider: 'openai',
        profiles: { anthropic: { models: { agent: '' } } },
        secrets: {},
        legacySecrets: {},
      },
      { LLM_PROVIDER: 'nada' },
      true,
    );
    expect(view.active).toEqual({ value: 'openrouter', source: 'default' });
    expect(view.providers[0].models.agent.source).toBe('default');
  });

  it('nenhum campo da visão carrega o valor de uma chave', () => {
    const view = buildLlmSettingsView(
      { ...empty, legacySecrets: { openrouter: 'sk-or-v1-plaintextvalue' } },
      { ANTHROPIC_API_KEY: 'sk-ant-envvalue' },
      true,
    );
    const json = JSON.stringify(view);
    expect(json).not.toContain('plaintextvalue');
    expect(json).not.toContain('envvalue');
  });
});
