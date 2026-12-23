import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { buildServiceWorker, hashVersion } from './src/platform/pwa/service-worker.ts'

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? listFiles(full) : [full]
  })
}

/** Writes dist/sw.js precaching every emitted file (see src/pwa/service-worker.ts). */
function taskTreeServiceWorker(): Plugin {
  let outDir = 'dist'
  return {
    name: 'task-tree-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const files = listFiles(outDir)
        .map((f) => relative(outDir, f).split(sep).join('/'))
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map'))
        .sort()
      // Version from every file's CONTENT, so a changed icon or manifest with
      // the same name still refreshes the cache (review E18).
      const version = hashVersion(
        files.map((f) => `${f}:${createHash('sha256').update(readFileSync(join(outDir, f))).digest('hex')}`),
      )
      writeFileSync(join(outDir, 'sw.js'), buildServiceWorker(version, files))
    },
  }
}

export default defineConfig({
  // Relative base: the same build serves from a domain root or a GitHub
  // Pages project path (/Small-Task-Manager/) without reconfiguration.
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version),
  },
  plugins: [react(), tailwindcss(), taskTreeServiceWorker()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/pixi.js') || id.includes('node_modules/@pixi')) return 'pixi'
          return undefined
        },
      },
    },
  },
})
