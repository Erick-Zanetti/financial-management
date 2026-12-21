import { z } from 'zod';
import { AppAction } from './action.types';
import { AppError } from '../middlewares/error-handler.middleware';
import { LlmToolDefinition } from '../services/llm/llm.types';

// Tool parameters describe what callers send, so use the input side of the
// schema (fields with defaults stay optional) and the widely supported draft-7.
export function toJsonSchema(schema: z.ZodTypeAny): Record<string, unknown> {
  return z.toJSONSchema(schema, {
    target: 'draft-7',
    io: 'input',
    unrepresentable: 'any',
  }) as Record<string, unknown>;
}

export class ActionRegistry {
  private readonly actions: Map<string, AppAction>;

  constructor(actions: AppAction[]) {
    this.actions = new Map(actions.map((a) => [a.name, a]));
  }

  get(name: string): AppAction | undefined {
    return this.actions.get(name);
  }

  list(): AppAction[] {
    return Array.from(this.actions.values());
  }

  async execute(name: string, input: unknown): Promise<unknown> {
    const action = this.get(name);
    if (!action) {
      throw new AppError(404, `Unknown action: ${name}`);
    }
    const parsed = action.inputSchema.safeParse(input);
    if (!parsed.success) {
      const detail = parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      throw new AppError(400, `Invalid input for ${name}: ${detail}`);
    }
    return action.run(parsed.data);
  }

  /** The actions as provider-neutral tools; each LLM adapter converts them. */
  toToolDefinitions(): LlmToolDefinition[] {
    return this.list().map((a) => ({
      name: a.name,
      description: a.description,
      parameters: toJsonSchema(a.inputSchema),
    }));
  }
}
