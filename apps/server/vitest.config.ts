import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
    },
    alias: {
      '@verity/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
    },
  },
});
