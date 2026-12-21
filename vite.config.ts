import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  // Relative paths, so the build works from any folder, including GitHub Pages later.
  base: './',
  // Two pages: the stage 0 game, and the look lab where the 3D look is settled.
  // Prospector Classic (mode classic) is the game alone, with no 3D view and no look lab.
  build: {
    outDir: mode === 'classic' ? 'dist-classic' : 'dist',
    rollupOptions: {
      input: mode === 'classic' ? { main: 'index.html' } : { main: 'index.html', lab: 'lab.html' },
    },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
  },
}));
