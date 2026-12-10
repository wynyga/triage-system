import {
  API_ERROR_CODES,
  listMessagesQuerySchema,
  overrideCategoryRequestSchema,
  syncTargetSchema,
  type ApiError,
  type MessageListResponse,
  type MessageView,
  type MetricsOverview,
} from '@triage/contracts';
import { delay } from 'msw';
import { http, HttpResponse } from 'msw/http';
import type { ZodError } from 'zod';
import { config } from '../config';
import { MockStore, type StoreFailure } from './store';

export interface MockHandlerOptions {
  store?: MockStore;
  /** Base URL the handlers listen on. Defaults to the app's own `VITE_API_BASE_URL`. */
  baseUrl?: string;
  /** Artificial latency per request, so loading states are visible in the browser. */
  latencyMs?: number;
  /**
   * When set, a retried sync succeeds this many milliseconds later, the way the
   * backend worker would. Left undefined in tests to keep them deterministic.
   */
  settleRetryAfterMs?: number;
}

function apiError(
  statusCode: number,
  error: string,
  message: string,
  details?: ApiError['details'],
) {
  const body: ApiError = { statusCode, error, message, ...(details ? { details } : {}) };
  return HttpResponse.json(body, { status: statusCode });
}

function validationError(zodError: ZodError) {
  return apiError(
    400,
    API_ERROR_CODES.VALIDATION_ERROR,
    'Request validation failed',
    zodError.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
  );
}

function failure(reason: StoreFailure, conflictMessage: string) {
  return reason === 'NOT_FOUND'
    ? apiError(404, API_ERROR_CODES.NOT_FOUND, 'Message not found')
    : apiError(409, API_ERROR_CODES.CONFLICT, conflictMessage);
}

export function createHandlers(options: MockHandlerOptions = {}) {
  const store = options.store ?? new MockStore();
  const base = options.baseUrl ?? config.apiBaseUrl;
  const latency = async () => {
    if (options.latencyMs) await delay(options.latencyMs);
  };

  return [
    http.get(`${base}/messages`, async ({ request }) => {
      await latency();
      const params = Object.fromEntries(new URL(request.url).searchParams);
      const query = listMessagesQuerySchema.safeParse(params);
      if (!query.success) return validationError(query.error);
      return HttpResponse.json<MessageListResponse>(store.list(query.data));
    }),

    http.get<{ id: string }>(`${base}/messages/:id`, async ({ params }) => {
      await latency();
      const message = store.get(params.id);
      if (!message) return failure('NOT_FOUND', '');
      return HttpResponse.json<MessageView>(message);
    }),

    http.patch<{ id: string }>(`${base}/messages/:id/triage`, async ({ request, params }) => {
      await latency();
      const body = overrideCategoryRequestSchema.safeParse(await request.json().catch(() => null));
      if (!body.success) return validationError(body.error);

      const result = store.overrideCategory(params.id, body.data.category);
      if (!result.ok) {
        return failure(
          result.reason,
          'Triage is still pending; the category cannot be changed yet.',
        );
      }
      return HttpResponse.json<MessageView>(result.message);
    }),

    http.post<{ id: string; target: string }>(
      `${base}/messages/:id/syncs/:target/retry`,
      async ({ params }) => {
        await latency();
        const target = syncTargetSchema.safeParse(params.target);
        if (!target.success) return validationError(target.error);

        const result = store.retrySync(params.id, target.data);
        if (!result.ok) return failure(result.reason, 'Only a failed sync can be retried.');

        if (options.settleRetryAfterMs !== undefined) {
          setTimeout(() => store.completeSync(params.id, target.data), options.settleRetryAfterMs);
        }
        return HttpResponse.json<MessageView>(result.message, { status: 202 });
      },
    ),

    http.get(`${base}/metrics/overview`, async () => {
      await latency();
      return HttpResponse.json<MetricsOverview>(store.metrics());
    }),
  ];
}
