import { describe, it, expect } from 'vitest';
import { collectTurn } from '../chat-turn';
import { LlmStreamEvent } from '../llm.types';

async function* events(list: LlmStreamEvent[]): AsyncGenerator<LlmStreamEvent> {
  for (const e of list) yield e;
}

describe('collectTurn', () => {
  it('junta texto, repassa cada pedaço e devolve tool calls e custo', async () => {
    const tokens: string[] = [];
    const tc = { id: 't1', type: 'function' as const, function: { name: 'x', arguments: '{}' } };
    const turn = await collectTurn(
      events([
        { type: 'text', text: 'Ol' },
        { type: 'text', text: 'á' },
        { type: 'tool_calls', toolCalls: [tc] },
        { type: 'finish', reason: 'tool_calls', costUsd: 0.01 },
      ]),
      (t) => tokens.push(t),
    );
    expect(tokens).toEqual(['Ol', 'á']);
    expect(turn).toEqual({ content: 'Olá', toolCalls: [tc], finishReason: 'tool_calls', costUsd: 0.01 });
  });

  it('stream sem finish: motivo other, custo desconhecido', async () => {
    const turn = await collectTurn(events([{ type: 'text', text: 'a' }]), () => undefined);
    expect(turn).toEqual({ content: 'a', toolCalls: [], finishReason: 'other', costUsd: null });
  });
});
