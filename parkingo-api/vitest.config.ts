import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`.
  plugins: [tsconfigPaths()],
  test: {
    env: { JWT_SECRET: 'unit-test-only-key-with-at-least-32-characters' },
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
  },
});
