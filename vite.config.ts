import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the build works from any folder, including GitHub Pages later.
  base: './',
  // Two pages: the stage 0 game, and the look lab where the 3D look is settled.
  build: {
    rollupOptions: {
      input: { main: 'index.html', lab: 'lab.html', itemPreview: 'itemPreview.html' },
    },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
  },
});
