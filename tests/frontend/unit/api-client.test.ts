import { messageViewSchema } from '@triage/contracts';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { ApiRequestError, apiRequest, buildUrl } from '../../../frontend/src/api/client';
import { apiUrl } from '../support/apiUrl';
import { server } from '../support/server';

async function captureError(promise: Promise<unknown>): Promise<ApiRequestError> {
  const error: unknown = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiRequestError)) throw new Error('Expected an ApiRequestError');
  return error;
}

describe('API client', () => {
  it('builds URLs from the base URL and skips empty query values', () => {
    expect(buildUrl('/messages', { page: 2, urgency: undefined, category: '' })).toBe(
      apiUrl('/messages?page=2'),
    );
  });

  it('turns an ApiError body into an ApiRequestError with its message and code', async () => {
    const error = await captureError(
      apiRequest('/messages/unknown', { schema: messageViewSchema }),
    );
    expect(error.status).toBe(404);
    expect(error.code).toBe('NOT_FOUND');
    expect(error.message).toBe('Message not found');
  });

  it('falls back to a generic message when the error body is not an ApiError', async () => {
    server.use(http.get(apiUrl('/broken'), () => new HttpResponse('Bad gateway', { status: 502 })));
    const error = await captureError(apiRequest('/broken', { schema: messageViewSchema }));
    expect(error.status).toBe(502);
    expect(error.message).toBe('Request failed with status 502.');
  });

  it('rejects a 2xx response that does not match the contract', async () => {
    server.use(http.get(apiUrl('/odd'), () => HttpResponse.json({ id: 'not-a-message' })));
    const error = await captureError(apiRequest('/odd', { schema: messageViewSchema }));
    expect(error.code).toBe('INVALID_RESPONSE');
  });

  it('reports an unreachable server as a network error', async () => {
    server.use(http.get(apiUrl('/down'), () => HttpResponse.error()));
    const error = await captureError(apiRequest('/down', { schema: messageViewSchema }));
    expect(error.status).toBe(0);
    expect(error.code).toBe('NETWORK_ERROR');
  });
});
