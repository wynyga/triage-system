import { QueryClient, type DefaultOptions } from '@tanstack/react-query';
import { ApiRequestError } from './client';

const MAX_RETRIES = 2;

/**
 * Retry network and 5xx failures a couple of times, but never 4xx responses:
 * repeating a request the server rejected cannot succeed.
 */
function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof ApiRequestError && error.isClientError) return false;
  return failureCount < MAX_RETRIES;
}

export function createQueryClient(overrides: DefaultOptions = {}): QueryClient {
  return new QueryClient({
    defaultOptions: {
      ...overrides,
      queries: {
        retry: shouldRetry,
        ...overrides.queries,
      },
      mutations: {
        retry: false,
        ...overrides.mutations,
      },
    },
  });
}
