import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  server: {
    port: 5188,
  },
  preview: {
    port: 4188,
  },
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        mario: fileURLToPath(new URL('./mario.html', import.meta.url)),
        wonder: fileURLToPath(new URL('./wonder.html', import.meta.url)),
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/__tests__/**/*.test.ts'],
  },
});
