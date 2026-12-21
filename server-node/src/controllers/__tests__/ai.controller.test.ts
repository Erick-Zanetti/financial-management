import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';

vi.mock('../../services/ai.service', () => ({ aiService: { processFile: vi.fn() } }));
vi.mock('../../services/category.service', () => ({
  categoryService: { findAiEnabled: vi.fn(), findByName: vi.fn() },
}));
vi.mock('../../services/system-config.service', () => ({
  systemConfigService: { get: vi.fn() },
}));
vi.mock('../../services/llm-settings/llm-settings.service', () => ({
  llmSettingsService: { clientFor: vi.fn() },
}));

import { aiService } from '../../services/ai.service';
import { categoryService } from '../../services/category.service';
import { systemConfigService } from '../../services/system-config.service';
import { llmSettingsService } from '../../services/llm-settings/llm-settings.service';
import { aiController } from '../ai.controller';
import { MissingApiKeyError } from '../../services/llm/llm-errors';

const file = { buffer: Buffer.from('csv'), mimetype: 'text/csv' };
const req = { file } as unknown as Request;
const client = { completeJson: vi.fn(), streamChat: vi.fn() };

function fakeRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(systemConfigService.get).mockResolvedValue({
    aiIntegrationEnabled: true,
    aiOutputLanguage: 'pt',
    aiCustomPrompt: 'regras',
  } as never);
  vi.mocked(llmSettingsService.clientFor).mockResolvedValue({
    provider: { id: 'anthropic', label: 'Anthropic' },
    model: 'claude-sonnet-5-5',
    client,
  } as never);
  vi.mocked(categoryService.findAiEnabled).mockResolvedValue([
    { _id: 'c1', name: 'Mercado', description: '', aiKeywords: [], aiPrompt: '' },
  ] as never);
  vi.mocked(categoryService.findByName).mockResolvedValue({ _id: 'r1', name: 'Reembolsos/Créditos' } as never);
  vi.mocked(aiService.processFile).mockResolvedValue({ total: 1, subcategories: [], report: '' });
});

describe('aiController.processPdf', () => {
  it('classifica com o cliente e o modelo da tarefa classification do provedor ativo', async () => {
    const res = fakeRes();
    await aiController.processPdf(req, res as unknown as Response);
    expect(llmSettingsService.clientFor).toHaveBeenCalledWith('classification');
    const config = vi.mocked(aiService.processFile).mock.calls[0][2];
    expect(config.llm).toEqual({ client, model: 'claude-sonnet-5-5' });
    expect(config.aiCustomPrompt).toBe('regras');
    expect(res.json).toHaveBeenCalledWith({ total: 1, subcategories: [], report: '' });
  });

  it('integração desligada: 403 sem resolver provedor', async () => {
    vi.mocked(systemConfigService.get).mockResolvedValue({ aiIntegrationEnabled: false } as never);
    const err = await aiController.processPdf(req, fakeRes() as unknown as Response).catch((e) => e);
    expect(err.statusCode).toBe(403);
    expect(llmSettingsService.clientFor).not.toHaveBeenCalled();
  });

  it('provedor ativo sem chave: o erro com o nome do provedor sobe', async () => {
    vi.mocked(llmSettingsService.clientFor).mockRejectedValue(new MissingApiKeyError('OpenRouter'));
    const err = await aiController.processPdf(req, fakeRes() as unknown as Response).catch((e) => e);
    expect(err).toBeInstanceOf(MissingApiKeyError);
    expect(aiService.processFile).not.toHaveBeenCalled();
  });
});
