import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@metromap/shared': path.resolve(__dirname, 'shared/src/index.ts'),
    },
  },
  test: {
    include: [
      'shared/tests/**/*.test.ts',
      'server/tests/**/*.test.ts',
      'client/tests/**/*.test.{ts,tsx}',
    ],
  },
});
