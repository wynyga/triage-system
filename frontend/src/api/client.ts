import { apiErrorSchema, type ApiError } from '@triage/contracts';
import type { ZodType } from 'zod';
import { config } from '../config';

/** Error codes the client adds on top of the backend's `ApiError.error` codes. */
export const CLIENT_ERROR_CODES = {
  NETWORK_ERROR: 'NETWORK_ERROR',
  INVALID_RESPONSE: 'INVALID_RESPONSE',
} as const;

/**
 * Every failed request ends up as this error, so components only need to read
 * `message` (always human-readable) and, when they care, `status` or `code`.
 */
export class ApiRequestError extends Error {
  override readonly name = 'ApiRequestError';

  constructor(
    /** HTTP status code, or 0 when the server could not be reached. */
    readonly status: number,
    /** Backend `ApiError.error` code, or one of `CLIENT_ERROR_CODES`. */
    readonly code: string,
    message: string,
    readonly details?: ApiError['details'],
  ) {
    super(message);
  }

  get isConflict(): boolean {
    return this.status === 409;
  }

  get isClientError(): boolean {
    return this.status >= 400 && this.status < 500;
  }
}

type QueryValue = string | number | undefined;

export interface RequestOptions<T> {
  method?: 'GET' | 'POST' | 'PATCH';
  query?: Record<string, QueryValue>;
  body?: unknown;
  /** Contract schema the response body must match. */
  schema: ZodType<T>;
  signal?: AbortSignal;
}

export function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const search = params.toString();
  return `${config.apiBaseUrl}${path}${search ? `?${search}` : ''}`;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Typed fetch wrapper: JSON in, JSON out, and the response validated against
 * the shared contract so a backend/frontend mismatch fails loudly in one place.
 */
export async function apiRequest<T>(path: string, options: RequestOptions<T>): Promise<T> {
  const { method = 'GET', query, body, schema, signal } = options;

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    // Let TanStack Query see its own cancellations untouched.
    if (signal?.aborted) throw error;
    throw new ApiRequestError(
      0,
      CLIENT_ERROR_CODES.NETWORK_ERROR,
      'Cannot reach the server. Check that the backend is running.',
    );
  }

  const payload = await readJson(response);

  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(payload);
    if (parsed.success) {
      const { error, message, details } = parsed.data;
      throw new ApiRequestError(response.status, error, message, details);
    }
    throw new ApiRequestError(
      response.status,
      `HTTP_${response.status}`,
      `Request failed with status ${response.status}.`,
    );
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiRequestError(
      response.status,
      CLIENT_ERROR_CODES.INVALID_RESPONSE,
      'The server sent a response this dashboard does not understand.',
    );
  }
  return parsed.data;
}

/** Readable message for any thrown value (TanStack Query types errors as `Error`). */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong.';
}
