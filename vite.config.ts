import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Relative base: the build works at any GitHub Pages path, whatever the repo is called.
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  test: { include: ['src/**/*.test.ts'] },
  build: { chunkSizeWarningLimit: 1500 },
})
