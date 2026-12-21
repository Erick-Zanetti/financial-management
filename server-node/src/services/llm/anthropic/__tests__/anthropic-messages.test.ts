import { describe, it, expect } from 'vitest';
import { toAnthropicMessages, toAnthropicTool } from '../anthropic-messages';

describe('toAnthropicMessages', () => {
  it('tira o system das mensagens e junta vários em um', () => {
    const out = toAnthropicMessages([
      { role: 'system', content: 'A' },
      { role: 'system', content: 'B' },
      { role: 'user', content: 'oi' },
    ]);
    expect(out.system).toBe('A\n\nB');
    expect(out.messages).toEqual([{ role: 'user', content: [{ type: 'text', text: 'oi' }] }]);
  });

  it('assistant com tool calls vira blocos text + tool_use com input parseado', () => {
    const out = toAnthropicMessages([
      { role: 'user', content: 'cria' },
      {
        role: 'assistant',
        content: 'Vou criar.',
        tool_calls: [
          { id: 'toolu_1', type: 'function', function: { name: 'create_release', arguments: '{"name":"x"}' } },
        ],
      },
      { role: 'tool', tool_call_id: 'toolu_1', content: '{"ok":true}' },
    ]);
    expect(out.messages).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'cria' }] },
      {
        role: 'assistant',
        content: [
          { type: 'text', text: 'Vou criar.' },
          { type: 'tool_use', id: 'toolu_1', name: 'create_release', input: { name: 'x' } },
        ],
      },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: '{"ok":true}' }] },
    ]);
  });

  it('vários tool results seguidos e uma fala do usuário vão na mesma mensagem user', () => {
    const out = toAnthropicMessages([
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          { id: 'a', type: 'function', function: { name: 'x', arguments: '{}' } },
          { id: 'b', type: 'function', function: { name: 'y', arguments: '' } },
        ],
      },
      { role: 'tool', tool_call_id: 'a', content: '1' },
      { role: 'tool', tool_call_id: 'b', content: '2' },
      { role: 'user', content: 'e aí?' },
    ]);
    expect(out.messages).toEqual([
      {
        role: 'assistant',
        content: [
          { type: 'tool_use', id: 'a', name: 'x', input: {} },
          { type: 'tool_use', id: 'b', name: 'y', input: {} },
        ],
      },
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 'a', content: '1' },
          { type: 'tool_result', tool_use_id: 'b', content: '2' },
          { type: 'text', text: 'e aí?' },
        ],
      },
    ]);
  });

  it('pula assistant vazio e argumentos que não são JSON viram {}', () => {
    const out = toAnthropicMessages([
      { role: 'user', content: 'oi' },
      { role: 'assistant', content: null },
      { role: 'assistant', content: '', tool_calls: [{ id: 'c', type: 'function', function: { name: 'z', arguments: '{quebrado' } }] },
    ]);
    expect(out.messages).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'oi' }] },
      { role: 'assistant', content: [{ type: 'tool_use', id: 'c', name: 'z', input: {} }] },
    ]);
  });

  it('ids de outro provedor com caracteres fora do padrão ficam válidos e casam com o resultado', () => {
    const out = toAnthropicMessages([
      { role: 'assistant', content: null, tool_calls: [{ id: 'call:1.2', type: 'function', function: { name: 'x', arguments: '{}' } }] },
      { role: 'tool', tool_call_id: 'call:1.2', content: 'r' },
    ]);
    expect(out.messages[0].content).toEqual([{ type: 'tool_use', id: 'call_1_2', name: 'x', input: {} }]);
    expect(out.messages[1].content).toEqual([{ type: 'tool_result', tool_use_id: 'call_1_2', content: 'r' }]);
  });
});

describe('toAnthropicTool', () => {
  it('usa parameters como input_schema, sem $schema', () => {
    expect(
      toAnthropicTool({
        name: 'n',
        description: 'd',
        parameters: { $schema: 'http://json-schema.org/draft-07/schema#', type: 'object', properties: {} },
      }),
    ).toEqual({ name: 'n', description: 'd', input_schema: { type: 'object', properties: {} } });
  });
});
