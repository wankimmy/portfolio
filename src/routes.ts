import { getNode } from './knowledge/graph.ts'
import { graph } from './knowledge/graph.ts'

export type Route = { kind: 'home' } | { kind: 'knowledge'; id: string } | { kind: 'not-found' }

/** Maps a URL path to a page. Shared by the client (hydration) and the prerender script. */
export function resolveRoute(pathname: string): Route {
  const path = pathname.replace(/index\.html$/, '')
  if (path === '/' || path === '') return { kind: 'home' }
  const match = /^\/knowledge\/([a-z0-9-]+)\/?$/.exec(path)
  if (match?.[1] && getNode(match[1])) return { kind: 'knowledge', id: match[1] }
  return { kind: 'not-found' }
}

/** Every page written at build time, with its output file under dist/. */
export function prerenderRoutes(): { route: Route; file: string; path: string }[] {
  return [
    { route: { kind: 'home' }, file: 'index.html', path: '/' },
    ...graph.nodes.map((n) => ({
      route: { kind: 'knowledge' as const, id: n.id },
      file: `knowledge/${n.id}/index.html`,
      path: n.contentPath,
    })),
    { route: { kind: 'not-found' }, file: '404.html', path: '/404.html' },
  ]
}
