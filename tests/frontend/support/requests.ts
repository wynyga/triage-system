import { http, type HttpResponseResolver } from 'msw/http';
import { server } from './server';
import { apiUrl } from './apiUrl';

/**
 * Record every request to a route without answering it: a resolver that
 * returns nothing lets MSW fall through to the regular handlers.
 */
export function recordRequests(method: 'get' | 'post' | 'patch', path: string): URL[] {
  const seen: URL[] = [];
  const record: HttpResponseResolver = ({ request }) => {
    seen.push(new URL(request.url));
  };
  server.use(http[method](apiUrl(path), record));
  return seen;
}
