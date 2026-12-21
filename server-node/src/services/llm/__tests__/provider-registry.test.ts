import { describe, it, expect } from 'vitest';
import {
  createLlm,
  isProviderId,
  isTaskId,
  LLM_TASKS,
  PROVIDER_IDS,
  PROVIDER_REGISTRY,
} from '../provider-registry';
import { AnthropicClient } from '../anthropic/anthropic.client';
import { OpenRouterClient } from '../openrouter/openrouter.client';

describe('registro de provedores', () => {
  it('tem as tarefas da app, classificação primeiro', () => {
    expect(LLM_TASKS).toEqual(['classification', 'agent']);
  });

  it('Anthropic: sonnet 5.5 nas duas tarefas e as três sugestões', () => {
    const p = PROVIDER_REGISTRY.anthropic;
    expect(p.label).toBe('Anthropic');
    expect(p.secretName).toBe('ANTHROPIC_API_KEY');
    expect(p.defaults).toEqual({ classification: 'claude-sonnet-5-5', agent: 'claude-sonnet-5-5' });
    expect(p.suggestions).toEqual(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5']);
  });

  it('OpenRouter: sonnet 5.5 nas duas tarefas e lê o token antigo em texto puro', () => {
    const p = PROVIDER_REGISTRY.openrouter;
    expect(p.label).toBe('OpenRouter');
    expect(p.secretName).toBe('OPENROUTER_API_KEY');
    expect(p.defaults).toEqual({
      classification: 'anthropic/claude-sonnet-5.5',
      agent: 'anthropic/claude-sonnet-5.5',
    });
    expect(p.suggestions).toContain('anthropic/claude-sonnet-5.5');
    expect(p.legacySecretField).toBe('openRouterToken');
  });

  it('toda entrada tem padrão para toda tarefa', () => {
    for (const id of PROVIDER_IDS) {
      for (const task of LLM_TASKS) {
        expect(PROVIDER_REGISTRY[id].defaults[task]).toMatch(/^\S{1,100}$/);
      }
    }
  });

  it('createLlm escolhe o adapter pelo id', () => {
    expect(createLlm('anthropic', 'k')).toBeInstanceOf(AnthropicClient);
    expect(createLlm('openrouter', 'k')).toBeInstanceOf(OpenRouterClient);
  });

  it('guards de id', () => {
    expect(isProviderId('anthropic')).toBe(true);
    expect(isProviderId('openai')).toBe(false);
    expect(isProviderId(undefined)).toBe(false);
    expect(isTaskId('agent')).toBe(true);
    expect(isTaskId('toString')).toBe(false);
  });
});
