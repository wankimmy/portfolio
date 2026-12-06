/** Unit tests for the 3D graph's pure parts: URL scheme, search, store transitions, labels, palette, layout. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { graph, getNode } from '../src/knowledge/graph.ts'
import layout from '../src/knowledge/graph.layout.json' with { type: 'json' }
import { CATEGORIES, FILLER_WORDING, type CategoryId } from '../src/knowledge/schema.ts'
import { labelBudget, placeLabels, type LabelCandidate } from '../src/graph/labels.ts'
import { buildModel } from '../src/graph/model.ts'
import { CATEGORY_COLOR, FROST } from '../src/graph/palette.ts'
import { createSearch } from '../src/graph/search.ts'
import { createGraphStore } from '../src/graph/store.ts'
import { nodePageUrl, nodeUrl, parseNodeUrl } from '../src/graph/url.ts'
import { FpsProbe, dprFor, initialTier, lowerTier } from '../src/store/quality.ts'

const isNode = (id: string): boolean => getNode(id) !== undefined
const loc = (href: string) => {
  const u = new URL(href, 'https://example.test')
  return { pathname: u.pathname, search: u.search, hash: u.hash }
}

describe('graph URL scheme', () => {
  it('reads the canonical query form', () => {
    expect(parseNodeUrl(loc('/?node=php#star-map'), isNode)).toEqual({ id: 'php', alias: false, page: false })
  })
  it('accepts the hash aliases and marks them for rewriting', () => {
    expect(parseNodeUrl(loc('/#knowledge?node=docker'), isNode)).toEqual({ id: 'docker', alias: true, page: false })
    expect(parseNodeUrl(loc('/#star-map?node=docker'), isNode)).toEqual({ id: 'docker', alias: true, page: false })
  })
  it('reads the node page path', () => {
    expect(parseNodeUrl(loc('/knowledge/php/'), isNode)).toEqual({ id: 'php', alias: true, page: true })
    expect(parseNodeUrl(loc('/knowledge/php'), isNode).id).toBe('php')
  })
  it('normalises case and ignores unknown, malformed or hostile ids', () => {
    expect(parseNodeUrl(loc('/?node=PHP'), isNode).id).toBe('php')
    expect(parseNodeUrl(loc('/?node=not-a-node'), isNode).id).toBeNull()
    expect(parseNodeUrl(loc('/?node=%3Cscript%3E'), isNode).id).toBeNull()
    expect(parseNodeUrl(loc('/?node=../etc'), isNode).id).toBeNull()
    expect(parseNodeUrl(loc('/?node='), isNode).id).toBeNull()
    expect(parseNodeUrl(loc('/'), isNode).id).toBeNull()
  })
  it('treats an unparseable percent-encoding as no node instead of throwing (URIError)', () => {
    // decodeURIComponent throws on these; parseNodeUrl runs in the graph's first effect, and an uncaught throw
    // there unmounts the whole prerendered page. A mangled link must render the home page, not a white screen.
    for (const raw of ['%', '%25', 'a%2', '%E0%A4%A', '%zz', '%ED%A0%80']) {
      expect(() => parseNodeUrl(loc(`/?node=${raw}#star-map`), isNode), raw).not.toThrow()
      expect(parseNodeUrl(loc(`/?node=${raw}#star-map`), isNode)).toEqual({ id: null, alias: false, page: false })
      expect(parseNodeUrl(loc(`/#knowledge?node=${raw}`), isNode).id).toBeNull()
      expect(parseNodeUrl(loc(`/#star-map?node=${raw}`), isNode).id).toBeNull()
    }
    // a well-formed escape still decodes, and the node page path survives one it cannot read
    expect(parseNodeUrl(loc('/?node=%70hp'), isNode).id).toBe('php')
    expect(parseNodeUrl(loc('/knowledge/%/'), isNode)).toEqual({ id: null, alias: true, page: true })
  })
  it('only reads the query on the home page', () => {
    expect(parseNodeUrl(loc('/other/?node=php'), isNode).id).toBeNull()
  })
  it('builds round-trippable URLs', () => {
    expect(nodeUrl('php')).toBe('/?node=php#star-map')
    expect(nodeUrl(null)).toBe('/#star-map')
    expect(nodePageUrl('php')).toBe('/knowledge/php/')
    for (const n of graph.nodes) expect(parseNodeUrl(loc(nodeUrl(n.id)), isNode).id).toBe(n.id)
  })
})

describe('graph search (Fuse)', () => {
  const search = createSearch(graph.nodes)
  it('finds a node by its label, first', () => {
    expect(search.search('docker')[0]?.id).toBe('docker')
    expect(search.search('Laravel')[0]?.id).toBe('laravel')
  })
  it('tolerates a typo', () => {
    expect(search.search('laravle').map((n) => n.id)).toContain('laravel')
  })
  it('matches category names', () => {
    const ids = search.search('DevOps', 20).map((n) => n.category)
    expect(ids).toContain('devops')
  })
  it('ignores queries under two characters and caps results', () => {
    expect(search.search('')).toEqual([])
    expect(search.search(' a ')).toEqual([])
    expect(search.search('e', 3).length).toBeLessThanOrEqual(3)
    expect(search.search('ai').length).toBeLessThanOrEqual(8)
  })
  it('returns nothing for gibberish', () => {
    expect(search.search('zzqxjv')).toEqual([])
  })
})

describe('graph store transitions', () => {
  const make = () => createGraphStore((id) => getNode(id)?.category).getState
  const nodeIn = (c: CategoryId): string => {
    const n = graph.nodes.find((x) => x.category === c)
    if (!n) throw new Error(`no node in ${c}`)
    return n.id
  }

  it('select pushes the previous selection, back walks it, deselect clears it', () => {
    const get = make()
    get().select('php')
    get().select('laravel')
    get().select('docker')
    expect(get().selectedId).toBe('docker')
    expect(get().stack).toEqual(['php', 'laravel'])
    expect(get().navSource).toBe('ui')
    get().back()
    expect(get().selectedId).toBe('laravel')
    expect(get().navSource).toBe('back')
    get().back()
    get().back()
    expect(get().selectedId).toBeNull()
    get().select('php')
    get().deselect()
    expect(get()).toMatchObject({ selectedId: null, stack: [], cursorId: null })
  })

  it('history navigation does not grow the stack, and pops it when it matches', () => {
    const get = make()
    get().select('php')
    get().select('laravel')
    get().select('php', 'history')
    expect(get().stack).toEqual([])
    get().select('docker', 'history')
    expect(get().stack).toEqual([])
    expect(get().navSource).toBe('history')
  })

  it('re-selecting the same node refocuses without touching history', () => {
    const get = make()
    get().select('php')
    const seq = get().command.seq
    get().select('php')
    expect(get().stack).toEqual([])
    expect(get().command).toEqual({ kind: 'focus', seq: seq + 1 })
  })

  it('ignores unknown ids', () => {
    const get = make()
    get().select('nope')
    expect(get().selectedId).toBeNull()
  })

  it('explore and fullscreen: fullscreen implies explore, exit clears both', () => {
    const get = make()
    get().enterExplore()
    expect(get().explore).toBe(true)
    get().exitExplore()
    expect(get().explore).toBe(false)
    get().setFullscreen(true)
    expect(get()).toMatchObject({ fullscreen: true, explore: true })
    get().setFullscreen(false)
    expect(get()).toMatchObject({ fullscreen: false, explore: true })
    get().setFullscreen(true)
    get().exitExplore()
    expect(get()).toMatchObject({ fullscreen: false, explore: false })
  })

  it('a filter that hides the selection deselects it; choosing a hidden node clears the filter', () => {
    const get = make()
    const fe = nodeIn('frontend')
    get().select(fe)
    get().toggleFilter('frontend')
    expect(get().selectedId).toBe(fe)
    get().toggleFilter('frontend')
    get().toggleFilter('backend')
    expect(get().filter).toEqual(['backend'])
    expect(get().selectedId).toBeNull()
    get().select(fe)
    expect(get().filter).toEqual([])
    expect(get().selectedId).toBe(fe)
  })

  it('collapsing never hides the open node, and selecting reopens its cluster', () => {
    const get = make()
    const ai = nodeIn('ai')
    get().toggleCollapsed('ai')
    expect(get().collapsed).toEqual(['ai'])
    get().select(ai)
    expect(get().collapsed).toEqual([])
    get().setCollapsed(CATEGORIES.map((c) => c.id))
    expect(get().collapsed).not.toContain('ai')
    expect(get().collapsed).toHaveLength(CATEGORIES.length - 1)
  })

  it('camera commands bump the sequence', () => {
    const get = make()
    get().camera('zoomIn')
    get().camera('zoomIn')
    expect(get().command).toEqual({ kind: 'zoomIn', seq: 2 })
  })
})

describe('label placement', () => {
  const cand = (id: string, x: number, y: number, priority: number, pinned = false): LabelCandidate => ({ id, x, y, w: 80, h: 20, r: 6, priority, pinned })

  it('shows fewer labels when zoomed out', () => {
    expect(labelBudget(1.2, 60, false)).toBe(12)
    expect(labelBudget(1, 60, true)).toBe(6)
    expect(labelBudget(0.4, 60, false)).toBe(60)
    const mid = labelBudget(0.7, 60, false)
    expect(mid).toBeGreaterThan(12)
    expect(mid).toBeLessThan(60)
  })

  it('never overlaps, keeps the higher priority and the pinned label', () => {
    const placed = placeLabels([cand('low', 200, 200, 1), cand('high', 210, 205, 5), cand('pin', 205, 202, 0, true), cand('far', 500, 200, 0)], 800, 600, 10)
    expect(placed.map((p) => p.id)).toEqual(['pin', 'far'])
    for (const a of placed)
      for (const b of placed) if (a !== b) expect(a.left + 80 <= b.left || b.left + 80 <= a.left || a.top + 20 <= b.top || b.top + 20 <= a.top).toBe(true)
  })

  it('respects the budget for unpinned labels and drops labels outside the viewport', () => {
    const many = Array.from({ length: 10 }, (_, i) => cand(`n${String(i)}`, 60 + i * 90, 100, i))
    expect(placeLabels(many, 1000, 600, 3)).toHaveLength(3)
    expect(placeLabels([cand('edge', 10, 100, 1), cand('bottom', 300, 590, 1)], 800, 600, 10)).toEqual([])
  })
})

/** WCAG relative luminance contrast. */
const contrast = (a: string, b: string): number => {
  const lum = (hex: string): number => {
    const [r = 0, g = 0, bl = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const la = lum(a)
  const lb = lum(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

describe('palette', () => {
  it('every category colour reaches 3:1 against the frost background (non-text contrast)', () => {
    for (const c of CATEGORIES) expect(contrast(CATEGORY_COLOR[c.id], FROST), c.id).toBeGreaterThanOrEqual(3)
  })
})

describe('precomputed layout', () => {
  it('is fresh: one finite position per node, matching graph.json (run npm run graph:layout)', () => {
    expect(layout.nodes).toBe(graph.nodes.length)
    expect(layout.edges).toBe(graph.edges.length)
    const positions = layout.positions as unknown as Record<string, number[]>
    expect(Object.keys(positions).sort()).toEqual(graph.nodes.map((n) => n.id).sort())
    for (const p of Object.values(positions)) expect(p.every((v) => Number.isFinite(v))).toBe(true)
    const model = buildModel(graph, positions as unknown as Record<string, [number, number, number]>)
    expect(model.precomputed).toBe(true)
  })
})

describe('device quality', () => {
  it('picks a tier from device signals and caps the pixel ratio', () => {
    expect(initialTier({ memory: 8, cores: 8, width: 1440 })).toBe('high')
    expect(initialTier({ memory: 4, cores: 8, width: 1440 })).toBe('medium')
    expect(initialTier({ cores: 8, width: 390 })).toBe('medium')
    expect(initialTier({ memory: 2, width: 1440 })).toBe('low')
    expect(dprFor('high', 3)).toBe(2)
    expect(dprFor('low', 3)).toBe(1)
    expect(dprFor('medium', 0.5)).toBe(1)
    expect(lowerTier('high')).toBe('medium')
    expect(lowerTier('low')).toBe('low')
  })
  it('FpsProbe needs a full window of continuous frames and resets on idle gaps', () => {
    const probe = new FpsProbe(5, 40)
    for (let i = 0; i < 4; i++) expect(probe.feed(40)).toBeNull()
    expect(probe.feed(400)).toBeNull() // idle gap: restart
    for (let i = 0; i < 4; i++) probe.feed(40)
    expect(probe.feed(40)).toBe('slow')
    for (let i = 0; i < 4; i++) probe.feed(16)
    expect(probe.feed(16)).toBe('ok')
  })
})

describe('bundle split (needs a build; skipped without dist/)', () => {
  const assets = join('dist', 'assets')
  const built = existsSync(join('dist', 'index.html')) && existsSync(assets)
  it.skipIf(!built)('the entry chunk never imports three.js eagerly and dev-only code is not shipped', () => {
    const html = readFileSync(join('dist', 'index.html'), 'utf8')
    const entry = /<script type="module"[^>]*src="\/assets\/([^"]+\.js)"/.exec(html)?.[1]
    expect(entry).toBeDefined()
    const files = readdirSync(assets).filter((f) => f.endsWith('.js'))
    const threeChunk = files.find((f) => readFileSync(join(assets, f), 'utf8').includes('WebGLRenderer'))
    expect(threeChunk).toBeDefined()
    expect(threeChunk).not.toBe(entry)
    const main = readFileSync(join(assets, entry ?? ''), 'utf8')
    const staticImports = [...main.matchAll(/(?:^|[;\n])import\s*[^(]*?from\s*"\.\/([^"]+)"/g)].map((m) => m[1])
    expect(staticImports).not.toContain(threeChunk)
    expect(html).not.toContain(threeChunk)
    for (const f of files) {
      const code = readFileSync(join(assets, f), 'utf8')
      expect(code).not.toContain('syntheticGraph')
      // the graph mount counter is injected by e2e/graph.spec.ts only: no debug hook or switch ships
      for (const hook of ['__orbitMounts', '__graphMounts', 'debug=graph', '__graphPerf']) expect(code, `${f} ships ${hook}`).not.toContain(hook)
    }
  })

  it.skipIf(!built)('no prerendered page prints filler ("previous graph", "not stated in the site content", review finding 4)', () => {
    const pages = [join('dist', 'index.html'), ...readdirSync(join('dist', 'knowledge')).map((id) => join('dist', 'knowledge', id, 'index.html'))].filter((p) =>
      existsSync(p),
    )
    expect(pages.length).toBe(graph.nodes.length + 1)
    const offenders = pages.filter((p) => FILLER_WORDING.test(readFileSync(p, 'utf8')))
    expect(offenders).toEqual([])
  })
})
