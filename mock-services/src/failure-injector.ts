import type { NextFunction, Request, RequestHandler, Response } from 'express';

export const FAILURE_MODES = ['429', '500', 'timeout'] as const;
export type FailureMode = (typeof FAILURE_MODES)[number];

export interface FailureInjectorOptions {
  /** Share of requests (0..1) that fail at random. */
  failureRate: number;
  /** How long a `timeout` request hangs before the mock gives up with 504. */
  hangMs: number;
  /** Seconds sent in `Retry-After` with a 429. */
  retryAfterSeconds: number;
  /** Injected for tests; returns a number in [0, 1). */
  random?: () => number;
}

/**
 * Picks the outcome for one request: the `X-Mock-Fail` header wins, otherwise a random
 * failure with probability `failureRate`, spread evenly over 429, 500 and timeout.
 */
export function decideFailure(
  header: string | undefined,
  failureRate: number,
  random: () => number = Math.random,
): FailureMode | null {
  const forced = header?.trim().toLowerCase();
  if (forced && (FAILURE_MODES as readonly string[]).includes(forced)) {
    return forced as FailureMode;
  }
  if (random() >= failureRate) {
    return null;
  }
  const index = Math.min(Math.floor(random() * FAILURE_MODES.length), FAILURE_MODES.length - 1);
  return FAILURE_MODES[index] ?? null;
}

/** Express middleware that simulates an unreliable third-party API. */
export function failureInjector(options: FailureInjectorOptions): RequestHandler {
  const random = options.random ?? Math.random;
  return (req: Request, res: Response, next: NextFunction) => {
    const failure = decideFailure(req.header('x-mock-fail'), options.failureRate, random);
    switch (failure) {
      case null:
        next();
        return;
      case '429':
        res
          .status(429)
          .set('Retry-After', String(options.retryAfterSeconds))
          .json({ error: 'rate_limited', message: 'Too many requests (simulated)' });
        return;
      case '500':
        res.status(500).json({ error: 'internal_error', message: 'Internal error (simulated)' });
        return;
      case 'timeout': {
        // Hang past the client's timeout. Stop the timer if the client gives up first.
        const timer = setTimeout(() => {
          if (!res.headersSent) {
            res.status(504).json({ error: 'timeout', message: 'Simulated timeout' });
          }
        }, options.hangMs);
        res.on('close', () => clearTimeout(timer));
        return;
      }
    }
  };
}
