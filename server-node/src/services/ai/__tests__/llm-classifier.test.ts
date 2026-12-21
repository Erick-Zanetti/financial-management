import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../config/logger.config', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { classifyExpenses } from '../llm-classifier';
import { CategoryConfig, CsvRow } from '../types';
import { LlmClient } from '../../llm/llm.types';
import { LlmProviderError } from '../../llm/llm-errors';

const categories: CategoryConfig[] = [
  { id: '1', slug: 'mercado', displayName: 'Mercado', description: 'supermercados', examples: ['Pão de Açúcar'] },
  { id: '2', slug: 'outros', displayName: 'Outros', description: 'o resto', examples: [], prompt: 'na dúvida, aqui' },
];

const row = (row_id: number, merchant: string, amount_brl = 10): CsvRow => ({
  row_id,
  date: '2026-12-01',
  merchant,
  amount_brl,
  amount_usd: 0,
});

function clientAnswering(...answers: unknown[]) {
  const completeJson = vi.fn();
  for (const a of answers) completeJson.mockResolvedValueOnce({ data: a, costUsd: 0.001 });
  return { client: { completeJson, streamChat: vi.fn() } as unknown as LlmClient, completeJson };
}

describe('classifyExpenses', () => {
  it('pede JSON estruturado com as categorias como enum e o prompt do usuário', async () => {
    const { client, completeJson } = clientAnswering({ classifications: [{ row_id: 1, category: 'mercado' }] });
    await classifyExpenses([row(1, 'PAO DE ACUCAR')], {
      client,
      model: 'claude-sonnet-5-5',
      customPrompt: 'Regra do usuário',
      categories,
    });
    const req = completeJson.mock.calls[0][0];
    expect(req.model).toBe('claude-sonnet-5-5');
    expect(req.maxTokens).toBe(8000);
    expect(req.system).toContain('mercado');
    expect(req.system).toContain('Instruções: na dúvida, aqui');
    expect(req.system).toContain('Regra do usuário');
    expect(req.user).toContain('1 | PAO DE ACUCAR | R$ 10,00');
    expect(req.jsonSchema.name).toBe('classifications');
    expect(
      req.jsonSchema.schema.properties.classifications.items.properties.category.enum,
    ).toEqual(['mercado', 'outros']);
  });

  it('devolve a categoria de cada linha original, juntando o mesmo estabelecimento', async () => {
    const { client, completeJson } = clientAnswering({ classifications: [{ row_id: 1, category: 'mercado' }] });
    const result = await classifyExpenses([row(1, 'MERCADO X'), row(2, 'MERCADO X')], {
      client,
      model: 'm',
      customPrompt: '',
      categories,
    });
    expect(completeJson).toHaveBeenCalledTimes(1);
    expect(result).toEqual([
      { row_id: 1, category: 'mercado' },
      { row_id: 2, category: 'mercado' },
    ]);
  });

  it('pede de novo só o que faltou ou veio inválido e cai em outros depois das tentativas', async () => {
    const { client, completeJson } = clientAnswering(
      { classifications: [{ row_id: 1, category: 'mercado' }, { row_id: 2, category: 'inventada' }, { row_id: '3', category: 'mercado' }] },
      { classifications: [{ row_id: 99, category: 'mercado' }] },
      {},
      { classifications: [] },
    );
    const result = await classifyExpenses([row(1, 'A'), row(2, 'B'), row(3, 'C')], {
      client,
      model: 'm',
      customPrompt: '',
      categories,
    });
    expect(completeJson).toHaveBeenCalledTimes(4);
    expect(completeJson.mock.calls[1][0].user).not.toContain('1 | A');
    expect(result).toEqual([
      { row_id: 1, category: 'mercado' },
      { row_id: 2, category: 'outros' },
      { row_id: 3, category: 'outros' },
    ]);
  });

  it('erro do provedor sobe para quem chamou', async () => {
    const completeJson = vi.fn().mockRejectedValue(new LlmProviderError('Anthropic', 'erro 500', 500));
    await expect(
      classifyExpenses([row(1, 'A')], {
        client: { completeJson, streamChat: vi.fn() } as unknown as LlmClient,
        model: 'm',
        customPrompt: '',
        categories,
      }),
    ).rejects.toBeInstanceOf(LlmProviderError);
  });

  it('sem linhas não chama o modelo', async () => {
    const { client, completeJson } = clientAnswering();
    expect(await classifyExpenses([], { client, model: 'm', customPrompt: '', categories })).toEqual([]);
    expect(completeJson).not.toHaveBeenCalled();
  });
});
