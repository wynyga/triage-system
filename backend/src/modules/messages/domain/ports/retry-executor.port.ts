export const RETRY_EXECUTOR = Symbol('RetryExecutor');

export interface FailedAttemptInfo {
  attempt: number;
  error: unknown;
  /** Delay before the next attempt, or null when this was the last one. */
  nextDelayMs: number | null;
}

/** Runs an operation with retries; decides which errors are retryable and how long to wait. */
export interface RetryExecutor {
  execute<T>(
    operation: (attempt: number) => Promise<T>,
    hooks?: { onFailedAttempt?: (failure: FailedAttemptInfo) => void | Promise<void> },
  ): Promise<T>;
}
