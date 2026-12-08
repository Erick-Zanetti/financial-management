import { z } from 'zod';
import { ptBR } from 'zod/locales';

/**
 * Default zod issue messages in pt-BR. zod 4 replaced v3's short defaults ("Required")
 * with English sentences ("Invalid input: expected string, received undefined"); those
 * reach people through API 400 bodies and through the agent, which relays tool
 * validation errors in its (Portuguese) answers.
 *
 * Precedence: a message set on the schema wins, then `customError` (a missing field reads
 * "Campo obrigatório", like v3's "Required"), then zod's pt-BR locale for everything else.
 * Imported once, for its side effect, before any validation runs (see app.ts).
 */
export const REQUIRED_MESSAGE = 'Campo obrigatório';

z.config({
  ...ptBR(),
  customError: (issue) =>
    issue.code === 'invalid_type' && issue.input === undefined ? REQUIRED_MESSAGE : undefined,
});
