import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';
import { ZodError } from 'zod';

vi.mock('../../services/llm-settings/llm-settings.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/llm-settings/llm-settings.service')>();
  return {
    ...actual,
    llmSettingsService: {
      view: vi.fn(),
      setActive: vi.fn(),
      updateModels: vi.fn(),
      setKey: vi.fn(),
      deleteKey: vi.fn(),
      testProvider: vi.fn(),
    },
  };
});

import { llmSettingsService } from '../../services/llm-settings/llm-settings.service';
import { llmSettingsController as ctl } from '../llm-settings.controller';
import { AppError } from '../../middlewares/error-handler.middleware';

function fakeRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}
const req = (params: Record<string, string>, body: unknown = {}) =>
  ({ params, body }) as unknown as Request;
const view = { active: { value: 'openrouter', source: 'db' } };

beforeEach(() => {
  vi.clearAllMocks();
  for (const fn of Object.values(llmSettingsService)) vi.mocked(fn).mockResolvedValue(view as never);
});

describe('llmSettingsController', () => {
  it('GET devolve a visão', async () => {
    const res = fakeRes();
    await ctl.get(req({}), res as unknown as Response);
    expect(res.json).toHaveBeenCalledWith(view);
  });

  it('PUT active repassa o provedor', async () => {
    const res = fakeRes();
    await ctl.setActive(req({}, { provider: 'anthropic' }), res as unknown as Response);
    expect(llmSettingsService.setActive).toHaveBeenCalledWith('anthropic');
    expect(res.json).toHaveBeenCalledWith(view);
  });

  it('PUT active sem provider: erro de validação', async () => {
    await expect(ctl.setActive(req({}, {}), fakeRes() as unknown as Response)).rejects.toBeInstanceOf(ZodError);
  });

  it('PUT models: parcial, null limpa', async () => {
    await ctl.updateModels(
      req({ id: 'anthropic' }, { models: { agent: 'claude-haiku-5-5', classification: null } }),
      fakeRes() as unknown as Response,
    );
    expect(llmSettingsService.updateModels).toHaveBeenCalledWith('anthropic', {
      agent: 'claude-haiku-5-5',
      classification: null,
    });
  });

  it.each([
    [{ models: { triage: 'x' } }, 'tarefa desconhecida'],
    [{ models: { agent: 'com espaço' } }, 'modelo com espaço'],
    [{ models: { agent: '' } }, 'modelo vazio'],
    [{ models: { agent: 'x'.repeat(101) } }, 'modelo longo'],
    [{}, 'sem models'],
  ])('PUT models recusa %j (%s)', async (body, _reason) => {
    await expect(
      ctl.updateModels(req({ id: 'anthropic' }, body), fakeRes() as unknown as Response),
    ).rejects.toBeInstanceOf(ZodError);
    expect(llmSettingsService.updateModels).not.toHaveBeenCalled();
  });

  it('provedor desconhecido dá 404 antes de validar o corpo', async () => {
    const err = await ctl.updateModels(req({ id: 'openai' }, {}), fakeRes() as unknown as Response).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(404);
  });

  it('PUT key apara espaços e repassa', async () => {
    vi.mocked(llmSettingsService.setKey).mockResolvedValue({ configured: true, last4: 'abcd', updatedAt: 'x' });
    const res = fakeRes();
    await ctl.setKey(req({ id: 'anthropic' }, { value: '  sk-ant-123abcd\n' }), res as unknown as Response);
    expect(llmSettingsService.setKey).toHaveBeenCalledWith('anthropic', 'sk-ant-123abcd');
    expect(res.json).toHaveBeenCalledWith({ configured: true, last4: 'abcd', updatedAt: 'x' });
  });

  it.each(['curta', 'tem espaço no meio', 'acentuação-ção-123', 'x'.repeat(501)])('PUT key recusa %j', async (value) => {
    await expect(
      ctl.setKey(req({ id: 'anthropic' }, { value }), fakeRes() as unknown as Response),
    ).rejects.toBeInstanceOf(ZodError);
  });

  it('DELETE key e POST test repassam o id', async () => {
    vi.mocked(llmSettingsService.deleteKey).mockResolvedValue({ deleted: true });
    const res = fakeRes();
    await ctl.deleteKey(req({ id: 'openrouter' }), res as unknown as Response);
    expect(res.json).toHaveBeenCalledWith({ deleted: true });

    vi.mocked(llmSettingsService.testProvider).mockResolvedValue({ ok: true, provider: 'openrouter', model: 'm' });
    await ctl.test(req({ id: 'openrouter' }), res as unknown as Response);
    expect(llmSettingsService.testProvider).toHaveBeenCalledWith('openrouter');
  });
});
