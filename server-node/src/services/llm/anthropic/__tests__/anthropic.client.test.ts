import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import Anthropic from '@anthropic-ai/sdk';
import { AnthropicClient, AnthropicTransport } from '../anthropic.client';
import { LlmStreamEvent } from '../../llm.types';
import {
  InsufficientCreditsError,
  LlmInvalidOutputError,
  LlmProviderError,
  LlmRefusalError,
} from '../../llm-errors';

const KEY = 'sk-ant-api03-secret7777';

function message(over: Record<string, unknown>) {
  return {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-sonnet-5-5',
    content: [],
    stop_reason: 'end_turn',
    usage: { input_tokens: 1000, output_tokens: 100 },
    ...over,
  } as never;
}

function fakeStream(events: unknown[], final: unknown) {
  return {
    abort: vi.fn(),
    finalMessage: vi.fn().mockResolvedValue(final),
    async *[Symbol.asyncIterator]() {
      for (const e of events) yield e as never;
    },
  };
}

function transport(over: Partial<AnthropicTransport>): AnthropicTransport {
  return {
    create: vi.fn().mockRejectedValue(new Error('not used')),
    stream: vi.fn(() => {
      throw new Error('not used');
    }),
    ...over,
  };
}

const jsonReq = {
  model: 'claude-sonnet-5-5',
  system: 'sys',
  user: 'usr',
  jsonSchema: { name: 'ping', schema: { type: 'object' } },
  validate: z.object({ ok: z.boolean() }),
  maxTokens: 100,
};

async function drain(stream: AsyncIterable<LlmStreamEvent>): Promise<LlmStreamEvent[]> {
  const out: LlmStreamEvent[] = [];
  for await (const e of stream) out.push(e);
  return out;
}

const apiError = (status: number, body: unknown, msg: string) =>
  Anthropic.APIError.generate(status, body as object, msg, new Headers());

describe('AnthropicClient.completeJson', () => {
  it('pede structured output com o schema e devolve dados e custo pela tabela', async () => {
    const create = vi
      .fn()
      .mockResolvedValue(message({ content: [{ type: 'text', text: '{"ok":true}' }] }));
    const client = new AnthropicClient(KEY, transport({ create }));
    const result = await client.completeJson(jsonReq);
    expect(result.data).toEqual({ ok: true });
    // sonnet 5.5: 1000 × 2 + 100 × 10 por milhão
    expect(result.costUsd).toBeCloseTo(0.003);
    expect(create).toHaveBeenCalledWith({
      model: 'claude-sonnet-5-5',
      max_tokens: 100,
      system: 'sys',
      messages: [{ role: 'user', content: 'usr' }],
      output_config: { format: { type: 'json_schema', schema: { type: 'object' } } },
    });
  });

  it('modelo fora da tabela de preço: custo desconhecido', async () => {
    const create = vi.fn().mockResolvedValue(
      message({ model: 'claude-novo', content: [{ type: 'text', text: '{"ok":false}' }] }),
    );
    const result = await new AnthropicClient(KEY, transport({ create })).completeJson({
      ...jsonReq,
      model: 'claude-novo',
    });
    expect(result).toEqual({ data: { ok: false }, costUsd: null });
  });

  it('recusa vira LlmRefusalError', async () => {
    const create = vi.fn().mockResolvedValue(message({ stop_reason: 'refusal' }));
    await expect(new AnthropicClient(KEY, transport({ create })).completeJson(jsonReq)).rejects.toBeInstanceOf(
      LlmRefusalError,
    );
  });

  it('resposta cortada em max_tokens é inválida', async () => {
    const create = vi
      .fn()
      .mockResolvedValue(message({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"ok":' }] }));
    await expect(new AnthropicClient(KEY, transport({ create })).completeJson(jsonReq)).rejects.toBeInstanceOf(
      LlmInvalidOutputError,
    );
  });

  it('falha do schema é inválida mesmo com um JSON que passaria na validação', async () => {
    const create = vi.fn().mockResolvedValue(
      message({ stop_reason: 'schema_enforcement_failed', content: [{ type: 'text', text: '{"ok":true}' }] }),
    );
    const result = new AnthropicClient(KEY, transport({ create })).completeJson(jsonReq);
    await expect(result).rejects.toBeInstanceOf(LlmInvalidOutputError);
    await expect(result).rejects.toThrow(/schema/);
  });

  it('chave recusada vira LlmProviderError 401 sem a chave na mensagem', async () => {
    const create = vi.fn().mockRejectedValue(apiError(401, { error: { type: 'authentication_error' } }, `bad ${KEY}`));
    const err = await new AnthropicClient(KEY, transport({ create })).completeJson(jsonReq).catch((e) => e);
    expect(err).toBeInstanceOf(LlmProviderError);
    expect(err.providerStatus).toBe(401);
    expect(err.message).not.toContain(KEY);
  });

  it('erro de cobrança vira InsufficientCreditsError', async () => {
    const create = vi
      .fn()
      .mockRejectedValue(apiError(400, { error: { type: 'billing_error', message: 'low balance' } }, 'low balance'));
    await expect(new AnthropicClient(KEY, transport({ create })).completeJson(jsonReq)).rejects.toBeInstanceOf(
      InsufficientCreditsError,
    );
  });

  it('sem conexão vira LlmProviderError', async () => {
    const create = vi.fn().mockRejectedValue(new Anthropic.APIConnectionError({ message: 'ECONNRESET' }));
    await expect(new AnthropicClient(KEY, transport({ create })).completeJson(jsonReq)).rejects.toBeInstanceOf(
      LlmProviderError,
    );
  });
});

describe('AnthropicClient.streamChat', () => {
  const tool = {
    name: 'list_categories',
    description: 'Lista',
    parameters: { $schema: 'x', type: 'object', properties: {} },
  };

  it('converte o pedido, repassa os deltas de texto e devolve tool calls, motivo e custo', async () => {
    const stream = fakeStream(
      [
        { type: 'message_start', message: message({}) },
        { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
        { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Vou ' } },
        { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'ver.' } },
        { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{}' } },
        { type: 'message_stop' },
      ],
      message({
        stop_reason: 'tool_use',
        content: [
          { type: 'text', text: 'Vou ver.' },
          { type: 'tool_use', id: 'toolu_9', name: 'list_categories', input: { a: 1 } },
        ],
      }),
    );
    const streamFn = vi.fn(() => stream);
    const signal = new AbortController().signal;
    const events = await drain(
      new AnthropicClient(KEY, transport({ stream: streamFn })).streamChat({
        model: 'claude-sonnet-5-5',
        messages: [
          { role: 'system', content: 'Você é o assistente.' },
          { role: 'user', content: 'categorias?' },
        ],
        tools: [tool],
        signal,
      }),
    );

    expect(streamFn).toHaveBeenCalledWith(
      {
        model: 'claude-sonnet-5-5',
        max_tokens: 16000,
        system: [{ type: 'text', text: 'Você é o assistente.', cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: [{ type: 'text', text: 'categorias?' }] }],
        tools: [{ name: 'list_categories', description: 'Lista', input_schema: { type: 'object', properties: {} } }],
      },
      signal,
    );
    expect(events).toEqual([
      { type: 'text', text: 'Vou ' },
      { type: 'text', text: 'ver.' },
      {
        type: 'tool_calls',
        toolCalls: [
          { id: 'toolu_9', type: 'function', function: { name: 'list_categories', arguments: '{"a":1}' } },
        ],
      },
      { type: 'finish', reason: 'tool_calls', costUsd: expect.closeTo(0.003, 6) },
    ]);
  });

  it('sem system nem tools não manda esses campos', async () => {
    const stream = fakeStream([], message({ content: [{ type: 'text', text: 'oi' }] }));
    const streamFn = vi.fn(() => stream);
    const events = await drain(
      new AnthropicClient(KEY, transport({ stream: streamFn })).streamChat({
        model: 'claude-sonnet-5-5',
        messages: [{ role: 'user', content: 'oi' }],
        tools: [],
      }),
    );
    const params = (streamFn.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(params).not.toHaveProperty('system');
    expect(params).not.toHaveProperty('tools');
    expect(events.at(-1)).toEqual({ type: 'finish', reason: 'stop', costUsd: expect.any(Number) });
  });

  it('erro no meio do stream vira erro da app e aborta o stream', async () => {
    const stream = {
      abort: vi.fn(),
      finalMessage: vi.fn(),
      // eslint-disable-next-line require-yield
      async *[Symbol.asyncIterator]() {
        throw apiError(529, { error: { type: 'overloaded_error' } }, 'Overloaded');
      },
    };
    const err = await drain(
      new AnthropicClient(KEY, transport({ stream: vi.fn(() => stream) })).streamChat({
        model: 'claude-sonnet-5-5',
        messages: [{ role: 'user', content: 'oi' }],
        tools: [],
      }),
    ).catch((e) => e);
    expect(err).toBeInstanceOf(LlmProviderError);
    expect(err.providerStatus).toBe(529);
    expect(stream.abort).toHaveBeenCalled();
  });
});
