import { z } from 'zod';
import {
  LLM_TASKS,
  LlmTaskId,
  MODEL_ID_PATTERN,
} from '../services/llm/provider-registry';

const modelId = z
  .string()
  .regex(MODEL_ID_PATTERN, 'Modelo: sem espaços, de 1 a 100 caracteres');

export const setActiveSchema = z.object({
  provider: z.string().min(1).max(50),
});

export const updateModelsSchema = z.object({
  models: z.strictObject(
    Object.fromEntries(
      LLM_TASKS.map((task) => [task, modelId.nullable().optional()]),
    ) as Record<LlmTaskId, z.ZodOptional<z.ZodNullable<typeof modelId>>>,
  ),
});

export const setKeySchema = z.object({
  value: z
    .string()
    .trim()
    .regex(
      /^[\x21-\x7E]{8,500}$/,
      'Chave: ASCII sem espaços, de 8 a 500 caracteres',
    ),
});
