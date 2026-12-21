import { LlmMessage } from '../llm/llm.types';

/** The agent's chat history, in the app's neutral LLM format. */
export type ChatMessage = LlmMessage;

export interface ScreenContext {
  route: string;
  year?: number;
  month?: number;
}

export interface AgentChatRequest {
  messages: ChatMessage[];
  screenContext?: ScreenContext;
  decisions?: Record<string, boolean>;
}

export type AgentEvent =
  | { type: 'token'; content: string }
  | { type: 'assistant_message'; message: ChatMessage }
  | { type: 'tool_message'; message: ChatMessage }
  | { type: 'tool_start'; toolCallId: string; name: string }
  | { type: 'tool_result'; toolCallId: string; ok: boolean }
  | {
      type: 'confirmation_request';
      toolCallId: string;
      name: string;
      args: unknown;
    }
  | { type: 'done' }
  | { type: 'error'; message: string };
