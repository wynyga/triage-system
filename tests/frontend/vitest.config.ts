import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'frontend',
    environment: 'jsdom',
    include: ['./**/*.test.{ts,tsx}'],
    setupFiles: ['./support/setup.ts'],
  },
});
