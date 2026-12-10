import { HttpClientError, HttpStatusError } from '../http/http-errors.js';

export interface RetryPolicyOptions {
  /** Total attempts, including the first one. */
  maxAttempts: number;
  /** Delay cap for attempt 2; doubles on every further attempt. */
  baseDelayMs: number;
  /** Upper bound for a single wait, also applied to `Retry-After`. */
  maxDelayMs?: number;
  /** Decides whether an error is worth another attempt. */
  isRetryable?: (error: unknown) => boolean;
  /** Server-requested wait (e.g. `Retry-After`), in milliseconds. */
  retryAfterMs?: (error: unknown) => number | undefined;
  /** Injected for tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Injected for tests; returns a number in [0, 1). */
  random?: () => number;
}

export interface FailedAttempt {
  attempt: number;
  error: unknown;
  /** Delay before the next attempt, or null when no attempt follows. */
  nextDelayMs: number | null;
}

export interface RetryHooks {
  onFailedAttempt?: (failure: FailedAttempt) => void | Promise<void>;
}

const DEFAULT_MAX_DELAY_MS = 30_000;

/** Retries typed HTTP errors that are transient: timeouts, network errors, 429 and 5xx. */
export function isTransientError(error: unknown): boolean {
  return error instanceof HttpClientError && error.retryable;
}

export function retryAfterOf(error: unknown): number | undefined {
  return error instanceof HttpStatusError ? error.retryAfterMs : undefined;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Retry loop with exponential backoff and full jitter
 * (delay = random(0, min(maxDelay, base * 2^(attempt - 1)))).
 * A server-provided `Retry-After` replaces the jittered delay, capped at `maxDelayMs`.
 */
export class RetryPolicy {
  private readonly maxDelayMs: number;
  private readonly isRetryable: (error: unknown) => boolean;
  private readonly retryAfterMs: (error: unknown) => number | undefined;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly random: () => number;

  constructor(private readonly options: RetryPolicyOptions) {
    if (!Number.isInteger(options.maxAttempts) || options.maxAttempts < 1) {
      throw new RangeError('maxAttempts must be an integer >= 1');
    }
    this.maxDelayMs = options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
    this.isRetryable = options.isRetryable ?? isTransientError;
    this.retryAfterMs = options.retryAfterMs ?? retryAfterOf;
    this.sleep = options.sleep ?? defaultSleep;
    this.random = options.random ?? Math.random;
  }

  /** Delay before attempt `attempt + 1`, after `attempt` failed. */
  delayAfter(attempt: number, error: unknown): number {
    const requested = this.retryAfterMs(error);
    if (requested !== undefined) {
      return Math.min(requested, this.maxDelayMs);
    }
    const ceiling = Math.min(this.maxDelayMs, this.options.baseDelayMs * 2 ** (attempt - 1));
    return Math.floor(this.random() * ceiling);
  }

  /**
   * Runs `operation` until it succeeds, fails with a non-retryable error, or runs out of
   * attempts. The last error is rethrown unchanged.
   */
  async execute<T>(operation: (attempt: number) => Promise<T>, hooks: RetryHooks = {}): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await operation(attempt);
      } catch (error) {
        const willRetry = attempt < this.options.maxAttempts && this.isRetryable(error);
        const nextDelayMs = willRetry ? this.delayAfter(attempt, error) : null;
        await hooks.onFailedAttempt?.({ attempt, error, nextDelayMs });
        if (nextDelayMs === null) {
          throw error;
        }
        await this.sleep(nextDelayMs);
      }
    }
  }
}
