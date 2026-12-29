import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Writes sw.js with the list of built files, so the app opens without a connection. */
function serviceWorker(): Plugin {
  return {
    name: 'gpxsketch-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map'))
      const files = [...new Set(['index.html', ...built, ...readdirSync('public')])].sort()
      const hash = createHash('sha256').update(readFileSync('src/sw.js'))
      for (const f of files) {
        const out = bundle[f]
        hash.update(f)
        if (!out) hash.update(readFileSync(f === 'index.html' ? 'index.html' : `public/${f}`))
        else hash.update(out.type === 'chunk' ? out.code : out.source)
      }
      const source = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// Relative base: the build works at any GitHub Pages path, whatever the repo is called.
export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
  worker: { format: 'es' },
  test: { include: ['src/**/*.test.ts'] },
  build: { chunkSizeWarningLimit: 1500 },
})
