import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: {
    port: 5188,
  },
  preview: {
    port: 4188,
  },
  test: {
    environment: 'node',
    include: ['src/__tests__/**/*.test.ts'],
  },
});
