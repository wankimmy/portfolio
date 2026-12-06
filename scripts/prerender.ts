/**
 * Static generation, after `vite build` (client) and `vite build --ssr` (server bundle in dist-ssr/).
 * Writes every page's HTML with its head tags, plus sitemap.xml, then removes the server bundle.
 * Pattern: https://vite.dev/guide/ssr (pre-rendering / SSG).
 * Run: node scripts/prerender.ts (Node 24 strips the types).
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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

/**
 * public/ folders only the 3D phase uses. Nothing references them yet, so they stay out of the
 * deployable dist/ (the files themselves stay in public/, owned by the character workers).
 */
const NOT_SHIPPED_YET = ['models', 'textures', 'draco']

const HEAD = /<!--head:start-->[\s\S]*?<!--head:end-->/
const APP = '<!--app-->'

const server = (await import(pathToFileURL(join(serverDir, 'entry-server.js')).href)) as ServerEntry
const template = readFileSync(join(dist, 'index.html'), 'utf8')
if (!HEAD.test(template) || !template.includes(APP)) throw new Error('index.html is missing the head or app placeholder')

const pages = server.prerenderRoutes()
for (const { route, file } of pages) {
  const html = template.replace(HEAD, server.headFor(route)).replace(APP, server.render(route))
  const out = join(dist, file)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, html)
}

const indexable = pages.filter((p) => p.route.kind !== 'not-found').map((p) => p.path)
writeFileSync(join(dist, 'sitemap.xml'), server.sitemapXml(indexable))

for (const dir of NOT_SHIPPED_YET) rmSync(join(dist, dir), { recursive: true, force: true })
rmSync(serverDir, { recursive: true, force: true })

console.log(`prerendered ${String(pages.length)} pages, sitemap with ${String(indexable.length)} urls`)
