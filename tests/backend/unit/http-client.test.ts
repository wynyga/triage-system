import { afterEach, describe, expect, it, vi } from 'vitest';
import { postJson } from '../../../backend/src/shared/http/http-client.js';
import {
  HttpNetworkError,
  HttpResponseFormatError,
  HttpStatusError,
  HttpTimeoutError,
} from '../../../backend/src/shared/http/http-errors.js';

const URL = 'http://mock.test/v1/pages';

function stubFetch(implementation: typeof fetch) {
  vi.stubGlobal('fetch', vi.fn(implementation));
}

describe('postJson', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the parsed JSON body of a 2xx response', async () => {
    stubFetch(async () => Response.json({ id: 'page-1' }));

    await expect(postJson(URL, { a: 1 }, { timeoutMs: 1000 })).resolves.toEqual({ id: 'page-1' });
  });

  it('maps a 429 to a retryable HttpStatusError with Retry-After', async () => {
    stubFetch(
      async () => new Response('slow down', { status: 429, headers: { 'Retry-After': '2' } }),
    );

    const error = await postJson(URL, {}, { timeoutMs: 1000 }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(HttpStatusError);
    expect(error).toMatchObject({ status: 429, retryAfterMs: 2000, retryable: true });
  });

  it('maps a 400 to a non-retryable HttpStatusError', async () => {
    stubFetch(async () => new Response('bad', { status: 400 }));

    await expect(postJson(URL, {}, { timeoutMs: 1000 })).rejects.toMatchObject({
      status: 400,
      retryable: false,
    });
  });

  it('maps an aborted request to HttpTimeoutError', async () => {
    stubFetch(async () => {
      throw new DOMException('The operation timed out.', 'TimeoutError');
    });

    await expect(postJson(URL, {}, { timeoutMs: 1000 })).rejects.toBeInstanceOf(HttpTimeoutError);
  });

  it('maps a connection failure to HttpNetworkError', async () => {
    stubFetch(async () => {
      throw new TypeError('fetch failed');
    });

    await expect(postJson(URL, {}, { timeoutMs: 1000 })).rejects.toBeInstanceOf(HttpNetworkError);
  });

  it('rejects a 2xx body that is not JSON', async () => {
    stubFetch(async () => new Response('<html>', { status: 200 }));

    await expect(postJson(URL, {}, { timeoutMs: 1000 })).rejects.toBeInstanceOf(
      HttpResponseFormatError,
    );
  });

  it('times out for real against a server that never answers', async () => {
    vi.unstubAllGlobals();
    const { createServer } = await import('node:http');
    const server = createServer(() => undefined);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as { port: number };

    try {
      await expect(
        postJson(`http://127.0.0.1:${port}/`, {}, { timeoutMs: 100 }),
      ).rejects.toBeInstanceOf(HttpTimeoutError);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});
