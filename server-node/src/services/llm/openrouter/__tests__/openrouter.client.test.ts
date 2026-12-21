import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import { OpenRouterClient } from '../openrouter.client';
import { LlmStreamEvent } from '../../llm.types';
import {
  InsufficientCreditsError,
  LlmInvalidOutputError,
  LlmProviderError,
} from '../../llm-errors';

const KEY = 'sk-or-v1-secretkey9999';

function sseResponse(chunks: unknown[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(c)}\n\n`));
      }
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });
  return new Response(body, { status: 200 });
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

async function drain(stream: AsyncIterable<LlmStreamEvent>): Promise<LlmStreamEvent[]> {
  const out: LlmStreamEvent[] = [];
  for await (const e of stream) out.push(e);
  return out;
}

const tool = { name: 'list_categories', description: 'Lista', parameters: { type: 'object' } };

describe('OpenRouterClient.streamChat', () => {
  it('manda o formato chat completions e traduz o stream em eventos neutros', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      sseResponse([
        { choices: [{ delta: { content: 'Oi' } }] },
        {
          choices: [
            {
              delta: {
                tool_calls: [
                  { index: 0, id: 'call_1', function: { name: 'list_categories', arguments: '{"a"' } },
                ],
              },
            },
          ],
        },
        { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: ':1}' } }] } }] },
        { choices: [{ delta: {}, finish_reason: 'tool_calls' }], usage: { cost: 0.0021 } },
      ]),
    );
    const client = new OpenRouterClient(KEY, fetchFn);
    const events = await drain(
      client.streamChat({
        model: 'anthropic/claude-sonnet-5.5',
        messages: [{ role: 'user', content: 'oi' }],
        tools: [tool],
      }),
    );

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(init.headers.Authorization).toBe(`Bearer ${KEY}`);
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      model: 'anthropic/claude-sonnet-5.5',
      messages: [{ role: 'user', content: 'oi' }],
      stream: true,
      tools: [{ type: 'function', function: tool }],
    });

    expect(events).toEqual([
      { type: 'text', text: 'Oi' },
      {
        type: 'tool_calls',
        toolCalls: [
          { id: 'call_1', type: 'function', function: { name: 'list_categories', arguments: '{"a":1}' } },
        ],
      },
      { type: 'finish', reason: 'tool_calls', costUsd: 0.0021 },
    ]);
  });

  it('sem tool calls nem custo: só texto e finish stop', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      sseResponse([{ choices: [{ delta: { content: 'a' }, finish_reason: 'stop' }] }]),
    );
    const events = await drain(
      new OpenRouterClient(KEY, fetchFn).streamChat({ model: 'm', messages: [], tools: [] }),
    );
    expect(events).toEqual([
      { type: 'text', text: 'a' },
      { type: 'finish', reason: 'stop', costUsd: null },
    ]);
  });

  it('erro HTTP vira LlmProviderError sem a chave', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(`invalid key ${KEY}`, { status: 401 }));
    const err = await drain(
      new OpenRouterClient(KEY, fetchFn).streamChat({ model: 'm', messages: [], tools: [] }),
    ).catch((e) => e);
    expect(err).toBeInstanceOf(LlmProviderError);
    expect(err.providerStatus).toBe(401);
    expect(err.message).not.toContain(KEY);
    expect(err.message).toContain('…9999');
  });

  it('402 vira InsufficientCreditsError', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('no credits', { status: 402 }));
    const err = await drain(
      new OpenRouterClient(KEY, fetchFn).streamChat({ model: 'm', messages: [], tools: [] }),
    ).catch((e) => e);
    expect(err).toBeInstanceOf(InsufficientCreditsError);
  });
});

const schema = z.object({ ok: z.boolean() });
const jsonReq = {
  model: 'anthropic/claude-sonnet-5.5',
  system: 'sys',
  user: 'usr',
  jsonSchema: { name: 'ping', schema: { type: 'object' } },
  validate: schema,
  maxTokens: 100,
};

describe('OpenRouterClient.completeJson', () => {
  it('pede json_schema strict e devolve os dados validados e o custo', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse({ choices: [{ message: { content: '{"ok":true}' } }], usage: { cost: 0.0004 } }),
    );
    const result = await new OpenRouterClient(KEY, fetchFn).completeJson(jsonReq);
    expect(result).toEqual({ data: { ok: true }, costUsd: 0.0004 });
    const body = JSON.parse(fetchFn.mock.calls[0][1].body);
    expect(body).toMatchObject({
      model: 'anthropic/claude-sonnet-5.5',
      max_tokens: 100,
      messages: [
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'usr' },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'ping', strict: true, schema: { type: 'object' } },
      },
    });
  });

  it('modelo sem json_schema (400): tenta de novo com json_object', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response('json_schema is not supported', { status: 400 }))
      .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { content: '{"ok":false}' } }] }));
    const result = await new OpenRouterClient(KEY, fetchFn).completeJson(jsonReq);
    expect(result).toEqual({ data: { ok: false }, costUsd: null });
    expect(JSON.parse(fetchFn.mock.calls[1][1].body).response_format).toEqual({ type: 'json_object' });
  });

  it('falha de rede vira LlmProviderError', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error('ECONNRESET'));
    await expect(new OpenRouterClient(KEY, fetchFn).completeJson(jsonReq)).rejects.toBeInstanceOf(
      LlmProviderError,
    );
  });

  it('erro HTTP sem relação com json_schema não tenta de novo', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(`bad ${KEY}`, { status: 500 }));
    const err = await new OpenRouterClient(KEY, fetchFn).completeJson(jsonReq).catch((e) => e);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(err).toBeInstanceOf(LlmProviderError);
    expect(err.message).not.toContain(KEY);
  });

  it('resposta vazia é inválida', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: { content: '' } }] }));
    await expect(new OpenRouterClient(KEY, fetchFn).completeJson(jsonReq)).rejects.toBeInstanceOf(
      LlmInvalidOutputError,
    );
  });
});
