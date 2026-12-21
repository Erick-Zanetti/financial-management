import { AppError } from '../../middlewares/error-handler.middleware';

/** Replaces every occurrence of the key with `…last4`, so no error carries it. */
export function maskSecret(text: string, secret: string): string {
  if (!secret) return text;
  return text.split(secret).join(`…${secret.slice(-4)}`);
}

/** The provider answered with an error or could not be reached. */
export class LlmProviderError extends AppError {
  constructor(
    provider: string,
    detail: string,
    public readonly providerStatus?: number,
  ) {
    super(502, `${provider}: ${detail}`);
    Object.setPrototypeOf(this, LlmProviderError.prototype);
  }
}

export class InsufficientCreditsError extends AppError {
  constructor(provider: string, detail: string) {
    super(402, `Sem crédito no ${provider}: ${detail}`);
    Object.setPrototypeOf(this, InsufficientCreditsError.prototype);
  }
}

export class LlmRefusalError extends AppError {
  constructor(provider: string) {
    super(502, `O modelo do ${provider} recusou responder.`);
    Object.setPrototypeOf(this, LlmRefusalError.prototype);
  }
}

/** The answer was empty, cut, not JSON or outside the schema. */
export class LlmInvalidOutputError extends AppError {
  constructor(provider: string, detail: string) {
    super(502, `${provider} devolveu uma resposta inválida: ${detail}`);
    Object.setPrototypeOf(this, LlmInvalidOutputError.prototype);
  }
}

export class MissingApiKeyError extends AppError {
  constructor(provider: string) {
    super(400, `Sem chave para ${provider}: salve na tela de Configurações.`);
    Object.setPrototypeOf(this, MissingApiKeyError.prototype);
  }
}
