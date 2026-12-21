import { describe, it, expect } from 'vitest';
import { anthropicCostOf } from '../anthropic-pricing';

describe('anthropicCostOf', () => {
  it('cobra entrada e saída por milhão de tokens', () => {
    expect(
      anthropicCostOf('claude-sonnet-5-5', { input_tokens: 1_000_000, output_tokens: 1_000_000 }),
    ).toBeCloseTo(12);
  });

  it('inclui escrita e leitura de cache', () => {
    // opus 5: entrada 5, escrita 1.25×, leitura 0.1×
    expect(
      anthropicCostOf('claude-opus-5', {
        input_tokens: 0,
        output_tokens: 0,
        cache_creation_input_tokens: 1_000_000,
        cache_read_input_tokens: 1_000_000,
      }),
    ).toBeCloseTo(6.25 + 0.5);
  });

  it('usa o preço de leitura próprio quando o modelo tem', () => {
    expect(
      anthropicCostOf('claude-opus-5-5', { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1_000_000 }),
    ).toBeCloseTo(0.2);
  });

  it.each([
    ['claude-opus-5-6', 0.2],
    ['claude-sonnet-5-6', 0.1],
    ['claude-sonnet-5-5', 0.1],
    ['claude-fable-5-2', 0.2],
    ['claude-fable-5-1', 0.25],
  ])('lê cache de %s pelo preço próprio de %s dólar por milhão', (model, price) => {
    expect(
      anthropicCostOf(model, { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1_000_000 }),
    ).toBeCloseTo(price);
  });

  it('cobra o Fable 5.2 a 8 na entrada e 40 na saída por milhão', () => {
    expect(
      anthropicCostOf('claude-fable-5-2', { input_tokens: 1_000_000, output_tokens: 1_000_000 }),
    ).toBeCloseTo(48);
  });

  it.each([
    ['claude-opus-5-6', 24],
    ['claude-sonnet-5-6', 12],
  ])('cobra o %s por milhão de entrada e saída (total %s)', (model, total) => {
    expect(
      anthropicCostOf(model, { input_tokens: 1_000_000, output_tokens: 1_000_000 }),
    ).toBeCloseTo(total);
  });

  it('modelo sem preço: custo desconhecido', () => {
    expect(anthropicCostOf('claude-desconhecido', { input_tokens: 10, output_tokens: 10 })).toBeNull();
  });
});
