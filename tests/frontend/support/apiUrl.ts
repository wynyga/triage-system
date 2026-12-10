import { config } from '../../../frontend/src/config';

/** Absolute URL of an API path, as the app requests it. */
export function apiUrl(path: string): string {
  return `${config.apiBaseUrl}${path}`;
}
