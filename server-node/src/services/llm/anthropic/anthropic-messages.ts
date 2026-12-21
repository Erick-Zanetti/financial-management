import type {
  ContentBlockParam,
  MessageParam,
  Tool,
} from '@anthropic-ai/sdk/resources/messages';
import { LlmMessage, LlmToolDefinition } from '../llm.types';

type Role = 'user' | 'assistant';

/** Anthropic accepts tool ids made of letters, digits, `_` and `-` only. */
const toolId = (id: string): string => id.replace(/[^a-zA-Z0-9_-]/g, '_');

function parseInput(raw: string): unknown {
  try {
    const value: unknown = JSON.parse(raw || '{}');
    return value !== null && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function blocksOf(message: Exclude<LlmMessage, { role: 'system' }>): {
  role: Role;
  blocks: ContentBlockParam[];
} {
  if (message.role === 'tool') {
    return {
      role: 'user',
      blocks: [
        {
          type: 'tool_result',
          tool_use_id: toolId(message.tool_call_id),
          content: message.content,
        },
      ],
    };
  }
  if (message.role === 'user') {
    return { role: 'user', blocks: [{ type: 'text', text: message.content }] };
  }
  const text: ContentBlockParam[] = message.content
    ? [{ type: 'text', text: message.content }]
    : [];
  const toolUses: ContentBlockParam[] = (message.tool_calls ?? []).map(
    (tc) => ({
      type: 'tool_use',
      id: toolId(tc.id),
      name: tc.function.name,
      input: parseInput(tc.function.arguments),
    }),
  );
  return { role: 'assistant', blocks: [...text, ...toolUses] };
}

/**
 * The neutral chat as a Messages API request: system messages go to the
 * top-level system, tool results become tool_result blocks of a user turn,
 * and consecutive turns of the same role are merged (empty ones dropped).
 */
export function toAnthropicMessages(messages: LlmMessage[]): {
  system: string;
  messages: Array<MessageParam & { content: ContentBlockParam[] }>;
} {
  const system = messages
    .flatMap((m) => (m.role === 'system' ? [m.content] : []))
    .join('\n\n');
  const turns = messages
    .flatMap((m) => (m.role === 'system' ? [] : [blocksOf(m)]))
    .filter((t) => t.blocks.length > 0)
    .reduce<Array<{ role: Role; content: ContentBlockParam[] }>>(
      (acc, turn) => {
        const last = acc.at(-1);
        if (last && last.role === turn.role) {
          return [
            ...acc.slice(0, -1),
            { role: last.role, content: [...last.content, ...turn.blocks] },
          ];
        }
        return [...acc, { role: turn.role, content: turn.blocks }];
      },
      [],
    );
  return { system, messages: turns };
}

export function toAnthropicTool(tool: LlmToolDefinition): Tool {
  const { $schema: _ignored, ...schema } = tool.parameters;
  return {
    name: tool.name,
    description: tool.description,
    input_schema: schema as Tool['input_schema'],
  };
}
