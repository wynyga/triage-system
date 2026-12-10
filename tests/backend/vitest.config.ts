import swc from 'unplugin-swc';
import { defineProject } from 'vitest/config';

export default defineProject({
  // SWC instead of Vite's default transform: NestJS needs `emitDecoratorMetadata`, which
  // esbuild/oxc do not emit. Decorator settings come from the nearest tsconfig.json
  // (backend/tsconfig.json for backend sources).
  plugins: [swc.vite({ jsc: { target: 'es2023' } })],
  test: {
    name: 'backend',
    environment: 'node',
    include: ['./**/*.test.ts'],
  },
});
