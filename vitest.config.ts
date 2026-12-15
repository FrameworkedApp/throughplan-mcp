import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
process.env.FICTIONAL_DOOR_SHARED = fileURLToPath(
  new URL('./vendor/shared/agent-tools/index.ts', import.meta.url),
);
export default defineConfig({
  resolve: { alias: { '@throughplan/shared/agent-tools': process.env.FICTIONAL_DOOR_SHARED } },
  test: {
    setupFiles: ['test/temporal-setup.ts'],
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    restoreMocks: true,
  },
});
