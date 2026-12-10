import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HttpNetworkError,
  HttpStatusError,
  HttpTimeoutError,
  parseRetryAfter,
} from '../../../backend/src/shared/http/http-errors.js';
import { RetryPolicy, type FailedAttempt } from '../../../backend/src/shared/retry/retry-policy.js';

const status = (code: number, retryAfterMs?: number) =>
  new HttpStatusError(code, 'http://mock/test', '', retryAfterMs);

/** Operation that fails with the given errors in order, then succeeds. */
function failingThen<T>(errors: Error[], value: T) {
  return vi.fn(async () => {
    const error = errors.shift();
    if (error) {
      throw error;
    }
    return value;
  });
}

describe('RetryPolicy', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // random() = 0.5 makes the jittered delay exactly half of the cap.
  const policy = (maxAttempts = 4) =>
    new RetryPolicy({ maxAttempts, baseDelayMs: 100, maxDelayMs: 10_000, random: () => 0.5 });

  it.each([
    ['429', status(429)],
    ['500', status(500)],
    ['503', status(503)],
    ['a timeout', new HttpTimeoutError('http://mock/test', 5000)],
    ['a network error', new HttpNetworkError('http://mock/test', new Error('ECONNREFUSED'))],
  ])('retries after %s and then succeeds', async (_label, error) => {
    const operation = failingThen([error], 'ok');

    const promise = policy().execute(operation);
    await vi.runAllTimersAsync();

    await expect(promise).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('uses exponential backoff with jitter between attempts', async () => {
    const failures: FailedAttempt[] = [];
    const operation = failingThen([status(500), status(500), status(500)], 'ok');

    const promise = policy().execute(operation, { onFailedAttempt: (f) => void failures.push(f) });
    await vi.runAllTimersAsync();
    await promise;

    // caps 100, 200, 400 -> half of each with random() = 0.5
    expect(failures.map((f) => f.nextDelayMs)).toEqual([50, 100, 200]);
  });

  it('honours Retry-After instead of the computed backoff', async () => {
    const operation = failingThen([status(429, 3_000)], 'ok');

    const promise = policy().execute(operation);
    await vi.advanceTimersByTimeAsync(2_999);
    expect(operation).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    await expect(promise).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('caps a huge Retry-After at maxDelayMs', () => {
    expect(policy().delayAfter(1, status(429, 3_600_000))).toBe(10_000);
  });

  it.each([400, 401, 404, 422])('does not retry HTTP %i', async (code) => {
    const operation = failingThen([status(code)], 'ok');

    await expect(policy().execute(operation)).rejects.toMatchObject({ status: code });
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it('does not retry unknown errors', async () => {
    const operation = failingThen([new TypeError('bug')], 'ok');

    await expect(policy().execute(operation)).rejects.toThrow('bug');
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it('stops after maxAttempts and rethrows the last error', async () => {
    const failures: FailedAttempt[] = [];
    const operation = failingThen([status(500), status(502), status(503)], 'never');

    const promise = policy(3).execute(operation, { onFailedAttempt: (f) => void failures.push(f) });
    const assertion = expect(promise).rejects.toMatchObject({ status: 503 });
    await vi.runAllTimersAsync();
    await assertion;

    expect(operation).toHaveBeenCalledTimes(3);
    expect(failures.map((f) => [f.attempt, f.nextDelayMs === null])).toEqual([
      [1, false],
      [2, false],
      [3, true],
    ]);
  });

  it('passes the attempt number to the operation', async () => {
    const seen: number[] = [];
    const promise = policy(3).execute(async (attempt) => {
      seen.push(attempt);
      if (attempt < 3) {
        throw status(500);
      }
      return attempt;
    });
    await vi.runAllTimersAsync();

    await expect(promise).resolves.toBe(3);
    expect(seen).toEqual([1, 2, 3]);
  });

  it('rejects an invalid maxAttempts', () => {
    expect(() => new RetryPolicy({ maxAttempts: 0, baseDelayMs: 100 })).toThrow(RangeError);
  });
});

describe('parseRetryAfter', () => {
  it('reads delta-seconds', () => {
    expect(parseRetryAfter('2')).toBe(2_000);
  });

  it('reads an HTTP date', () => {
    const now = Date.parse('2026-11-30T10:00:00Z');

    expect(parseRetryAfter('Mon, 30 Nov 2026 10:00:05 GMT', now)).toBe(5_000);
  });

  it.each([null, '', 'soon'])('returns undefined for %j', (header) => {
    expect(parseRetryAfter(header)).toBeUndefined();
  });
});
