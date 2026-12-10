/**
 * Runtime configuration, read once from Vite's build-time environment.
 *
 * Vite inlines `import.meta.env.VITE_*` at build time, so changing these values
 * requires a rebuild (the Docker image takes `VITE_API_BASE_URL` as a build argument).
 */

const DEFAULT_API_BASE_URL = 'http://localhost:3000/api';

export interface AppConfig {
  /** Backend base URL without a trailing slash, e.g. `http://localhost:3000/api` or `/api`. */
  readonly apiBaseUrl: string;
  /** Serve fake data from Mock Service Worker instead of calling the backend. */
  readonly enableMsw: boolean;
  /** How often the list and the metrics are refetched while the tab is visible. */
  readonly pollIntervalMs: number;
}

function normaliseBaseUrl(value: string | undefined): string {
  const trimmed = value?.trim();
  return (trimmed || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
}

export const config: AppConfig = {
  apiBaseUrl: normaliseBaseUrl(import.meta.env.VITE_API_BASE_URL),
  enableMsw: import.meta.env.VITE_ENABLE_MSW === 'true',
  pollIntervalMs: 5_000,
};
