import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';

vi.mock('../../services/system-config.service', () => ({
  systemConfigService: { get: vi.fn(), update: vi.fn() },
}));

import { systemConfigService } from '../../services/system-config.service';
import { systemConfigController } from '../system-config.controller';

function fakeRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

/** A config document as Mongoose hydrates it, with the LLM fields the native writes add. */
const doc = {
  toJSON: () => ({
    id: 'cfg',
    aiIntegrationEnabled: true,
    aiCustomPrompt: 'regras',
    aiOutputLanguage: 'pt',
    activeProvider: 'openrouter',
    providerProfiles: { openrouter: { models: { agent: 'x' } } },
    providerSecrets: { openrouter: { ciphertext: 'c', iv: 'i', tag: 't', last4: 'beef' } },
    openRouterToken: 'sk-or-v1-plain',
  }),
};

const APP_FIELDS = { id: 'cfg', aiIntegrationEnabled: true, aiCustomPrompt: 'regras', aiOutputLanguage: 'pt' };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(systemConfigService.get).mockResolvedValue(doc as never);
  vi.mocked(systemConfigService.update).mockResolvedValue(doc as never);
});

describe('systemConfigController', () => {
  it('GET devolve só as configurações próprias da app', async () => {
    const res = fakeRes();
    await systemConfigController.get({} as Request, res as unknown as Response);
    expect(res.json).toHaveBeenCalledWith(APP_FIELDS);
  });

  it('PATCH ignora campos de provedor, chave e modelo', async () => {
    const res = fakeRes();
    await systemConfigController.update(
      {
        body: {
          aiIntegrationEnabled: false,
          aiCustomPrompt: 'novo',
          aiOutputLanguage: 'en',
          openRouterToken: 'sk-new',
          aiModel: 'm',
          agentModel: 'm',
          activeProvider: 'anthropic',
        },
      } as Request,
      res as unknown as Response,
    );
    expect(systemConfigService.update).toHaveBeenCalledWith({
      aiIntegrationEnabled: false,
      aiCustomPrompt: 'novo',
      aiOutputLanguage: 'en',
    });
    expect(res.json).toHaveBeenCalledWith(APP_FIELDS);
  });
});
