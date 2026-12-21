import { z } from 'zod';
import { JsonRequest } from '../llm/llm.types';

/** The connection test's request: a tiny structured answer, a few tokens. */
export const PING_REQUEST: Omit<JsonRequest<{ ok: boolean }>, 'model'> = {
  system: 'Responda apenas com o JSON pedido.',
  user: 'Responda com {"ok": true}.',
  jsonSchema: {
    name: 'ping',
    schema: {
      type: 'object',
      properties: { ok: { type: 'boolean' } },
      required: ['ok'],
      additionalProperties: false,
    },
  },
  validate: z.object({ ok: z.boolean() }),
  maxTokens: 100,
};
