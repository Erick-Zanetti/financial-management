import Anthropic from '@anthropic-ai/sdk';
import type {
  Message,
  MessageCreateParamsNonStreaming,
  RawMessageStreamEvent,
  StopReason,
} from '@anthropic-ai/sdk/resources/messages';
import {
  ChatRequest,
  JsonRequest,
  JsonResult,
  LlmClient,
  LlmFinishReason,
  LlmStreamEvent,
  LlmToolCall,
} from '../llm.types';
import {
  InsufficientCreditsError,
  LlmInvalidOutputError,
  LlmProviderError,
  LlmRefusalError,
  maskSecret,
} from '../llm-errors';
import { parseJsonContent } from '../json-content';
import { toAnthropicMessages, toAnthropicTool } from './anthropic-messages';
import { anthropicCostOf } from './anthropic-pricing';

const PROVIDER = 'Anthropic';
const CHAT_MAX_TOKENS = 16000;
// Without a timeout, a stuck upstream hangs the turn forever.
const CALL_TIMEOUT_MS = 180000;
const SCHEMA_FAILED = 'schema_enforcement_failed';

/** The SDK's message stream, as far as streamChat reads it. */
export interface AnthropicEventStream
  extends AsyncIterable<RawMessageStreamEvent> {
  finalMessage(): Promise<Message>;
  abort(): void;
}

/** The two SDK calls the adapter makes; injected so tests need no network. */
export interface AnthropicTransport {
  create(params: MessageCreateParamsNonStreaming): Promise<Message>;
  stream(
    params: MessageCreateParamsNonStreaming,
    signal?: AbortSignal,
  ): AnthropicEventStream;
}

const FINISH_REASONS: Partial<Record<StopReason, LlmFinishReason>> = {
  end_turn: 'stop',
  stop_sequence: 'stop',
  tool_use: 'tool_calls',
  max_tokens: 'length',
  refusal: 'refusal',
};

function textOf(message: Message): string {
  return message.content
    .flatMap((block) => (block.type === 'text' ? [block.text] : []))
    .join('');
}

function toolCallsOf(message: Message): LlmToolCall[] {
  return message.content.flatMap((block) =>
    block.type === 'tool_use'
      ? [
          {
            id: block.id,
            type: 'function' as const,
            function: {
              name: block.name,
              arguments: JSON.stringify(block.input ?? {}),
            },
          },
        ]
      : [],
  );
}

/** Prices by the model that answered, else the requested one. */
const costOf = (requested: string, message: Message): number | null =>
  anthropicCostOf(message.model, message.usage) ??
  anthropicCostOf(requested, message.usage);

/** Anthropic's billing error comes as its error type, on a 400 or a 402. */
function isBillingError(err: InstanceType<typeof Anthropic.APIError>): boolean {
  return err.status === 402 || err.type === 'billing_error';
}

export class AnthropicClient implements LlmClient {
  constructor(
    private readonly apiKey: string,
    private readonly transport: AnthropicTransport,
  ) {}

  /** The SDK's typed errors as the app's errors, with the key masked. */
  private appError(err: unknown): unknown {
    const mask = (text: string) => maskSecret(text, this.apiKey);
    if (err instanceof Anthropic.APIUserAbortError) return err;
    if (err instanceof Anthropic.APIConnectionTimeoutError) {
      return new LlmProviderError(PROVIDER, 'tempo esgotado');
    }
    if (err instanceof Anthropic.APIConnectionError) {
      return new LlmProviderError(
        PROVIDER,
        `falha de conexão: ${mask(err.message)}`,
      );
    }
    if (!(err instanceof Anthropic.APIError)) return err;
    if (isBillingError(err)) {
      return new InsufficientCreditsError(PROVIDER, mask(err.message));
    }
    return new LlmProviderError(
      PROVIDER,
      `erro ${err.status ?? '?'}: ${mask(err.message)}`,
      err.status,
    );
  }

  async completeJson<T>(req: JsonRequest<T>): Promise<JsonResult<T>> {
    let message: Message;
    try {
      message = await this.transport.create({
        model: req.model,
        max_tokens: req.maxTokens,
        system: req.system,
        messages: [{ role: 'user', content: req.user }],
        output_config: {
          format: { type: 'json_schema', schema: req.jsonSchema.schema },
        },
      });
    } catch (err) {
      throw this.appError(err);
    }
    if (message.stop_reason === 'refusal') throw new LlmRefusalError(PROVIDER);
    if (message.stop_reason === 'max_tokens') {
      throw new LlmInvalidOutputError(PROVIDER, 'resposta cortada em max_tokens');
    }
    // Newer models end with this when the output misses the schema; the
    // installed SDK's StopReason type does not list it yet.
    if ((message.stop_reason as string) === SCHEMA_FAILED) {
      throw new LlmInvalidOutputError(PROVIDER, 'resposta fora do schema pedido');
    }
    return {
      data: parseJsonContent(textOf(message), req.validate, PROVIDER),
      costUsd: costOf(req.model, message),
    };
  }

  async *streamChat(req: ChatRequest): AsyncGenerator<LlmStreamEvent> {
    const { system, messages } = toAnthropicMessages(req.messages);
    const params: MessageCreateParamsNonStreaming = {
      model: req.model,
      max_tokens: CHAT_MAX_TOKENS,
      // The system prompt and the tools repeat on every turn: cache them.
      ...(system
        ? {
            system: [
              { type: 'text', text: system, cache_control: { type: 'ephemeral' } },
            ],
          }
        : {}),
      messages,
      ...(req.tools.length > 0 ? { tools: req.tools.map(toAnthropicTool) } : {}),
    };
    let stream: AnthropicEventStream;
    try {
      stream = this.transport.stream(params, req.signal);
    } catch (err) {
      throw this.appError(err);
    }
    let final: Message | null = null;
    try {
      for await (const event of stream) {
        if (
          event.type === 'content_block_delta' &&
          event.delta.type === 'text_delta'
        ) {
          yield { type: 'text', text: event.delta.text };
        }
      }
      final = await stream.finalMessage();
    } catch (err) {
      throw this.appError(err);
    } finally {
      if (!final) stream.abort();
    }
    const toolCalls = toolCallsOf(final);
    if (toolCalls.length > 0) yield { type: 'tool_calls', toolCalls };
    yield {
      type: 'finish',
      reason: (final.stop_reason && FINISH_REASONS[final.stop_reason]) || 'other',
      costUsd: costOf(req.model, final),
    };
  }
}

export function createAnthropicLlm(apiKey: string): LlmClient {
  const sdk = new Anthropic({ apiKey, timeout: CALL_TIMEOUT_MS });
  return new AnthropicClient(apiKey, {
    create: (params) => sdk.messages.create(params),
    stream: (params, signal) => sdk.messages.stream(params, { signal }),
  });
}
