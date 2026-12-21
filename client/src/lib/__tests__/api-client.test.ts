import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../api/client';

type ApiError = Error & { status: number };

afterEach(() => vi.unstubAllGlobals());

describe('createApiClient', () => {
  it('put manda PUT com corpo JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await createApiClient('/api/llm-settings').put('/active', { provider: 'anthropic' });
    expect(res).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/llm-settings/active');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ provider: 'anthropic' });
  });

  it('erro carrega o status e a mensagem do servidor', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{"message":"Sem chave para Anthropic"}', { status: 400 })),
    );
    const err = (await createApiClient('/api').put('/x', {}).catch((e) => e)) as ApiError;
    expect(err.status).toBe(400);
    expect(err.message).toBe('Sem chave para Anthropic');
  });

  it('erro sem corpo JSON usa a mensagem genérica', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('boom', { status: 502, statusText: 'Bad Gateway' })));
    const err = (await createApiClient('/api').get('/x').catch((e) => e)) as ApiError;
    expect(err.status).toBe(502);
    expect(err.message).toBe('API Error: 502 Bad Gateway');
  });
});
