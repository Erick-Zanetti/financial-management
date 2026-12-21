import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { parseJsonContent } from '../json-content';
import { LlmInvalidOutputError } from '../llm-errors';

const schema = z.object({ ok: z.boolean() });

describe('parseJsonContent', () => {
  it('lê JSON puro', () => {
    expect(parseJsonContent('{"ok":true}', schema, 'X')).toEqual({ ok: true });
  });

  it('tira cerca de markdown', () => {
    expect(parseJsonContent('```json\n{"ok":false}\n```', schema, 'X')).toEqual({ ok: false });
    expect(parseJsonContent('  ```\n{"ok":true}```  ', schema, 'X')).toEqual({ ok: true });
  });

  it('vazio é saída inválida', () => {
    expect(() => parseJsonContent('  ', schema, 'X')).toThrow(LlmInvalidOutputError);
  });

  it('JSON quebrado é saída inválida', () => {
    expect(() => parseJsonContent('{"ok":', schema, 'X')).toThrow(LlmInvalidOutputError);
  });

  it('fora do schema é saída inválida', () => {
    expect(() => parseJsonContent('{"ok":"sim"}', schema, 'X')).toThrow(LlmInvalidOutputError);
  });
});
