import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { createMockApp } from './app.js';

const envFile = resolve(import.meta.dirname, '../../.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const env = z
  .object({
    MOCK_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    MOCK_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0.3),
    // The mock hangs twice as long as the backend waits, so a `timeout` is always a timeout.
    INTEGRATION_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  })
  .parse(process.env);

const app = createMockApp({
  failureRate: env.MOCK_FAILURE_RATE,
  hangMs: env.INTEGRATION_TIMEOUT_MS * 2,
  retryAfterSeconds: 1,
  log: (line) => console.log(`[mock-services] ${line}`),
});

const server = app.listen(env.MOCK_PORT, () => {
  console.log(
    `[mock-services] listening on port ${env.MOCK_PORT} (failure rate ${env.MOCK_FAILURE_RATE})`,
  );
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    // Hanging "timeout" requests would keep the server open; do not wait for them.
    server.closeAllConnections();
  });
}
