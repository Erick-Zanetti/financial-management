import { z } from 'zod';
import { LlmInvalidOutputError } from './llm-errors';

function stripFence(content: string): string {
  const trimmed = content.trim();
  if (!trimmed.startsWith('```')) return trimmed;
  return trimmed
    .replace(/^```(?:json)?\s*/, '')
    .replace(/\s*```$/, '')
    .trim();
}

/** Parses a model's JSON answer (markdown fence tolerated) and validates it. */
export function parseJsonContent<T>(
  content: string,
  schema: z.ZodType<T>,
  provider: string,
): T {
  const text = stripFence(content);
  if (!text) throw new LlmInvalidOutputError(provider, 'resposta vazia');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new LlmInvalidOutputError(provider, 'não é JSON');
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new LlmInvalidOutputError(provider, 'fora do schema pedido');
  }
  return parsed.data;
}
