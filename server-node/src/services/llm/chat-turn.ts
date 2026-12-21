import { LlmFinishReason, LlmStreamEvent, LlmToolCall } from './llm.types';

export interface ChatTurn {
  content: string;
  toolCalls: LlmToolCall[];
  finishReason: LlmFinishReason;
  costUsd: number | null;
}

/** Reads one streamed answer to the end, passing each text piece to onToken. */
export async function collectTurn(
  stream: AsyncIterable<LlmStreamEvent>,
  onToken: (text: string) => void,
): Promise<ChatTurn> {
  let content = '';
  let toolCalls: LlmToolCall[] = [];
  let finishReason: LlmFinishReason = 'other';
  let costUsd: number | null = null;
  for await (const event of stream) {
    if (event.type === 'text') {
      content += event.text;
      onToken(event.text);
    } else if (event.type === 'tool_calls') {
      toolCalls = [...toolCalls, ...event.toolCalls];
    } else {
      finishReason = event.reason;
      costUsd = event.costUsd;
    }
  }
  return { content, toolCalls, finishReason, costUsd };
}
