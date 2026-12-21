import {
  ChatRequest,
  JsonRequest,
  JsonResult,
  LlmClient,
  LlmFinishReason,
  LlmStreamEvent,
  LlmToolDefinition,
} from '../llm.types';
import {
  InsufficientCreditsError,
  LlmProviderError,
  maskSecret,
} from '../llm-errors';
import { parseJsonContent } from '../json-content';
import {
  applyDelta,
  createAccumulator,
  extractDataLines,
  finishAccumulator,
  StreamDelta,
} from './stream-parser';

const PROVIDER = 'OpenRouter';
const API_URL = 'https://openrouter.ai/api/v1/chat/completions';
// Without a timeout, a stuck upstream hangs the turn forever.
const CALL_TIMEOUT_MS = 180000;

type FetchFn = typeof fetch;

interface StreamChunk {
  choices?: Array<{ delta?: StreamDelta; finish_reason?: string | null }>;
  usage?: { cost?: number };
}

interface Completion {
  choices?: Array<{ message?: { content?: string | null } }>;
  usage?: { cost?: number };
}

const FINISH_REASONS: Record<string, LlmFinishReason> = {
  stop: 'stop',
  tool_calls: 'tool_calls',
  length: 'length',
  content_filter: 'refusal',
};

function toOpenAiTool(tool: LlmToolDefinition) {
  return {
    type: 'function' as const,
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  };
}

const costOf = (usage?: { cost?: number }): number | null =>
  typeof usage?.cost === 'number' ? usage.cost : null;

/** The OpenAI chat completions format, sent to OpenRouter with fetch. */
export class OpenRouterClient implements LlmClient {
  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  private async post(
    body: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<Response> {
    const timeout = AbortSignal.timeout(CALL_TIMEOUT_MS);
    const signals = signal ? [timeout, signal] : [timeout];
    try {
      return await this.fetchFn(API_URL, {
        method: 'POST',
        signal: AbortSignal.any(signals),
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      throw new LlmProviderError(
        PROVIDER,
        `falha de conexão: ${maskSecret(msg, this.apiKey)}`,
      );
    }
  }

  private async failure(response: Response): Promise<Error> {
    const text = maskSecret(
      (await response.text().catch(() => '')).slice(0, 300),
      this.apiKey,
    );
    if (response.status === 402) {
      return new InsufficientCreditsError(PROVIDER, text);
    }
    return new LlmProviderError(
      PROVIDER,
      `erro ${response.status}: ${text}`,
      response.status,
    );
  }

  async *streamChat(req: ChatRequest): AsyncGenerator<LlmStreamEvent> {
    const response = await this.post(
      {
        model: req.model,
        messages: req.messages,
        tools: req.tools.map(toOpenAiTool),
        stream: true,
      },
      req.signal,
    );
    if (!response.ok || !response.body) throw await this.failure(response);

    const acc = createAccumulator();
    const decoder = new TextDecoder();
    let buffer = '';
    let reason: LlmFinishReason = 'other';
    let costUsd: number | null = null;
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, rest } = extractDataLines(buffer);
      buffer = rest;
      for (const raw of events) {
        let chunk: StreamChunk;
        try {
          chunk = JSON.parse(raw);
        } catch {
          continue;
        }
        costUsd = costOf(chunk.usage) ?? costUsd;
        const choice = chunk.choices?.[0];
        if (choice?.finish_reason) {
          reason = FINISH_REASONS[choice.finish_reason] ?? 'other';
        }
        if (!choice?.delta) continue;
        const text = applyDelta(acc, choice.delta);
        if (text) yield { type: 'text', text };
      }
    }
    const { toolCalls } = finishAccumulator(acc);
    if (toolCalls.length > 0) yield { type: 'tool_calls', toolCalls };
    yield { type: 'finish', reason, costUsd };
  }

  async completeJson<T>(req: JsonRequest<T>): Promise<JsonResult<T>> {
    const base = {
      model: req.model,
      messages: [
        { role: 'system', content: req.system },
        { role: 'user', content: req.user },
      ],
      max_tokens: req.maxTokens,
    };
    let response = await this.post({
      ...base,
      response_format: {
        type: 'json_schema',
        json_schema: { ...req.jsonSchema, strict: true },
      },
    });
    if (response.status === 400) {
      const text = await response.clone().text().catch(() => '');
      // Models without structured outputs reject json_schema; json_object
      // still asks for JSON and the schema check below does the rest.
      if (text.includes('json_schema')) {
        response = await this.post({
          ...base,
          response_format: { type: 'json_object' },
        });
      }
    }
    if (!response.ok) throw await this.failure(response);

    const completion = (await response.json()) as Completion;
    const content = completion.choices?.[0]?.message?.content ?? '';
    return {
      data: parseJsonContent(content, req.validate, PROVIDER),
      costUsd: costOf(completion.usage),
    };
  }
}

export function createOpenRouterLlm(apiKey: string): LlmClient {
  return new OpenRouterClient(apiKey);
}
