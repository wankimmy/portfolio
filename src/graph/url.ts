/**
 * One URL scheme for the home page graph: `/?node=<id>#star-map`.
 * - Selecting a node pushes that URL (history.pushState), deselecting pushes `/#star-map`, so browser
 *   back/forward walk through selections. The query never collides with Lenis's in-page `#anchor` handling.
 * - Aliases accepted on load and rewritten to the canonical form: `/#knowledge?node=<id>`,
 *   `/#star-map?node=<id>`.
 * - `/knowledge/<id>/` stays the real, prerendered page (no-JS and SEO fallback, and the share link).
 *   Its "Knowledge Universe" links point at nodeUrl(id), which opens this graph focused on the node.
 */
export const GRAPH_SECTION_ID = 'star-map'

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/

export interface LocationLike {
  pathname: string
  search: string
  hash: string
}

export interface ParsedNodeUrl {
  id: string | null
  /** true when the URL used an alias or the node page path, not the canonical form */
  alias: boolean
  /** the URL names a node page (/knowledge/<id>/) rather than the home graph */
  page: boolean
}

const clean = (raw: string | null | undefined, isNode: (id: string) => boolean): string | null => {
  if (!raw) return null
  let decoded: string
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    // A malformed escape ("%", "%25", "a%2", "%E0%A4%A") is not a node id. This runs in the first effect on the
    // page, where a thrown URIError unmounts the whole prerendered tree: a pasted or mangled link must not
    // blank the site. Unknown or hostile values already fall through to "no node"; so does this one.
    return null
  }
  const id = decoded.trim().toLowerCase()
  return ID.test(id) && isNode(id) ? id : null
}

/** Reads the selected node from a URL. Unknown or malformed ids give null. */
export function parseNodeUrl(loc: LocationLike, isNode: (id: string) => boolean): ParsedNodeUrl {
  const page = /^\/knowledge\/([^/]+)\/?$/.exec(loc.pathname)
  if (page) return { id: clean(page[1], isNode), alias: true, page: true }
  if (loc.pathname !== '/' && loc.pathname !== '/index.html') return { id: null, alias: false, page: false }

  const query = clean(new URLSearchParams(loc.search).get('node'), isNode)
  if (query) return { id: query, alias: false, page: false }

  const hash = /^#(?:knowledge|star-map)\?(.*)$/.exec(loc.hash)
  if (hash) return { id: clean(new URLSearchParams(hash[1]).get('node'), isNode), alias: true, page: false }
  return { id: null, alias: false, page: false }
}

/** The canonical home URL for a selection (null: the graph with nothing selected). */
export function nodeUrl(id: string | null): string {
  return id ? `/?node=${encodeURIComponent(id)}#${GRAPH_SECTION_ID}` : `/#${GRAPH_SECTION_ID}`
}

/** The shareable, crawlable page for a node. */
export const nodePageUrl = (id: string): string => `/knowledge/${id}/`
