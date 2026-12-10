import { setupServer } from 'msw/node';
import { createHandlers } from '../../../frontend/src/mocks/handlers';
import { MockStore } from '../../../frontend/src/mocks/store';

/** The same handlers the browser uses, backed by a fresh store for every test. */
export const server = setupServer();

let store = new MockStore();

export function resetMockApi(): void {
  store = new MockStore();
  server.resetHandlers(...createHandlers({ store }));
}

/** The store behind the current test's handlers, to assert on server-side state. */
export function mockStore(): MockStore {
  return store;
}
