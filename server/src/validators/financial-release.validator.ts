import { z } from 'zod';
import { FinancialReleaseType, Person } from '../types/financial-release.types.js';

export const financialReleaseSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  value: z.number({
    error: (iss) => (iss.input === undefined ? 'Value is required' : undefined),
  }),
  type: z.enum(FinancialReleaseType, {
    error: (iss) =>
      iss.input === undefined ? 'Type is required' : 'Type must be R or E',
  }),
  person: z.enum(Person, {
    error: (iss) =>
      iss.input === undefined
        ? 'Person is required'
        : 'Person must be ERICK or JULIA',
  }),
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
});

export const financialReleaseUpdateSchema = financialReleaseSchema.partial();

export const queryByTypeSchema = z.object({
  type: z.enum(FinancialReleaseType),
  month: z.string().transform((val) => parseInt(val, 10)).pipe(z.number().int().min(1).max(12)),
  year: z.string().transform((val) => parseInt(val, 10)).pipe(z.number().int().min(2000).max(2100)),
});

export type FinancialReleaseInput = z.infer<typeof financialReleaseSchema>;
export type FinancialReleaseUpdateInput = z.infer<typeof financialReleaseUpdateSchema>;
export type QueryByType = z.infer<typeof queryByTypeSchema>;
