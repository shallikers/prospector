import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the build works from any folder, including GitHub Pages later.
  base: './',
  test: {
    include: ['tests/unit/**/*.test.ts'],
  },
});
