import { describe, it, expect } from 'vitest';
import {
  InsufficientCreditsError,
  LlmInvalidOutputError,
  LlmProviderError,
  LlmRefusalError,
  MissingApiKeyError,
  maskSecret,
} from '../llm-errors';
import { AppError } from '../../../middlewares/error-handler.middleware';

describe('maskSecret', () => {
  it('troca toda ocorrência da chave por …últimos 4', () => {
    expect(maskSecret('bad key sk-or-v1-abcd1234 / sk-or-v1-abcd1234', 'sk-or-v1-abcd1234')).toBe(
      'bad key …1234 / …1234',
    );
  });

  it('sem chave devolve o texto igual', () => {
    expect(maskSecret('nada aqui', '')).toBe('nada aqui');
  });

  it('chave com caracteres de regex não quebra', () => {
    expect(maskSecret('x a.b+c*d$ y', 'a.b+c*d$')).toBe('x …c*d$ y');
  });
});

describe('erros de LLM', () => {
  it('são AppError com status para a resposta HTTP', () => {
    expect(new LlmProviderError('Anthropic', 'falhou', 500)).toBeInstanceOf(AppError);
    expect(new LlmProviderError('Anthropic', 'falhou', 500).statusCode).toBe(502);
    expect(new LlmProviderError('Anthropic', 'falhou', 500).providerStatus).toBe(500);
    expect(new InsufficientCreditsError('OpenRouter', 'sem saldo').statusCode).toBe(402);
    expect(new LlmRefusalError('Anthropic').statusCode).toBe(502);
    expect(new LlmInvalidOutputError('Anthropic', 'json').statusCode).toBe(502);
  });

  it('chave faltando: 400 com o nome do provedor e onde salvar', () => {
    const err = new MissingApiKeyError('Anthropic');
    expect(err.statusCode).toBe(400);
    expect(err.message).toBe('Sem chave para Anthropic: salve na tela de Configurações.');
  });

  it('mensagens dizem o provedor', () => {
    expect(new LlmProviderError('OpenRouter', 'boom', 503).message).toBe('OpenRouter: boom');
    expect(new InsufficientCreditsError('OpenRouter', 'x').message).toContain('OpenRouter');
    expect(new LlmRefusalError('Anthropic').message).toContain('Anthropic');
  });
});
