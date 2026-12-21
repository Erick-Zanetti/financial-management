import { z } from 'zod';

/**
 * The app's neutral chat format. It keeps the shape the web client already
 * stores and resends each turn; each adapter converts it to its provider.
 */
export interface LlmToolCall {
  id: string;
  type: 'function';
  /** `arguments` is the JSON text of the tool input. */
  function: { name: string; arguments: string };
}

export type LlmMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | {
      role: 'assistant';
      content: string | null;
      tool_calls?: LlmToolCall[];
    }
  | { role: 'tool'; tool_call_id: string; content: string };

/** A tool the model may call; `parameters` is its input JSON schema. */
export interface LlmToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export type LlmFinishReason =
  | 'stop'
  | 'tool_calls'
  | 'length'
  | 'refusal'
  | 'other';

export type LlmStreamEvent =
  | { type: 'text'; text: string }
  | { type: 'tool_calls'; toolCalls: LlmToolCall[] }
  | { type: 'finish'; reason: LlmFinishReason; costUsd: number | null };

export interface ChatRequest {
  model: string;
  messages: LlmMessage[];
  tools: LlmToolDefinition[];
  signal?: AbortSignal;
}

export interface JsonRequest<T> {
  model: string;
  system: string;
  user: string;
  /** The JSON schema the provider is asked to follow. */
  jsonSchema: { name: string; schema: Record<string, unknown> };
  /** Validates the parsed answer; a mismatch is an invalid output. */
  validate: z.ZodType<T>;
  maxTokens: number;
}

export interface JsonResult<T> {
  data: T;
  /** USD, or null when the provider or the price table does not tell. */
  costUsd: number | null;
}

/** Everything the app asks of an LLM provider. */
export interface LlmClient {
  completeJson<T>(req: JsonRequest<T>): Promise<JsonResult<T>>;
  streamChat(req: ChatRequest): AsyncIterable<LlmStreamEvent>;
}
