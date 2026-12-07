/** Unit tests for the 3D graph's pure parts: URL scheme, search, store transitions, labels, palette, layout. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { graph, getNode } from '../src/knowledge/graph.ts'
import layout from '../src/knowledge/graph.layout.json' with { type: 'json' }
import { CATEGORIES, FILLER_WORDING, type CategoryId } from '../src/knowledge/schema.ts'
import { fitTurn, fitView, framePortrait, type Framing, type Vec3 } from '../src/graph/framing.ts'
import { labelBudget, placeLabels, type LabelCandidate } from '../src/graph/labels.ts'
import { buildModel } from '../src/graph/model.ts'
import { DIM_ON_DARK, LOGO_HEX, type LogoId } from '../src/content/logos.ts'
import { CATEGORY_COLOR, CATEGORY_COLOR_DARK, GRAPH_PALETTE, GROUND } from '../src/graph/palette.ts'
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
  it('every category colour reaches 3:1 against the white graph ground (non-text contrast)', () => {
    for (const c of CATEGORIES) expect(contrast(CATEGORY_COLOR[c.id], GROUND), c.id).toBeGreaterThanOrEqual(3)
  })
})

describe('dark mode palette (owner, 2026-12-07)', () => {
  const css = readFileSync(join('src', 'styles.css'), 'utf8')
  // the dark tokens: the one block that starts with the selector, up to its closing brace
  const block = /:root\[data-theme='dark'\] \{([^}]+)\}/.exec(css)?.[1] ?? ''
  const token = (name: string): string => new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(block)?.[1] ?? ''
  const night = GRAPH_PALETTE.dark

  it('the graph draws in the dark tokens of the stylesheet: ground, ink, the one blue and the six group colours', () => {
    expect(night.ground).toBe(token('color-white'))
    expect(night.edge).toBe(token('color-ink'))
    expect(night.accent).toBe(token('color-blue'))
    expect(night.category).toBe(CATEGORY_COLOR_DARK)
    for (const c of CATEGORIES) expect(CATEGORY_COLOR_DARK[c.id], c.id).toBe(token(`cat-${c.id}`))
    expect(GRAPH_PALETTE.light).toEqual({ category: CATEGORY_COLOR, accent: '#26419e', edge: '#14161b', ground: '#ffffff' })
  })

  it('every lifted group colour reaches 4.5:1 on the dark ground, and each stays its own hue', () => {
    for (const c of CATEGORIES) expect(contrast(CATEGORY_COLOR_DARK[c.id], night.ground), c.id).toBeGreaterThanOrEqual(4.5)
    expect(new Set(Object.values(CATEGORY_COLOR_DARK)).size).toBe(CATEGORIES.length)
  })

  it('every text and ground pair of the dark tokens passes WCAG AA', () => {
    const grounds = ['color-white', 'color-mist', 'color-panel'].map(token)
    for (const ground of grounds) {
      // ink and body copy: 4.5:1; the second headline voice is large text only (24px and up): 3:1
      expect(contrast(token('color-ink'), ground), `ink on ${ground}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(token('color-soft'), ground), `soft on ${ground}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(token('color-blue'), ground), `blue on ${ground}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(token('color-tone'), ground), `tone on ${ground}`).toBeGreaterThanOrEqual(4.5)
    }
    // what stands on the blue, the ink and the soft grounds (a primary button, a hovered sticker, a pressed one) is the ground colour
    for (const fill of ['color-blue', 'color-ink', 'color-soft']) expect(contrast(token('color-white'), token(fill)), `ground on ${fill}`).toBeGreaterThanOrEqual(4.5)
  })

  it('a brand mark under 3:1 on the dark ground is marked for the light outline, and no other', () => {
    const ids = Object.keys(LOGO_HEX) as LogoId[]
    for (const id of ids) expect(DIM_ON_DARK.has(id), id).toBe(contrast(LOGO_HEX[id].toLowerCase(), night.ground) < 3)
    for (const id of ['aws', 'nextjs', 'expo', 'cursor', 'github', 'threejs', 'ollama', 'mqtt', 'nodered', 'mariadb', 'sqlite'] as const) expect(DIM_ON_DARK.has(id), id).toBe(true)
    for (const id of ['laravel', 'vue', 'react', 'docker', 'typescript', 'redis', 'claude'] as const) expect(DIM_ON_DARK.has(id), id).toBe(false)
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

describe('overview framing for a tall stage (fix round 3, finding 9)', () => {
  const points = Object.values(layout.positions as unknown as Record<string, Vec3>)
  const FOV = 40 // GraphScene's camera
  const aspect = 390 / 591 // the phone stage: 70svh of an 844 px screen
  /** What a real camera placed the way GraphScene places it sees: the points' bounds in NDC (-1..1). */
  const seen = (f: Framing): { x0: number; x1: number; y0: number; y1: number } => {
    const cam = new PerspectiveCamera(FOV, aspect, 1, 6000)
    cam.position.set(f.center[0] + f.dir[0] * f.distance, f.center[1] + f.dir[1] * f.distance, f.center[2] + f.dir[2] * f.distance)
    cam.lookAt(new Vector3(...f.center))
    cam.updateMatrixWorld()
    const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }
    for (const p of points) {
      const v = new Vector3(...p).project(cam)
      b.x0 = Math.min(b.x0, v.x)
      b.x1 = Math.max(b.x1, v.x)
      b.y0 = Math.min(b.y0, v.y)
      b.y1 = Math.max(b.y1, v.y)
    }
    return b
  }

  it('the real layout: every topic inside the stage, centred, and it covers well over half the height', () => {
    const f = framePortrait(points, aspect, FOV)
    const b = seen(f)
    for (const edge of [b.x0, b.x1, b.y0, b.y1]) expect(Math.abs(edge)).toBeLessThanOrEqual(0.9)
    expect(Math.abs(b.x0 + b.x1) / 2, 'centred side to side').toBeLessThan(0.02)
    expect(Math.abs(b.y0 + b.y1) / 2, 'centred top to bottom').toBeLessThan(0.02)
    expect((b.y1 - b.y0) / 2, 'height covered').toBeGreaterThan(0.55)
    expect((b.x1 - b.x0) / 2, 'width covered').toBeGreaterThan(0.7)
    // what the function reports is what the camera sees
    expect(f.height).toBeCloseTo((b.y1 - b.y0) / 2, 3)
    expect(f.width).toBeCloseTo((b.x1 - b.x0) / 2, 3)
    expect(Math.hypot(...f.dir)).toBeCloseTo(1, 6)
  })

  // Fix round 4: the overview was fitted for the side it opens from only. Turned a quarter of the way round, the
  // cloud's long side lay across the narrow stage and reached past its clear part.
  it('turned all the way round about the point it looks at, from the same distance, every topic stays inside the stage', () => {
    const f = framePortrait(points, aspect, FOV)
    let widest = 0
    for (let deg = 0; deg < 360; deg += 3) {
      const a = (deg * Math.PI) / 180
      const dir: Vec3 = [f.dir[0] * Math.cos(a) + f.dir[2] * Math.sin(a), f.dir[1], f.dir[2] * Math.cos(a) - f.dir[0] * Math.sin(a)]
      const b = seen({ ...f, dir })
      widest = Math.max(widest, -b.x0, b.x1, -b.y0, b.y1)
    }
    expect(widest, 'how far toward an edge the outermost topic reaches, at its worst').toBeLessThanOrEqual(0.92)
    // and it is no farther than that needs: somewhere on the way round the cloud comes near the edge
    expect(widest).toBeGreaterThan(0.84)
    expect(fitTurn(points, f.dir, aspect, FOV).distance).toBeCloseTo(f.distance, 6)
  })

  it('the defect it replaces: the same cloud seen from the front (the wide-screen direction) is a low band', () => {
    const front = fitView(points, [0.28, 0.32, 1], aspect, FOV, 0.88, 6)
    const b = seen(front)
    expect((b.y1 - b.y0) / 2).toBeLessThan(0.4)
    expect(framePortrait(points, aspect, FOV).height).toBeGreaterThan(front.height * 1.5)
  })

  it('a single topic (every other category hidden) still gives a finite camera', () => {
    const f = framePortrait([[10, 20, 30]], aspect, FOV)
    expect(Number.isFinite(f.distance) && f.distance > 0).toBe(true)
    expect(f.center.map((v) => Math.round(v))).toEqual([10, 20, 30])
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
