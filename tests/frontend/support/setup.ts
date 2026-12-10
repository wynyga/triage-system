import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { resetMockApi, server } from './server';

/*
 * jsdom implements <dialog> and its `open` attribute but not showModal()/close().
 * This shim covers what the app uses: open, close, and the `close` event.
 * Real browsers also make the page inert and restore focus; that is not tested here.
 */
if (typeof HTMLDialogElement.prototype.showModal !== 'function') {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
}

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));

beforeEach(() => resetMockApi());

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

afterAll(() => server.close());
