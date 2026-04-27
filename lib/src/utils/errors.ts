/**
 * AppError hierarchy
 * Typed errors that cover every failure mode the app can encounter.
 *
 * Decision table for UI layers:
 *   AuthError (401/403)  → redirect to login / show "session expired"
 *   NotFoundError (404)  → show empty-state or "not found"
 *   ConflictError (409)  → show "already exists" or merge prompt
 *   ValidationError(422) → show field-level errors
 *   RateLimitError (429) → show "try again in N seconds"
 *   NetworkError         → show "no connection" + retry button
 *   ServerError  (5xx)   → show generic "something went wrong" + retry
 *   AppError (base)      → fallback for unexpected errors
 */

import { HttpError } from '../api/client';

// ─── Base ──────────────────────────────────────────────────────────────────────

export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly context?: Record<string, unknown>;
  // ES2022 Error.cause — declare explicitly for older targets
  public readonly cause?: Error;

  constructor(opts: {
    message: string;
    code: string;
    statusCode: number;
    retryable?: boolean;
    context?: Record<string, unknown>;
    cause?: Error;
  }) {
    super(opts.message);
    this.name = 'AppError';
    this.code = opts.code;
    this.statusCode = opts.statusCode;
    this.retryable = opts.retryable ?? false;
    this.context = opts.context;
    this.cause = opts.cause;
  }
}

// ─── Specific error types ──────────────────────────────────────────────────────

/** Session expired, token invalid, or insufficient permissions */
export class AuthError extends AppError {
  constructor(message = 'Sesión expirada. Por favor inicia sesión nuevamente.', cause?: Error) {
    super({ message, code: 'AUTH_ERROR', statusCode: 401, retryable: false, cause });
    this.name = 'AuthError';
  }
}

/** Requested resource does not exist */
export class NotFoundError extends AppError {
  constructor(message = 'El recurso solicitado no existe.', cause?: Error) {
    super({ message, code: 'NOT_FOUND', statusCode: 404, retryable: false, cause });
    this.name = 'NotFoundError';
  }
}

/** Resource already exists (duplicate entry) */
export class ConflictError extends AppError {
  constructor(message = 'Ya existe un registro con esos datos.', cause?: Error) {
    super({ message, code: 'CONFLICT', statusCode: 409, retryable: false, cause });
    this.name = 'ConflictError';
  }
}

/** Request body / params failed server-side validation */
export class ValidationError extends AppError {
  public readonly fields?: Record<string, string[]>;

  constructor(
    message = 'Los datos enviados no son válidos.',
    fields?: Record<string, string[]>,
    cause?: Error,
  ) {
    super({ message, code: 'VALIDATION_ERROR', statusCode: 422, retryable: false, cause });
    this.name = 'ValidationError';
    this.fields = fields;
  }
}

/** Too many requests — includes retry-after seconds */
export class RateLimitError extends AppError {
  public readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds = 60, cause?: Error) {
    super({
      message: `Demasiadas solicitudes. Intenta de nuevo en ${retryAfterSeconds} segundos.`,
      code: 'RATE_LIMIT',
      statusCode: 429,
      retryable: true,
      cause,
    });
    this.name = 'RateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Timeout or no network connection */
export class NetworkError extends AppError {
  constructor(message = 'Sin conexión. Verifica tu red e intenta de nuevo.', cause?: Error) {
    super({ message, code: 'NETWORK_ERROR', statusCode: 0, retryable: true, cause });
    this.name = 'NetworkError';
  }
}

/** Server-side error (5xx) */
export class ServerError extends AppError {
  constructor(statusCode = 500, message = 'Error del servidor. Intenta de nuevo.', cause?: Error) {
    super({ message, code: 'SERVER_ERROR', statusCode, retryable: true, cause });
    this.name = 'ServerError';
  }
}

// ─── Factory — converts HttpError or unknown into typed AppError ──────────────

/**
 * Normalise any thrown value into a typed AppError subclass.
 * Use this in catch blocks across the whole app.
 *
 * @example
 * try {
 *   await inventoryApi.getMyCollections();
 * } catch (e) {
 *   const err = toAppError(e);
 *   if (err instanceof AuthError) router.push('/login');
 * }
 */
export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  if (err instanceof HttpError) {
    const cause = err as unknown as Error;
    switch (true) {
      case err.statusCode === 401 || err.statusCode === 403:
        return new AuthError(err.message, cause);
      case err.statusCode === 404:
        return new NotFoundError(err.message, cause);
      case err.statusCode === 409:
        return new ConflictError(err.message, cause);
      case err.statusCode === 422:
        return new ValidationError(err.message, undefined, cause);
      case err.statusCode === 429:
        return new RateLimitError(60, cause);
      case err.statusCode === 408 || err.statusCode === 0:
        return new NetworkError(err.message, cause);
      case err.statusCode >= 500:
        return new ServerError(err.statusCode, err.message, cause);
      default:
        return new AppError({
          message: err.message,
          code: 'HTTP_ERROR',
          statusCode: err.statusCode,
          retryable: false,
          cause,
        });
    }
  }

  if (err instanceof Error) {
    const isNetwork =
      /network|fetch|failed to fetch|no internet|connection/i.test(err.message) ||
      err.name === 'AbortError';
    if (isNetwork) return new NetworkError(err.message, err);
  }

  const message = err instanceof Error ? err.message : String(err);
  return new AppError({ message, code: 'UNKNOWN', statusCode: 0, retryable: false });
}

/**
 * Returns a safe user-facing message for an error.
 * Never leaks internal details.
 */
export function getUserMessage(err: unknown): string {
  const appErr = toAppError(err);
  return appErr.message;
}

/**
 * Returns true if the error is worth retrying (network flap, server hiccup).
 */
export function isRetryable(err: unknown): boolean {
  return toAppError(err).retryable;
}
