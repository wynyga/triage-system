import {
  HttpNetworkError,
  HttpResponseFormatError,
  HttpStatusError,
  HttpTimeoutError,
  parseRetryAfter,
} from './http-errors.js';

export interface PostJsonOptions {
  headers?: Record<string, string>;
  timeoutMs: number;
}

/**
 * POSTs a JSON body and returns the parsed JSON response.
 *
 * Every failure is mapped to a typed error, so callers (and the retry policy) can
 * tell transient problems (timeout, network, 429, 5xx) from permanent ones.
 */
export async function postJson(
  url: string,
  body: unknown,
  options: PostJsonOptions,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        ...options.headers,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(options.timeoutMs),
    });
  } catch (error) {
    throw toRequestError(url, options.timeoutMs, error);
  }

  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    // The timeout signal also covers reading the body.
    throw toRequestError(url, options.timeoutMs, error);
  }

  if (!response.ok) {
    throw new HttpStatusError(
      response.status,
      url,
      text,
      parseRetryAfter(response.headers.get('retry-after')),
    );
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new HttpResponseFormatError(url, 'body is not valid JSON');
  }
}

function toRequestError(url: string, timeoutMs: number, error: unknown): Error {
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return new HttpTimeoutError(url, timeoutMs);
  }
  return new HttpNetworkError(url, error);
}
