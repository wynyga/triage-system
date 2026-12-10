import { setupWorker } from 'msw/browser';
import { createHandlers } from './handlers';

/** Starts Mock Service Worker in the browser with realistic latency and retry outcomes. */
export async function startWorker(): Promise<void> {
  const worker = setupWorker(...createHandlers({ latencyMs: 300, settleRetryAfterMs: 4_000 }));
  await worker.start({
    // Requests for the app's own files (Vite modules, fonts) pass through untouched.
    onUnhandledFrame: 'bypass',
  });
}
