import { defineConfig } from 'vitest/config';

/**
 * Root Vitest config. Each sub-folder (contracts, backend, frontend) owns its
 * own `vitest.config.ts` and is picked up as a separate project, so every
 * package can use its own environment (node, jsdom) and transforms.
 */
export default defineConfig({
  test: {
    projects: ['./*/vitest.config.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
    },
  },
});
