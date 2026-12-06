/**
 * Static generation, after `vite build` (client) and `vite build --ssr` (server bundle in dist-ssr/).
 * Writes every page's HTML with its head tags, plus sitemap.xml, then removes the server bundle.
 * Pattern: https://vite.dev/guide/ssr (pre-rendering / SSG).
 * Run: node scripts/prerender.ts (Node 24 strips the types).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

type Route = { kind: 'home' } | { kind: 'knowledge'; id: string } | { kind: 'not-found' }

interface ServerEntry {
  render: (route: Route) => string
  headFor: (route: Route) => string
  prerenderRoutes: () => { route: Route; file: string; path: string }[]
  sitemapXml: (paths: readonly string[]) => string
}

const root = resolve(import.meta.dirname, '..')
const dist = join(root, 'dist')
const serverDir = join(root, 'dist-ssr')

/** public/ folders nothing references (the old v6 Draco decoder): kept out of the deployable dist/. */
const NOT_SHIPPED = ['draco']
/**
 * The models the magic layer loads (src/magic/MagicRig.ts). Everything else in public/models is a v6 leftover
 * (creatures, the old hero dragon) and stays out of dist/ (the files themselves stay in public/).
 */
export const SHIPPED_MODELS = ['dragon.glb', 'dragon-mobile.glb', 'wizard.glb', 'wizard-mobile.glb', 'staff.glb', 'spellbook.glb']

const HEAD = /<!--head:start-->[\s\S]*?<!--head:end-->/
const APP = '<!--app-->'

/**
 * One page's HTML from the built index.html. The replacements take functions, never strings: a string
 * replacement would interpret `$&`, `$1` or `` $` `` found in a route's summary, title or JSON-LD.
 */
export function renderTemplate(template: string, head: string, app: string): string {
  return template.replace(HEAD, () => head).replace(APP, () => app)
}

async function main(): Promise<void> {
  const server = (await import(pathToFileURL(join(serverDir, 'entry-server.js')).href)) as ServerEntry
  const template = readFileSync(join(dist, 'index.html'), 'utf8')
  if (!HEAD.test(template) || !template.includes(APP)) throw new Error('index.html is missing the head or app placeholder')

  const pages = server.prerenderRoutes()
  for (const { route, file } of pages) {
    const html = renderTemplate(template, server.headFor(route), server.render(route))
    const out = join(dist, file)
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, html)
  }

  const indexable = pages.filter((p) => p.route.kind !== 'not-found').map((p) => p.path)
  writeFileSync(join(dist, 'sitemap.xml'), server.sitemapXml(indexable))

  for (const dir of NOT_SHIPPED) rmSync(join(dist, dir), { recursive: true, force: true })
  const models = join(dist, 'models')
  if (existsSync(models)) {
    for (const entry of readdirSync(models)) if (!SHIPPED_MODELS.includes(entry)) rmSync(join(models, entry), { recursive: true, force: true })
  }
  rmSync(serverDir, { recursive: true, force: true })

  console.log(`prerendered ${String(pages.length)} pages, sitemap with ${String(indexable.length)} urls`)
}

// Importing this module (tests) must not build anything: only the CLI entry runs main.
const entry = process.argv[1]
if (entry && import.meta.url === pathToFileURL(entry).href) await main()

