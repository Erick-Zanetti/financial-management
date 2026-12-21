import { describe, expect, it } from 'vitest';
import {
  formatCostUsd,
  initialModelForm,
  invalidModelTasks,
  isValidApiKey,
  modelsPatch,
  providerStatus,
} from '../llm-settings';
import { LlmProviderView } from '@/types/llm-settings';

const provider = (over: Partial<LlmProviderView> = {}): LlmProviderView => ({
  id: 'anthropic',
  label: 'Anthropic',
  ready: true,
  key: { configured: true, source: 'db', last4: 'ab12', updatedAt: null },
  models: {
    classification: { value: 'claude-sonnet-5-5', source: 'default' },
    agent: { value: 'claude-opus-5-5', source: 'db' },
  },
  defaults: { classification: 'claude-sonnet-5-5', agent: 'claude-sonnet-5-5' },
  suggestions: ['claude-opus-5-5'],
  ...over,
});

const tasks = [
  { id: 'classification', label: 'Classificação' },
  { id: 'agent', label: 'Assistente' },
];

describe('providerStatus', () => {
  it('ativo, pronto ou falta chave', () => {
    expect(providerStatus(provider(), 'anthropic')).toBe('active');
    expect(providerStatus(provider(), 'openrouter')).toBe('ready');
    expect(providerStatus(provider({ ready: false }), 'openrouter')).toBe('missingKey');
  });

  it('ativo sem chave continua ativo (a tela avisa à parte)', () => {
    expect(providerStatus(provider({ ready: false }), 'anthropic')).toBe('active');
  });
});

describe('initialModelForm', () => {
  it('preenche só o que foi salvo; o resto fica vazio (placeholder mostra o efetivo)', () => {
    expect(initialModelForm(provider(), tasks)).toEqual({ classification: '', agent: 'claude-opus-5-5' });
  });
});

describe('modelsPatch', () => {
  it('nada mudou: patch vazio', () => {
    expect(modelsPatch(provider(), tasks, { classification: '', agent: 'claude-opus-5-5' })).toEqual({});
  });

  it('campo novo salva, campo salvo esvaziado vira null, espaços nas pontas saem', () => {
    expect(
      modelsPatch(provider(), tasks, { classification: '  claude-haiku-5-5 ', agent: '' }),
    ).toEqual({ classification: 'claude-haiku-5-5', agent: null });
  });

  it('valor salvo trocado por outro salva o novo', () => {
    expect(modelsPatch(provider(), tasks, { classification: '', agent: 'claude-haiku-5-5' })).toEqual({
      agent: 'claude-haiku-5-5',
    });
  });
});

describe('invalidModelTasks', () => {
  it('aponta tarefas com espaço no meio ou longas demais; vazio é válido', () => {
    expect(
      invalidModelTasks({ classification: 'com espaço', agent: '', other: 'x'.repeat(101), ok: ' a/b ' }),
    ).toEqual(['classification', 'other']);
  });
});

describe('isValidApiKey', () => {
  it('ASCII imprimível sem espaço, de 8 a 500 caracteres, aparando as pontas', () => {
    expect(isValidApiKey('  sk-ant-12345678\n')).toBe(true);
    expect(isValidApiKey('curta')).toBe(false);
    expect(isValidApiKey('tem espaço no meio')).toBe(false);
    expect(isValidApiKey('chave-com-ção-123')).toBe(false);
    expect(isValidApiKey('x'.repeat(501))).toBe(false);
  });
});

describe('formatCostUsd', () => {
  it('mostra custo pequeno com precisão e desconhecido como null', () => {
    expect(formatCostUsd(0.00042)).toBe('US$ 0.00042');
    expect(formatCostUsd(0.0123)).toBe('US$ 0.0123');
    expect(formatCostUsd(null)).toBeNull();
    expect(formatCostUsd(undefined)).toBeNull();
  });
});
