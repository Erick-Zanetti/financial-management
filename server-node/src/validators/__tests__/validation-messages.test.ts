import { describe, it, expect, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { REQUIRED_MESSAGE } from '../../config/zod.config';
import { createFinancialReleaseSchema } from '../financial-release.validator';
import { createCategorySchema, updateCategorySchema } from '../category.validator';
import { errorHandler } from '../../middlewares/error-handler.middleware';
import { ActionRegistry } from '../../actions/registry';
import createReleaseAction from '../../actions/create-release.action';

vi.mock('../../config/logger.config', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

// zod 4's English defaults ("Invalid input: expected string, received undefined",
// "Too small: ...") must never be what a person reads.
const ENGLISH_DEFAULT = /Invalid input|expected|received|Too (small|big)|Required/;

function respondTo(err: Error) {
  const json = vi.fn();
  const res = { status: vi.fn().mockReturnValue({ json }) } as unknown as Response;
  errorHandler(err, {} as Request, res, vi.fn() as NextFunction);
  return { status: (res.status as ReturnType<typeof vi.fn>).mock.calls[0][0], body: json.mock.calls[0][0] };
}

function issuesOf(schema: { safeParse: (v: unknown) => { success: boolean; error?: Error } }, input: unknown) {
  const result = schema.safeParse(input);
  expect(result.success).toBe(false);
  return respondTo(result.error as Error);
}

describe('API validation messages (pt-BR)', () => {
  it('reports missing release fields in Portuguese', () => {
    const { status, body } = issuesOf(createFinancialReleaseSchema, {});
    expect(status).toBe(400);
    const byField = Object.fromEntries(
      body.errors.map((e: { field: string; message: string }) => [e.field, e.message]),
    );
    for (const field of ['name', 'value', 'category', 'year', 'month', 'day']) {
      expect(byField[field]).toBe(REQUIRED_MESSAGE);
    }
    for (const { message } of body.errors) {
      expect(message).not.toMatch(ENGLISH_DEFAULT);
    }
  });

  it('uses the explicit messages set on the release schema', () => {
    const { body } = issuesOf(createFinancialReleaseSchema, {
      name: '',
      value: -1,
      type: 'X',
      category: '',
      year: 2026,
      month: 12,
      day: 1,
    });
    const messages = body.errors.map((e: { message: string }) => e.message);
    expect(messages).toEqual(
      expect.arrayContaining([
        'Nome é obrigatório',
        'Valor deve ser maior que zero',
        'Tipo deve ser R (receita) ou E (despesa)',
        'Categoria é obrigatória',
      ]),
    );
  });

  it('translates range errors and custom category rules', () => {
    const tooLong = issuesOf(createCategorySchema, { name: 'x'.repeat(51), type: 'E' });
    expect(tooLong.body.errors[0].message).toMatch(/50 caracteres/);
    expect(tooLong.body.errors[0].message).not.toMatch(ENGLISH_DEFAULT);

    const badParent = issuesOf(updateCategorySchema, { parents: ['nope'] });
    expect(badParent.body.errors[0].message).toBe('ID inválido');

    const split = issuesOf(updateCategorySchema, {
      dashboardSplitBySubcategories: true,
      allowSubcategories: false,
    });
    expect(split.body.errors[0].message).toBe(
      'Separar por subcategorias no dashboard exige permitir subcategorias',
    );
  });

  it('gives the agent Portuguese tool validation errors to relay', async () => {
    const registry = new ActionRegistry([createReleaseAction]);
    const error = await registry.execute('create_release', { name: 'Mercado' }).catch((e) => e);
    expect(error.statusCode).toBe(400);
    expect(error.message).toMatch(/^Invalid input for create_release: /);
    const detail = error.message.replace(/^Invalid input for create_release: /, '');
    expect(detail).not.toMatch(ENGLISH_DEFAULT);
    expect(detail).toContain(`value: ${REQUIRED_MESSAGE}`);

    const wrongType = await registry
      .execute('create_release', { name: 'Mercado', value: 'dez' })
      .catch((e) => e);
    expect(wrongType.message).toMatch(/value: Entrada inválida: esperava um número/);
  });
});
