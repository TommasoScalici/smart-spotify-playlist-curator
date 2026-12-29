import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      'packages/shared/vitest.config.ts',
      'apps/functions/vitest.config.ts',
      'apps/web/vite.config.ts'
    ]
  }
});
