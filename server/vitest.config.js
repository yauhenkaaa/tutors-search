import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
    setupFiles: ['./test/setupEnv.js'],
    globalSetup: ['./test/globalSetup.js'],
    testTimeout: 120000,
    hookTimeout: 120000,
    coverage: {
      provider: 'v8',
      all: true,
      include: ['src/**/*.js'],
      exclude: ['src/index.js'],
      reporter: ['text-summary', 'json-summary'],
      thresholds: {
        lines: 80,
        statements: 80,
      },
    },
  },
});
