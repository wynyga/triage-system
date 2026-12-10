/** Base class for every failure of an outgoing HTTP call. */
export abstract class HttpClientError extends Error {
  abstract readonly retryable: boolean;
}

/** The server answered with a non-2xx status. */
export class HttpStatusError extends HttpClientError {
  readonly retryable: boolean;

  constructor(
    readonly status: number,
    readonly url: string,
    readonly responseBody: string,
    /** Parsed `Retry-After` header, in milliseconds. */
    readonly retryAfterMs: number | undefined,
  ) {
    super(`HTTP ${status} from ${url}${responseBody ? `: ${responseBody.slice(0, 200)}` : ''}`);
    this.name = 'HttpStatusError';
    // 429 and 5xx are transient; any other 4xx means the request itself is wrong.
    this.retryable = status === 429 || status >= 500;
  }
}

/** No response within the configured timeout. */
export class HttpTimeoutError extends HttpClientError {
  readonly retryable = true;

  constructor(
    readonly url: string,
    readonly timeoutMs: number,
  ) {
    super(`Request to ${url} timed out after ${timeoutMs} ms`);
    this.name = 'HttpTimeoutError';
  }
}

/** The request never got a response (DNS failure, connection refused, reset...). */
export class HttpNetworkError extends HttpClientError {
  readonly retryable = true;

  constructor(
    readonly url: string,
    cause: unknown,
  ) {
    super(
      `Network error calling ${url}: ${cause instanceof Error ? cause.message : String(cause)}`,
      {
        cause,
      },
    );
    this.name = 'HttpNetworkError';
  }
}

/** A 2xx response whose body is not the JSON we expected. */
export class HttpResponseFormatError extends HttpClientError {
  readonly retryable = false;

  constructor(
    readonly url: string,
    detail: string,
  ) {
    super(`Unexpected response from ${url}: ${detail}`);
    this.name = 'HttpResponseFormatError';
  }
}

/**
 * Parses a `Retry-After` header: either delta-seconds or an HTTP date.
 * Returns undefined when the header is missing or unreadable.
 */
export function parseRetryAfter(
  header: string | null,
  now: number = Date.now(),
): number | undefined {
  if (header === null || header.trim() === '') {
    return undefined;
  }
  const value = header.trim();
  if (/^\d+$/.test(value)) {
    return Number(value) * 1000;
  }
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - now);
}
