import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { createDevChatProxy } from './server/dev-chat-proxy.ts'
import { projects } from './src/content/projects.ts'
import graph from './src/knowledge/graph.json' with { type: 'json' }
import type { KnowledgeGraph } from './src/knowledge/schema.ts'
import { validateGraph } from './src/knowledge/validate.ts'
import { buildSystemPrompt, HISTORY_REMINDER } from './src/lib/chatPrompt.ts'

/**
 * /api/ollama/chat for `vite` and `vite preview`: the same guard as nginx in production (server/chat-guard.js)
 * adds the system prompt and the reminder and pins the model server-side, then the key is added here. Dev behaves
 * like prod: the handler also answers anything under the prefix (/api/ollama/chat/x) with a 404, checks the
 * Origin and limits each address (server/dev-chat-proxy.ts).
 */
function chatProxy(apiKey: string): Plugin {
  const handler = createDevChatProxy({ apiKey, systemPrompt: buildSystemPrompt, historyReminder: HISTORY_REMINDER })
  return {
    name: 'chat-proxy',
    configureServer(server) {
      server.middlewares.use('/api/ollama/chat', (req, res) => {
        void handler(req, res)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/ollama/chat', (req, res) => {
        void handler(req, res)
      })
    },
  }
}

/** Fails the build when graph.json is invalid (unknown refs, duplicates, self-loops, orphans, bad categories). */
function validateKnowledgeGraph(): Plugin {
  return {
    name: 'validate-knowledge-graph',
    buildStart() {
      const result = validateGraph(graph as KnowledgeGraph, { projectIds: projects.map((p) => p.id), projects })
      if (!result.ok) this.error(`Knowledge graph is invalid:\n${result.errors.join('\n')}`)
    },
  }
}

/**
 * A short hash of the characters' models and stills, put on their URLs as ?v=. They keep their file names, and
 * nginx lets browsers hold them for 7 days, so without it a returning visitor would see the old characters.
 */
const CHARACTER_FILES = [
  ...['dragon', 'dragon-mobile', 'wizard', 'wizard-mobile'].map((name) => `public/models/${name}.glb`),
  ...['frosty', 'wizard'].map((name) => `public/images/fallback/${name}-cutout.webp`),
]
function characterVersion(): string {
  const hash = createHash('sha256')
  for (const file of CHARACTER_FILES) if (existsSync(file)) hash.update(readFileSync(file))
  return hash.digest('hex').slice(0, 8)
}

export default defineConfig(({ mode, isSsrBuild }) => {
  // OLLAMA_API_KEY is deliberately NOT prefixed with VITE_ so it never ships in the client bundle.
  // The dev chat proxy (chatProxy above) adds it server-side; nginx does the same in production.
  const env = loadEnv(mode, process.cwd(), '')
  const ollamaKey = env.OLLAMA_API_KEY || process.env.OLLAMA_API_KEY || ''
  const usePolling = process.env.CHOKIDAR_USEPOLLING === 'true' || env.CHOKIDAR_USEPOLLING === 'true'

  return {
    plugins: [react(), tailwindcss(), validateKnowledgeGraph(), chatProxy(ollamaKey)],
    // Several real pages (/, /knowledge/<id>/, 404): unknown paths must 404, not fall back to index.html.
    appType: 'mpa',
    base: '/',
    define: {
      __HERO_FALLBACK__: JSON.stringify(existsSync('public/images/fallback/wizard-cutout.webp')),
      __CHARACTER_VERSION__: JSON.stringify(characterVersion()),
      __BUILD_YEAR__: JSON.stringify(new Date().getFullYear()),
    },
    // Only the site entry: without this the dev scanner crawls every .html under tools/ and fails.
    optimizeDeps: { entries: ['index.html'] },
    build: {
      outDir: isSsrBuild ? 'dist-ssr' : 'dist',
      assetsDir: 'assets',
      copyPublicDir: !isSsrBuild,
      emptyOutDir: true,
      // three.js, R3F and Drei end up in one lazy shared chunk (loaded by src/three/CanvasHost.tsx), never in
      // the main one; tests/graph-ui.test.ts ("bundle split") checks that. A manual chunk group is NOT used on purpose: it pulls
      // React in with it and makes the main chunk import three.js eagerly. three.js alone is ~650 kB minified.
      chunkSizeWarningLimit: 1000,
    },
    server: {
      watch: usePolling ? { usePolling: true } : undefined,
    },
    preview: { port: 4173, strictPort: true },
    test: {
      include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
      environment: 'node',
    },
  }
})
