import { useSyncExternalStore } from 'react';

/**
 * Tiny URL-search-param store. The page has no router, so the filter state
 * lives in `window.location.search` and React subscribes to it directly:
 * shareable links, reload-safe, and Back/Forward work through `popstate`.
 */

// `pushState` does not fire `popstate`, so updates made here announce themselves.
const LOCAL_CHANGE_EVENT = 'app:locationsearchchange';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  window.addEventListener(LOCAL_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(LOCAL_CHANGE_EVENT, onChange);
  };
}

function getSnapshot(): string {
  return window.location.search;
}

/** The current query string (`?a=1`), re-rendering whenever it changes. */
export function useLocationSearch(): string {
  return useSyncExternalStore(subscribe, getSnapshot);
}

/** Apply `update` to the current search params and push a new history entry. */
export function updateLocationSearch(update: (params: URLSearchParams) => void): void {
  const url = new URL(window.location.href);
  update(url.searchParams);
  if (url.search === window.location.search) return;
  window.history.pushState(window.history.state, '', url);
  window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
}
