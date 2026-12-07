/** Shared Playwright helpers for the specs: the suite's own `test` (it enters past the intro), and the magic layer's probes. */
import { test as base, type Browser, type BrowserContext, type Page } from '@playwright/test'

/**
 * The intro is on every load and refresh of the home page on a desktop (owner, 2026-12-07; it was the first visit
 * only, and the suite then ran as a "returning visitor" through a stored flag the page no longer reads).
 *
 * So every spec imports `test` from this file. After each page.goto() and page.reload() it does what a visitor
 * who wants the page does: it waits until the page has decided (data-intro on <html>, set by MagicHost) and, if
 * the intro is shown, turns the mouse wheel, which skips it (src/magic/IntroOverlay.tsx: "scrolling skips"). The
 * turn is of no distance, so the page stays at the top.
 * The wheel and not a click or Escape: a click or a key is a gesture that starts the audio context (and under
 * Playwright even Escape is one, because page.evaluate() runs as a user gesture), and a click puts the pointer on
 * the page; the sound and hover tests count both. A wheel is never an audio gesture (src/magic/sound.ts).
 * As after Skip, focus is then on the skip link, unseen until a key is pressed. Phones, reduced motion, a link
 * with a hash, Back and Forward and the topic pages have no intro, and nothing is done there.
 *
 * A test that is about the intro itself opens its page with `storageState: WITH_INTRO` (test.use or
 * browser.newContext): those pages are left alone. The object is an empty storage state; it is told apart by
 * identity, so nothing is stored in the browser to mark it.
 */
export const WITH_INTRO: { cookies: never[]; origins: never[] } = { cookies: [], origins: [] }

/** Waits for the page's decision about the intro and skips it the way a visitor does (the wheel). No intro: nothing. */
export async function enter(page: Page): Promise<void> {
  let decided: string
  try {
    decided = await page.evaluate(
      () =>
        new Promise<string>((done) => {
          const root = document.documentElement
          // only the home page has the magic layer (src/App.tsx); a page whose script never runs decides nothing
          if (!document.getElementById('home')) {
            done('none')
            return
          }
          const read = (): string | undefined => root.dataset.intro
          const now = read()
          if (now) {
            done(now)
            return
          }
          const watch = new MutationObserver(() => {
            const value = read()
            if (!value) return
            watch.disconnect()
            done(value)
          })
          watch.observe(root, { attributes: true, attributeFilter: ['data-intro'] })
          setTimeout(() => {
            watch.disconnect()
            done(read() ?? 'none')
          }, 5000)
        }),
    )
  } catch {
    // the page went somewhere else or closed while it was asked
    return
  }
  if (decided !== 'shown') return
  const open = (): Promise<boolean> => page.evaluate(() => document.documentElement.classList.contains('magic-intro'))
  // (the layer listens for the wheel a moment after it is drawn: turn it again until it has gone)
  for (let i = 0; i < 40; i++) {
    if (!(await open())) return
    await page.mouse.wheel(0, 0)
    await page.waitForTimeout(50)
  }
  throw new Error('the intro did not close on a turn of the wheel')
}

/** Makes every page of `context` enter past the intro after each load. */
function arm(context: BrowserContext): void {
  const patch = (page: Page): void => {
    const goto = page.goto.bind(page)
    const reload = page.reload.bind(page)
    page.goto = async (url, options) => {
      const response = await goto(url, options)
      await enter(page)
      return response
    }
    page.reload = async (options) => {
      const response = await reload(options)
      await enter(page)
      return response
    }
  }
  for (const page of context.pages()) patch(page)
  context.on('page', patch)
}

type ContextOptions = NonNullable<Parameters<Browser['newContext']>[0]>
const keepsIntro = (options: ContextOptions | undefined, fallback: unknown): boolean =>
  (options?.storageState ?? fallback) === WITH_INTRO || options?.javaScriptEnabled === false

export const test = base.extend<{ introGuard: undefined }>({
  // the page fixture's own context
  context: async ({ context, storageState, javaScriptEnabled }, use) => {
    if (storageState !== WITH_INTRO && javaScriptEnabled !== false) arm(context)
    await use(context)
  },
  // contexts a test makes itself (browser.newContext): the same rule, for the length of the test
  introGuard: [
    async ({ browser, storageState }, use) => {
      // eslint-disable-next-line @typescript-eslint/unbound-method -- put back exactly as it was, below
      const original = browser.newContext
      browser.newContext = async function (this: Browser, options?: ContextOptions) {
        const context = await original.call(this, options)
        if (!keepsIntro(options, storageState)) arm(context)
        return context
      }
      await use(undefined)
      browser.newContext = original
    },
    { auto: true },
  ],
})

interface Gpu {
  buffers: number
  textures: number
  madeBuffers: number
}

/**
 * Counts the GPU buffers and textures the page creates and the buffers and textures freed by a three.js dispose() call: geometry.dispose()
 * and texture.dispose() dispatch a 'dispose' event that the renderer answers with deleteBuffer / deleteTexture. Frees
 * from the renderer's own teardown (WebGLRenderer.dispose after a lost context) do not pass through dispatchEvent and
 * are not counted, so the count shows what the page's code released itself. Read it with readFreed().
 */
export async function countGpuFrees(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Del = (this: WebGLRenderingContext, o: unknown) => void
    type Make = (this: WebGLRenderingContext) => unknown
    const w = window as unknown as { __freed: Gpu }
    w.__freed = { buffers: 0, textures: 0, madeBuffers: 0 }
    const byDispose = (): boolean => (new Error().stack ?? '').includes('dispatchEvent')
    for (const ctor of [WebGLRenderingContext, WebGL2RenderingContext]) {
      const proto = ctor.prototype as unknown as { deleteBuffer: Del; deleteTexture: Del; createBuffer: Make }
      const newBuffer = proto.createBuffer
      proto.createBuffer = function (this: WebGLRenderingContext) {
        w.__freed.madeBuffers++
        return newBuffer.call(this)
      }
      const delBuffer = proto.deleteBuffer
      const delTexture = proto.deleteTexture
      proto.deleteBuffer = function (this: WebGLRenderingContext, o: unknown) {
        if (byDispose()) w.__freed.buffers++
        delBuffer.call(this, o)
      }
      proto.deleteTexture = function (this: WebGLRenderingContext, o: unknown) {
        if (byDispose()) w.__freed.textures++
        delTexture.call(this, o)
      }
    }
  })
}

export const readFreed = (page: Page): Promise<Gpu> =>
  page.evaluate(() => ({ ...(window as unknown as { __freed: Gpu }).__freed }))

/** Makes WebGL unavailable before any page script runs (the no-WebGL fallback). */
export async function disableWebGL(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype as unknown as { getContext: (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => unknown }
    const orig = proto.getContext
    proto.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (/webgl/i.test(type)) return null
      return orig.call(this, type, ...rest)
    }
  })
}

/**
 * Whether Edge's accessibility tree exposes a node with this accessible name (not ignored: inert, aria-hidden and
 * aria-modal pruning all make a node ignored). Reads the real tree over CDP.
 */
export async function axExposed(page: Page, name: string): Promise<boolean> {
  const cdp = await page.context().newCDPSession(page)
  const { nodes } = (await cdp.send('Accessibility.getFullAXTree')) as { nodes: { ignored: boolean; name?: { value?: unknown } }[] }
  await cdp.detach()
  return nodes.some((n) => !n.ignored && n.name?.value === name)
}

/**
 * Counts skeleton bone textures: three.js keeps each skinned mesh's bone matrices in an RGBA32F texture
 * (Skeleton.boneTexture), allocated with texStorage2D or texImage2D. Read it with readBones().
 */
export async function countBoneTextures(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Gl = WebGL2RenderingContext
    const w = window as unknown as { __bones: { made: number; freed: number } }
    w.__bones = { made: 0, freed: 0 }
    const RGBA32F = 0x8814
    const bones = new WeakSet<object>()
    const bound = new WeakMap<object, unknown>()
    const proto = WebGL2RenderingContext.prototype as unknown as {
      bindTexture: (this: Gl, target: number, t: unknown) => void
      texStorage2D: (this: Gl, target: number, levels: number, format: number, w: number, h: number) => void
      texImage2D: (this: Gl, ...args: unknown[]) => void
      deleteTexture: (this: Gl, t: unknown) => void
    }
    const bind = proto.bindTexture
    const storage = proto.texStorage2D
    const image = proto.texImage2D
    const del = proto.deleteTexture
    const mark = (gl: Gl, format: unknown): void => {
      const t = bound.get(gl)
      if (format === RGBA32F && t && typeof t === 'object' && !bones.has(t)) {
        bones.add(t)
        w.__bones.made++
      }
    }
    proto.bindTexture = function (this: Gl, target: number, t: unknown) {
      if (target === this.TEXTURE_2D) bound.set(this, t)
      bind.call(this, target, t)
    }
    proto.texStorage2D = function (this: Gl, target: number, levels: number, format: number, width: number, height: number) {
      mark(this, format)
      storage.call(this, target, levels, format, width, height)
    }
    proto.texImage2D = function (this: Gl, ...args: unknown[]) {
      mark(this, args[2])
      image.apply(this, args)
    }
    proto.deleteTexture = function (this: Gl, t: unknown) {
      if (t && typeof t === 'object' && bones.has(t)) {
        bones.delete(t)
        w.__bones.freed++
      }
      del.call(this, t)
    }
  })
}

export const readBones = (page: Page): Promise<{ made: number; freed: number }> =>
  page.evaluate(() => ({ ...(window as unknown as { __bones: { made: number; freed: number } }).__bones }))

export interface AudioSeen {
  /** AudioContext objects the page has made */
  contexts: number
  /** oscillators and noise sources the page has started (a sound that reaches the audio graph) */
  starts: number
}
/** What src/magic/sound.ts reports behind ?debug=magic (window.__sound). */
export interface SoundHook {
  context: boolean
  state: string
  gesture: boolean
  muted: boolean
  played: { cast: number; potion: number; breath: number; sneeze: number }
  /** voices connected now, by name (one that is fading out still counts), and tracked nodes still connected */
  voices: { cast: number; potion: number; breath: number; sneeze: number }
  nodes: number
}

/** What the audio graph itself shows (window.__graph, set up by spyAudio). Read it with readGraph(). */
export interface GraphSeen {
  /** sources that were started and whose stop time has not come yet (sounding now, or still due to sound) */
  alive: number
  /** nodes with an outgoing connection that was never taken away, the way to the speakers not counted */
  connected: number
  /** the loudest sample reaching the speakers right now (0 when silent) */
  peak: number
  /** the way to the speakers, by node type, e.g. "GainNode>DynamicsCompressorNode>AudioDestinationNode" */
  chain: string
  /** the gain of the first node of that way (the master level) */
  master: number
  /**
   * voices: nodes connected straight into that way right now (each sound's own gain into the master), fading or
   * not, and the most there ever were at one moment (counted at every connect, so nothing slips between two reads)
   */
  buses: number
  mostBuses: number
}

/**
 * Counts what the page does with Web Audio (window.__audio): contexts made, and sources started. Read it with
 * readAudio(). It also watches the graph itself (window.__graph, readGraph): which sources still sound, which
 * nodes are still connected, how loud the output is (an analyser on whatever feeds the speakers) and the chain
 * that leads to the speakers.
 */
export async function spyAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    interface Source {
      ctx: AudioContext
      stop: number
    }
    const w = window as unknown as { __audio: AudioSeen; __graph: () => GraphSeen; AudioContext: typeof AudioContext }
    w.__audio = { contexts: 0, starts: 0 }
    const sources: Source[] = []
    const connected = new Set<AudioNode>()
    /** node -> the node it was connected to (the way to the speakers is followed back along these) */
    const feeds = new Map<AudioNode, AudioNode>()
    /** the nodes wired up in the same turn as the speakers' feed: the way to the speakers, never a sound's own */
    let permanent = new Set<AudioNode>()
    let analyser: AnalyserNode | null = null
    let exit: AudioNode | null = null
    let mostBuses = 0
    /** nodes of sounds that feed the way to the speakers directly: one per voice */
    const buses = (): number => [...connected].filter((n) => !permanent.has(n) && permanent.has(feeds.get(n) as AudioNode)).length
    type Wire = (this: AudioNode, ...args: unknown[]) => unknown
    const proto = AudioNode.prototype as unknown as { connect: Wire; disconnect: Wire }
    const connect = proto.connect
    const disconnect = proto.disconnect
    /** the speakers' feed is also heard by an analyser (a tap: it changes nothing that is played) */
    const tap = (feed: AudioNode): void => {
      exit = feed
      analyser = feed.context.createAnalyser()
      analyser.fftSize = 2048
      connect.call(feed, analyser)
      queueMicrotask(() => {
        permanent = new Set(connected)
      })
    }
    proto.connect = function (this: AudioNode, ...args: unknown[]): unknown {
      const to = args[0]
      if (to instanceof AudioNode) {
        connected.add(this)
        feeds.set(this, to)
        if (to instanceof AudioDestinationNode && !analyser) tap(this)
        mostBuses = Math.max(mostBuses, buses())
      }
      return connect.apply(this, args)
    }
    proto.disconnect = function (this: AudioNode, ...args: unknown[]): unknown {
      if (args.length === 0) {
        connected.delete(this)
        feeds.delete(this)
      }
      return disconnect.apply(this, args)
    }
    const track = (ctx: AudioContext, node: AudioScheduledSourceNode): Source => {
      const source: Source = { ctx, stop: Infinity }
      const stop = node.stop.bind(node)
      // the last call to stop() is the one that counts
      node.stop = (when?: number): void => {
        source.stop = when ?? ctx.currentTime
        stop(when)
      }
      return source
    }
    const Real = w.AudioContext
    w.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options)
        w.__audio.contexts++
      }
      override createOscillator(): OscillatorNode {
        const node = super.createOscillator()
        const source = track(this, node)
        const start = node.start.bind(node)
        node.start = (when?: number): void => {
          w.__audio.starts++
          sources.push(source)
          start(when)
        }
        return node
      }
      override createBufferSource(): AudioBufferSourceNode {
        const node = super.createBufferSource()
        const source = track(this, node)
        const start = node.start.bind(node)
        node.start = (when?: number, offset?: number, duration?: number): void => {
          w.__audio.starts++
          sources.push(source)
          if (duration === undefined) start(when, offset)
          else start(when, offset, duration)
        }
        return node
      }
    }
    w.__graph = (): GraphSeen => {
      // the way to the speakers: the nodes whose only job is to carry every sound there (never a sound's own)
      const way: AudioNode[] = []
      if (exit) {
        way.unshift(exit)
        for (;;) {
          const first = way[0]
          const before = [...permanent].find((from) => feeds.get(from) === first)
          if (!before || way.length > 4) break
          way.unshift(before)
        }
      }
      let peak = 0
      if (analyser) {
        const data = new Float32Array(analyser.fftSize)
        analyser.getFloatTimeDomainData(data)
        for (const v of data) peak = Math.max(peak, Math.abs(v))
      }
      const first = way[0]
      return {
        alive: sources.filter((s) => s.stop > s.ctx.currentTime).length,
        connected: [...connected].filter((n) => !way.includes(n)).length,
        peak,
        chain: [...way.map((n) => n.constructor.name), ...(exit ? ['AudioDestinationNode'] : [])].join('>'),
        master: first instanceof GainNode ? first.gain.value : -1,
        buses: buses(),
        mostBuses,
      }
    }
  })
}

export const readAudio = (page: Page): Promise<AudioSeen> => page.evaluate(() => ({ ...(window as unknown as { __audio: AudioSeen }).__audio }))
export const readGraph = (page: Page): Promise<GraphSeen> => page.evaluate(() => (window as unknown as { __graph: () => GraphSeen }).__graph())

/**
 * A slow device: once window.__frameGap is set (ms), every requestAnimationFrame callback of the page waits that
 * long, so each loop of the page (the canvas, GSAP, the Pet button) runs at about 1000 / gap frames a second.
 * Install before the page loads; turn it on with slowFrames(page, gap) and off with slowFrames(page, 0).
 */
export async function throttleFrames(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __frameGap: number }
    w.__frameGap = 0
    const real = window.requestAnimationFrame.bind(window)
    const cancel = window.cancelAnimationFrame.bind(window)
    const pending = new Map<number, { timer: ReturnType<typeof setTimeout> | null; frame: number }>()
    let ids = 1_000_000
    window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
      const gap = w.__frameGap
      if (!gap) return real(cb)
      const id = ids++
      const entry = { timer: null as ReturnType<typeof setTimeout> | null, frame: 0 }
      pending.set(id, entry)
      entry.timer = setTimeout(() => {
        entry.timer = null
        entry.frame = real((t) => {
          pending.delete(id)
          cb(t)
        })
      }, Math.max(0, gap - 12))
      return id
    }
    window.cancelAnimationFrame = (id: number): void => {
      const entry = pending.get(id)
      if (!entry) {
        cancel(id)
        return
      }
      if (entry.timer) clearTimeout(entry.timer)
      if (entry.frame) cancel(entry.frame)
      pending.delete(id)
    }
  })
}

export const slowFrames = (page: Page, gap: number): Promise<void> =>
  page.evaluate((ms) => {
    ;(window as unknown as { __frameGap: number }).__frameGap = ms
  }, gap)
/** window.__sound (needs ?debug=magic in the URL). */
export const readSound = (page: Page): Promise<SoundHook> => page.evaluate(() => (window as unknown as { __sound: SoundHook }).__sound)

/**
 * One row of screen pixels as [r, g, b] triples (0 to 255): a screenshot of `clip`, decoded in the page, read at
 * `y` px (CSS) from the clip's top. One entry per CSS px across the clip. Screen pixels, so it sees what the
 * WebGL canvas drew without reading the canvas itself.
 */
export async function pixelRow(page: Page, clip: { x: number; y: number; width: number; height: number }, y: number): Promise<[number, number, number][]> {
  const png = (await page.screenshot({ clip })).toString('base64')
  return page.evaluate(
    async ({ data, width, at }) => {
      const img = new Image()
      img.src = `data:image/png;base64,${data}`
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('no 2d context')
      ctx.drawImage(img, 0, 0)
      const scale = img.naturalWidth / width
      const row = ctx.getImageData(0, Math.min(img.naturalHeight - 1, Math.round(at * scale)), img.naturalWidth, 1).data
      const out: [number, number, number][] = []
      for (let x = 0; x < width; x++) {
        const i = Math.min(img.naturalWidth - 1, Math.round(x * scale)) * 4
        out.push([row[i] ?? 0, row[i + 1] ?? 0, row[i + 2] ?? 0])
      }
      return out
    },
    { data: png, width: clip.width, at: y },
  )
}

/** WCAG relative luminance of an [r, g, b] colour (0 to 255 each). */
export const luminance = ([r, g, b]: readonly [number, number, number]): number => {
  const f = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

/** What watchGhosts saw: frames sampled, and every frame where a logo or star was seen twice in different places. */
export interface Ghosts {
  frames: number
  /** frames sampled while the white layer was leaving (html.magic-intro-leaving) */
  leaving: number
  /** frames sampled after the layer had closed */
  closed: number
  /** "+ms after the start: key (overlay opacity / hero opacity, px apart)" */
  twice: string[]
  /** after the burst (`settleMs` after the cast class is set on), keys that were seen in neither copy: a logo that blinked out */
  gone: string[]
  /** how many of the hero's own logos and stars were seen once the layer had closed */
  heroSeen: number
  /** fix round 2: "key: last copy box -> first hero box after the close (px)" for each logo whose hero box, on the
   * first frame after the layer closed, is more than 1 px off the box its overlay copy was last seen in (a pop) */
  moved: string[]
  /** how many logos had both boxes to compare */
  compared: number
}

/**
 * Fix round 1 (2026-12-08): during the cast exactly one copy of each logo and star may be seen. From now until the
 * intro layer has closed (and 20 frames after), every frame compares the layer's copy of each [data-hero-word]
 * with the hero's own (they are the same list in the same order: HeroDecor): both seen (opacity > 0.05, counting
 * every ancestor, visibility and display; the hero's own also through what the white layer still covers) and more
 * than 3 px apart is a ghost. Read it back with readGhosts.
 */
export async function watchGhosts(page: Page, settleMs = 1700): Promise<void> {
  await page.evaluate((settle) => {
    const out = { frames: 0, leaving: 0, closed: 0, twice: [] as string[], gone: [] as string[], heroSeen: 0, moved: [] as string[], compared: 0, done: false }
    type R = { x: number; y: number; w: number; h: number }
    const lastCopy = new Map<string, R>()
    const firstHero = new Map<string, R>()
    const rect = (el: Element): R => {
      const r = el.getBoundingClientRect()
      return { x: r.left, y: r.top, w: r.width, h: r.height }
    }
    const fmt = (r: R): string => [r.x, r.y, r.w, r.h].map((v) => v.toFixed(1)).join(',')
    ;(window as unknown as { __ghosts: typeof out }).__ghosts = out
    const seen = (el: Element | undefined): number => {
      if (!el?.isConnected) return 0
      if (getComputedStyle(el).visibility !== 'visible') return 0
      let o = 1
      for (let e: Element | null = el; e && e !== document.documentElement; e = e.parentElement) {
        const cs = getComputedStyle(e)
        if (cs.display === 'none') return 0
        o *= Number(cs.opacity)
      }
      return o
    }
    const centre = (el: Element): [number, number] => {
      const r = el.getBoundingClientRect()
      return [r.left + r.width / 2, r.top + r.height / 2]
    }
    const from = performance.now()
    let after = 0
    let castAt = 0
    const tick = (): void => {
      const t = Math.round(performance.now() - from)
      const copies = [...document.querySelectorAll('.magic-intro-bg [data-hero-word]')]
      const heroes = [...document.querySelectorAll('#home [data-hero-word]')]
      const open = copies.length > 0
      // how much the white layer still covers the page under it (its opacity times its background's alpha)
      const bg = document.querySelector('.magic-intro-bg')
      let cover = 0
      if (bg) {
        const cs = getComputedStyle(bg)
        const alpha = /rgba?\(([^)]+)\)/.exec(cs.backgroundColor)?.[1]?.split(',')[3]
        cover = Number(cs.opacity) * (alpha === undefined ? 1 : Number(alpha))
      }
      if (!castAt && document.querySelector('.magic-intro-bg.is-cast')) castAt = performance.now()
      const settled = castAt > 0 && performance.now() - castAt >= settle
      out.frames++
      if (document.documentElement.classList.contains('magic-intro-leaving')) out.leaving++
      if (!open) out.closed++
      heroes.forEach((h, i) => {
        const key = h.getAttribute('data-logo') ?? `star-${String(i)}`
        if (getComputedStyle(h).display === 'none') return
        const c = copies[i]
        const oh = seen(h) * (1 - cover)
        const oc = seen(c)
        if (oh > 0.05 && oc > 0.05 && c) {
          const [ax, ay] = centre(c)
          const [bx, by] = centre(h)
          const apart = Math.hypot(ax - bx, ay - by)
          if (apart > 3) out.twice.push(`+${String(t)}ms ${key} (${oc.toFixed(2)} / ${oh.toFixed(2)}, ${String(Math.round(apart))} px)`)
        }
        if (settled && oh <= 0.05 && oc <= 0.05) out.gone.push(`+${String(t)}ms ${key}`)
        if (c && oc > 0.05) lastCopy.set(key, rect(c))
        if (!open && !firstHero.has(key) && seen(h) > 0.05) firstHero.set(key, rect(h))
      })
      if (!open) after++
      if (after > 20) {
        out.heroSeen = heroes.filter((h) => seen(h) > 0.05).length
        for (const [key, a] of lastCopy) {
          const b = firstHero.get(key)
          if (!b) continue
          out.compared++
          if (Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.w - b.w), Math.abs(a.h - b.h)) > 1) out.moved.push(`${key}: ${fmt(a)} -> ${fmt(b)}`)
        }
        out.done = true
        return
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, settleMs)
}

export async function readGhosts(page: Page): Promise<Ghosts> {
  await page.waitForFunction(() => (window as unknown as { __ghosts?: { done: boolean } }).__ghosts?.done === true, undefined, { timeout: 30_000 })
  return page.evaluate(() => {
    const g = (window as unknown as { __ghosts: Ghosts }).__ghosts
    return { frames: g.frames, leaving: g.leaving, closed: g.closed, twice: g.twice, gone: g.gone, heroSeen: g.heroSeen, moved: g.moved, compared: g.compared }
  })
}
