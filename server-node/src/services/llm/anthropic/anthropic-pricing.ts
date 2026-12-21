interface Price {
  input: number;
  output: number;
  /** Cache reads, when not the usual 0.1× of the input price. */
  cacheRead?: number;
}

/** USD per million tokens. */
const PRICES: Record<string, Price> = {
  'claude-opus-5-6': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-sonnet-5-6': { input: 2, output: 10, cacheRead: 0.1 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-opus-5': { input: 5, output: 25 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
  'claude-sonnet-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-fable-5-2': { input: 8, output: 40, cacheRead: 0.2 },
  'claude-fable-5-1': { input: 10, output: 50, cacheRead: 0.25 },
  'claude-opus-4-8': { input: 5, output: 25 },
  'claude-opus-4-7': { input: 5, output: 25 },
  'claude-opus-4-6': { input: 5, output: 25 },
  'claude-sonnet-4-6': { input: 3, output: 15 },
  'claude-haiku-4-5': { input: 1, output: 5 },
};

const CACHE_WRITE = 1.25;
const CACHE_READ = 0.1;
const MILLION = 1_000_000;

export interface AnthropicUsage {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

/** The cost of one answer in USD, or null for a model outside the price table. */
export function anthropicCostOf(
  model: string,
  usage: AnthropicUsage,
): number | null {
  if (!Object.hasOwn(PRICES, model)) return null;
  const price = PRICES[model];
  const cacheRead = price.cacheRead ?? price.input * CACHE_READ;
  return (
    ((usage.input_tokens ?? 0) * price.input +
      (usage.cache_creation_input_tokens ?? 0) * price.input * CACHE_WRITE +
      (usage.cache_read_input_tokens ?? 0) * cacheRead +
      (usage.output_tokens ?? 0) * price.output) /
    MILLION
  );
}
