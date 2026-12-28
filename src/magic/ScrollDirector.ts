/**
 * ScrollDirector: maps the page's stage boxes ([data-stage], src/components/Stage.tsx) to the dragon's place
 * on screen, and moves it between them as the visitor scrolls (MASTER_BRIEF section 12).
 *
 * - Which section is active comes from ScrollTrigger (one trigger per section, the same instance Lenis feeds;
 *   no second loop, no pinning, nothing is prevented). ScrollTrigger.refresh (resize, orientation change, fonts,
 *   accordions) re-measures; anchors are read live from each stage box's rect every frame, so a layout change
 *   is picked up at once. Under reduced motion no scroll-motion chunk loads at all (the page's own rule), so a
 *   passive native scroll listener reads the active section instead.
 * - Ownership: GSAP owns the travel progress, the arc, the yaw and the presence (pop and fade); the director
 *   composes them with the live anchors into `group.position` and `group.scale`. Nothing else writes those.
 * - At rest the dragon stays inside its stage box (tall boxes keep it beside the reading line, see
 *   choreography.anchorIn), so it never covers text. Phones pop between boxes instead of flying across text.
 * - Perches ([data-perch]: a box on a sticker or a box edge): it flies to a perch only once the perch is on
 *   screen, so the visitor sees the whole flight and the landing; until then it waits where it is. It turns,
 *   pitches and banks the way it travels (pose.yaw, pose.pitch, pose.bank), also on phones.
 * - A section may offer more than one perch (About: its chapter label, on screen when a nav jump lands, and its
 *   motto further down). It takes the one that is on screen, the main one first, and moves on to another of the
 *   same section when its own has scrolled away, so a jump to a section never leaves it off screen.
 * - Only the latest wanted section can start a flight: a perch it waited for is forgotten when the visitor
 *   moves on to another section.
 * - Scrolling never carries it off screen (owner rule, 2026-12-07). When the page scrolls and its box is about to
 *   leave the visible area, it takes off and flies along in screen space (the cruise): a lane at the side of the
 *   page, below the header, with a little lag and bob, nose and bank following the scroll direction. Once the
 *   scroll has slowed it lands on the wanted section's box if that is on screen, else on the nearest box that
 *   is. A landing whose box scrolls away again goes back to the cruise. Reduced motion has no cruise (a still
 *   at each box).
 * - It is in sight whenever the page stands still (owner, 2026-12-07). With no box in view it lands on a rest:
 *   a free spot in view that covers no text, control or picture (restSpot), kept as an invisible box on the page
 *   (the ledge), so it scrolls with the page like any perch and it takes off from it with the next scroll. The
 *   same when the page stands still and its box is out of sight (the page opened there, a resize). Only where the
 *   screen has no free spot at all does it fly on to the wanted section's box, out of sight.
 * - Fast scrolling: a new destination waits for the active section to hold still for a moment, so sections the
 *   visitor flies past are skipped and it goes straight to the last one with one short flight. A destination
 *   change mid-flight starts a new flight from wherever it is, keeping the speed it had for a moment, so a
 *   reversal is a smooth turn (never a teleport, never a stop in mid-air).
 */
import { gsap } from 'gsap'
import type { ScrollTrigger } from 'gsap/ScrollTrigger'
import type { StageSide } from '../content/sections.ts'
import { live } from '../store/magic.ts'
import { anchorIn, behaviourFor, planTravel, type Anchor, type TravelPlan, type Viewport } from './choreography.ts'
import type { DragonCharacter } from './DragonCharacter.ts'
import type { Step } from './Sequencer.ts'
import { Priority } from './StateMachine.ts'

interface StageInfo {
  id: string
  side: StageSide
  box: HTMLElement
  section: HTMLElement
  /** a perch: flown to only while it is on screen */
  perch: boolean
  /** a second perch of its section (data-perch="spare"): taken when the main one is not on screen */
  spare: boolean
}

/** Flying along with the scroll: feet on screen (px), drawn height, when it took off, which side its lane is. */
interface Cruise {
  x: number
  y: number
  size: number
  since: number
  left: boolean
}

export interface DirectorOptions {
  reduced: boolean
  compact: boolean
  /** called when the dragon starts or ends a move (render loop wake-up, effects) */
  /** 'rest': a landing on a free spot with no box in view (a short move, then a still) */
  /** 'layout': the page's layout was measured again (resize, late content, a card opened): look once more */
  onEvent?: (event: 'travel' | 'arrive' | 'pop' | 'rest' | 'layout', stage: string) => void
}

const DEG = Math.PI / 180
/** how long the active section must stay the same before the dragon sets off (fast scroll skips) */
const SETTLE_MS = 220
/** seconds over which a redirected flight gives up the speed it had */
const CARRY_S = 0.25
/** fastest screen speed carried into a redirect (px/s): fast scrolling moves the anchors much faster than it flies */
const CARRY_MAX = 900
/** room (px) a box needs under the header and above the bottom edge: to stay on it, and (more) to land on it */
const ROOM_STAY = 10
const ROOM_LAND = 22
/** the cruise: sitting height (px) on phones and wider screens, and the seconds its position lags behind */
const CRUISE_SIZE = { compact: 68, wide: 124 } as const
const CRUISE_LAG_S = 0.28
/** page speed (px/s) under which the scroll counts as slowed, and how long it must stay there before a landing */
const SLOW_PX_S = 320
const SLOW_FOR_S = 0.12
/** shortest time in the air (ms), so a take-off is never cut by its own landing */
const CRUISE_MIN_MS = 450
/** the page has stood still this long (ms) with no box in view: it lands on a free spot in view (the rest) */
const REST_MS = 350
/** a watched box changed size: the layout is looked at again once the sizes have held this long (ms), so a fold in progress asks once */
const RELOOK_MS = 200
/** no frame was drawn for this long (ms): he sits calm, and the place of the box he sits at is watched from then on */
const PLACE_MS = 250
/** its own boxes and what never takes room on the page: changes to these are not changes of the layout */
const OWN = '[data-rest-ledge], .rest-ledge, .pet-frosty, .persistent-canvas, canvas, script, style, link, .sr-only'
/** the rest: sitting height (px) on phones and wider screens (tried once more at 0.8 of it), and the search step */
const REST_SIZE = { compact: 60, wide: 100 } as const
const REST_STEP = 12
/** room the resting dragon takes around its feet, in sitting heights: to each side, above, below */
const REST_BOX = { side: 0.8, up: 1.25, down: 0.1 } as const
/**
 * what it never rests on, besides text: controls, pictures, the graph and the fixed page UI; and a list of topic
 * tiles whose potion is popping (src/motion/potions.ts): its tiles are in flight, so their own boxes are not
 * where they will stand
 */
const SOLID = 'a[href], button, input, textarea, select, summary, img, svg, video, iframe, [data-graph-stage], [data-magic-avoid], [data-potion="bursting"] .topic-list'
/** not part of the page's content: its own boxes and button, the canvas, hidden text, and the star layers behind the page (src/sky/; not the moon: it never sits on that) */
const NOT_CONTENT = '[data-stage], [data-rest-ledge], .pet-frosty, .sr-only, .persistent-canvas, canvas, script, style, .sky, .night-edge, .night-band, .night-side'

export class ScrollDirector {
  private stages: StageInfo[] = []
  private readonly dragon: DragonCharacter
  private triggers: ScrollTrigger[] = []
  private ScrollTrigger: typeof ScrollTrigger | null = null
  private unlisten: (() => void) | null = null
  private disposed = false
  private readonly opts: DirectorOptions
  /** stage it rests at (or is leaving) */
  current = 'home'
  /** stage it is travelling to, or '' */
  target = ''
  private wanted = 'home'
  private settleTimer: ReturnType<typeof setTimeout> | null = null
  private travel: { from: Anchor; p: number; arc: number; plan: TravelPlan; tl: gsap.core.Timeline; carry: { x: number; y: number; at: number } | null } | null = null
  /** GSAP-owned: 0..1 visibility scale (pop, graph panel); yaw, pitch (nose down is positive) and bank in radians */
  readonly pose = { presence: 1, yaw: 0, pitch: 0, bank: 0, hide: 1 }
  /** a perch stage it will fly to as soon as one of its perches is on screen, or '' */
  private pending = ''
  /** flying along with the scroll in screen space (feet px), or null */
  private cruise: Cruise | null = null
  /** in the cruise while a critical scene still owns its bones: the flying clips start as soon as that ends */
  private owed = false
  /** the rest: an invisible box on the page where it sits when no stage box is in view, or null */
  private ledge: StageInfo | null = null
  /** the page position (page.movedAt) at which no free spot was found: not searched again until the page moves */
  private gaveUp = 0
  /**
   * The box it sat at when its drawn body was measured and did not fit (misfit), and the page position that holds
   * for. Until the page moves that box is no place to land, and a second miss there ends the search.
   */
  private unfit: HTMLElement | null = null
  private unfitAt = 0
  /** page scroll: last position, smoothed speed (px/s, down is positive), direction, last move, seconds slow */
  private readonly page = { y: 0, flow: 0, dir: 1, movedAt: -1e9, slow: 0 }
  /** the perch box it uses in each section that offers more than one */
  private readonly held = new Map<string, HTMLElement>()
  /** screen speed of the last frame (px/s), carried into a redirected flight */
  private readonly speed = { x: 0, y: 0 }
  private frameAt = 0
  private visited = new Set<string>()
  /** a screen point to look at for a while (milestones, hovered project cards) */
  focus: { x: number; y: number; until: number } | null = null
  enabled = false
  /** a fixed screen anchor that overrides the stages (the summoning portal), until the next move */
  hold: Anchor | null = null
  /** last feet position drawn (screen px) */
  readonly screen = { x: 0, y: 0, size: 0 }
  /**
   * One observer for the boxes whose size says the layout changed under him where no resize and no ScrollTrigger
   * refresh reports it (nothing draws on a calm page, so nothing else would notice): the fixed page UI he is never
   * drawn over (the chat widget opens or folds its hint, opens its panel), the box he sits at (his perch or his
   * rest), and the page itself (it grows or shrinks when content above him arrives or goes, which moves his perch).
   */
  private watch: ResizeObserver | null = null
  private readonly sizes = new WeakMap<Element, string>()
  /** the box he sits at, while it is watched */
  private seat: Element | null = null
  private relook: ReturnType<typeof setTimeout> | null = null
  private readonly onResize = (entries: ResizeObserverEntry[]): void => {
    let changed = false
    for (const e of entries) {
      const size = `${String(Math.round(e.contentRect.width))}x${String(Math.round(e.contentRect.height))}`
      const was = this.sizes.get(e.target)
      this.sizes.set(e.target, size)
      // (a box's first report is its size when the watch began, not a change)
      if (was !== undefined && was !== size) changed = true
    }
    if (changed) this.ask()
  }
  /** One look, when the changes have settled: the same one a ScrollTrigger refresh gets. */
  private readonly ask = (): void => {
    if (this.disposed) return
    if (this.relook) clearTimeout(this.relook)
    this.relook = setTimeout(() => {
      this.relook = null
      if (!this.disposed) this.onRefresh()
    }, RELOOK_MS)
  }
  /**
   * What no size tells (round 5). Nothing draws on a calm page, so these ask for the same settled look:
   * - `place`: the box he sits at moved without changing size (something beside it moved it, a transform). An
   *   IntersectionObserver whose root is cut down to that box's own rectangle reports the first time the box is
   *   no longer exactly there (its first report is only where it stands, so setting it up never asks for a look). It is set up when no frame has been drawn for PLACE_MS and dropped at the next
   *   frame, so it watches only while he sits calm, and it costs nothing while nothing moves.
   * - `grown`: something that takes room came onto the page or left it, or was shown or hidden (a panel, a menu,
   *   a card): elements added or removed, and the `hidden` and `open` attributes. His own boxes do not count.
   *   Fixed page UI that arrives ([data-magic-avoid]) is watched for its size from then on.
   * - a `toggle` anywhere (a card or a popover opened or closed) and the fonts having loaded.
   */
  private place: IntersectionObserver | null = null
  private placeTimer: ReturnType<typeof setTimeout> | null = null
  private grown: MutationObserver | null = null
  private readonly armPlace = (): void => {
    this.placeTimer = null
    if (this.disposed) return
    if (performance.now() - this.frameAt < PLACE_MS) {
      this.placeTimer = setTimeout(this.armPlace, PLACE_MS)
      return
    }
    this.watchPlace()
  }
  private watchPlace(band?: number): void {
    this.place?.disconnect()
    this.place = null
    const el = this.seat
    if (!el || typeof IntersectionObserver !== 'function') return
    const r = el.getBoundingClientRect()
    const vw = document.documentElement.clientWidth
    const vh = document.documentElement.clientHeight
    if (r.width <= 0 || r.height <= 0 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) return
    const cut = (v: number): string => `${String(-Math.max(0, Math.floor(v)))}px`
    const scrolled = window.scrollY
    let first = true
    const moved = (): void => {
      this.place?.disconnect()
      this.place = null
      // (the page scrolled: that is not the layout, and the frames a scroll brings look after him)
      if (window.scrollY === scrolled) this.ask()
      this.placeTimer ??= setTimeout(this.armPlace, PLACE_MS)
    }
    this.place = new IntersectionObserver(
      (entries) => {
        const ratio = entries[entries.length - 1]?.intersectionRatio ?? 0
        if (!first) {
          moved()
          return
        }
        first = false
        // the first report is where it stands now, never a move: all of it in its rectangle, or (cut by the
        // window's edge or by a box that clips it, seen once) the share that shows, which is then watched in a
        // narrow band around that share. A box of which nothing shows cannot be watched this way.
        if (ratio >= 0.999 || band !== undefined) return
        if (ratio > 0) this.watchPlace(ratio)
        else {
          this.place?.disconnect()
          this.place = null
        }
      },
      {
        rootMargin: `${cut(r.top)} ${cut(vw - r.right)} ${cut(vh - r.bottom)} ${cut(r.left)}`,
        threshold: band === undefined ? [1] : [Math.max(0, band - 0.004), Math.min(1, band + 0.004)],
      },
    )
    this.place.observe(el)
  }
  private readonly onGrown = (records: MutationRecord[]): void => {
    const counts = (n: Node): boolean => n instanceof Element && !n.matches(OWN)
    let changed = false
    for (const m of records) {
      if (m.type === 'attributes') {
        if (counts(m.target)) changed = true
        continue
      }
      for (const n of m.addedNodes) {
        if (!counts(n)) continue
        changed = true
        const el = n as Element
        if (el.matches('[data-magic-avoid]')) this.watch?.observe(el)
        for (const inner of el.querySelectorAll('[data-magic-avoid]')) this.watch?.observe(inner)
      }
      for (const n of m.removedNodes) if (counts(n)) changed = true
    }
    if (changed) this.ask()
  }
  private readonly onRefresh = (): void => {
    this.collect()
    this.gaveUp = 0
    this.unfit = null
    this.unfitAt = 0
    // the layout changed under a rest: it stays only if the spot is still free (else it is looked after again)
    const l = this.ledge
    if (l && this.held.get(l.id) === l.box && !this.travel && !this.cruise) {
      const vp = this.viewport()
      const a = this.anchorAt(l, vp)
      if (!this.landable(l, vp, 8) || !this.free(a.x, a.y, a.size, this.obstacles(vp), [])) this.held.delete(l.id)
    }
    // nothing draws on a calm page: the rig is woken so the new layout is looked at (astray, misfit) right away
    this.opts.onEvent?.('layout', this.current)
  }

  constructor(dragon: DragonCharacter, opts: DirectorOptions) {
    this.dragon = dragon
    this.opts = opts
    this.collect()
    if (opts.reduced) this.watchNative()
    else void this.watchTriggers()
    this.wanted = this.activeFromLayout()
    this.current = this.wanted
    if (typeof ResizeObserver === 'function') {
      this.watch = new ResizeObserver(this.onResize)
      this.watch.observe(document.body)
      for (const el of document.querySelectorAll('[data-magic-avoid]')) this.watch.observe(el)
    }
    if (typeof MutationObserver === 'function') {
      this.grown = new MutationObserver(this.onGrown)
      this.grown.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] })
    }
    document.addEventListener('toggle', this.ask, true)
    document.fonts.addEventListener('loadingdone', this.ask)
  }

  /** One ScrollTrigger per section, on the page's shared ScrollTrigger (Lenis feeds it). */
  private async watchTriggers(): Promise<void> {
    const { ScrollTrigger: ST } = await import('gsap/ScrollTrigger')
    if (this.disposed) return
    gsap.registerPlugin(ST)
    this.ScrollTrigger = ST
    ST.addEventListener('refresh', this.onRefresh)
    for (const s of this.stages) {
      this.triggers.push(
        ST.create({
          trigger: s.section,
          start: 'top 45%',
          end: 'bottom 45%',
          onToggle: (self) => {
            if (self.isActive) this.request(s.id)
          },
        }),
      )
    }
  }

  /** Reduced motion: a passive scroll listener, read once per frame at most. */
  private watchNative(): void {
    let queued = 0
    let last = ''
    const check = (): void => {
      cancelAnimationFrame(queued)
      queued = requestAnimationFrame(() => {
        this.collect()
        const id = this.activeFromLayout()
        if (id !== last) {
          last = id
          this.request(id)
        }
      })
    }
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check, { passive: true })
    this.unlisten = () => {
      cancelAnimationFrame(queued)
      window.removeEventListener('scroll', check)
      window.removeEventListener('resize', check)
    }
  }

  /** Reads the stage boxes and their sections from the DOM (again after a refresh). */
  private collect(): void {
    this.stages = [...document.querySelectorAll<HTMLElement>('[data-stage]')].flatMap((box) => {
      const id = box.dataset.stage ?? ''
      const section = box.closest<HTMLElement>('section[id], footer[id]') ?? box.parentElement
      if (!id || !section) return []
      const perch = box.dataset.perch
      return [{ id, side: (box.dataset.stageSide as StageSide | undefined) ?? 'right', box, section, perch: perch !== undefined, spare: perch === 'spare' }]
    })
  }

  /** The box a stage uses: the perch it holds, else its main box. */
  private stageOf(id: string): StageInfo | undefined {
    const held = this.held.get(id)
    let main: StageInfo | undefined
    let first: StageInfo | undefined
    if (held && this.ledge?.box === held && this.ledge.id === id) return this.ledge
    for (const s of this.stages) {
      if (s.id !== id) continue
      if (s.box === held) return s
      first ??= s
      if (!s.spare) main ??= s
    }
    return main ?? first
  }

  private viewport(): Viewport {
    const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
    return { width: window.innerWidth, height: window.innerHeight, header: Math.max(0, header) }
  }

  /** The active stage from the current layout (start, nav jumps, tests). */
  activeFromLayout(): string {
    const vp = this.viewport()
    const probe = vp.height * 0.45
    let id = this.stages[0]?.id ?? 'home'
    for (const s of this.stages) if (s.section.getBoundingClientRect().top <= probe) id = s.id
    return id
  }

  /** Live anchor of a stage: where its dragon stands right now on screen. */
  anchor(id: string): Anchor {
    return this.anchorAt(this.stageOf(id) ?? this.stages[0], this.viewport())
  }

  private anchorAt(s: StageInfo | undefined, vp: Viewport): Anchor {
    if (!s) return { x: vp.width * 0.75, y: vp.height * 0.7, size: 200 }
    const r = s.box.getBoundingClientRect()
    // the rest: its feet on the bottom edge of the ledge, which is as tall as it sits
    if (s === this.ledge) return { x: r.left + r.width / 2, y: r.bottom, size: r.height }
    const max = s.id === 'home' ? (this.opts.compact ? 170 : 400) : this.opts.compact ? 90 : 300
    return anchorIn(r, s.side, vp, max)
  }

  private isPerch(id: string): boolean {
    return this.stageOf(id)?.perch ?? false
  }

  /** The whole dragon would be on screen in this box right now, clear of the header (by `room` px, top and bottom). */
  private landable(s: StageInfo, vp: Viewport, room = 8): boolean {
    // measured here and found not to fit (misfit): not again until the page moves
    if (s.box === this.unfit && this.unfitAt === this.page.movedAt) return false
    const a = this.anchorAt(s, vp)
    const half = a.size * 0.7
    if (!(s.box.offsetWidth > 0 && a.y - a.size >= vp.header + room && a.y <= vp.height - room && a.x - half >= 0 && a.x + half <= vp.width)) return false
    // with room asked for (staying while the page scrolls, landing): also clear of the fixed page UI it is never
    // drawn over (the chat widget), wings and landing pose included
    if (room > 8) {
      for (const el of document.querySelectorAll('[data-magic-avoid]')) {
        const o = el.getBoundingClientRect()
        if (o.width > 0 && o.height > 0 && a.x - a.size < o.right && a.x + a.size > o.left && a.y - a.size * 1.2 < o.bottom && a.y + a.size * 0.25 > o.top) return false
      }
    }
    return true
  }

  /**
   * The perch of `id` to land on now: the one it holds while that is on screen, else the main one, else a spare.
   * A rest it holds there comes last: a real box of the section that is on screen wins.
   */
  private landing(id: string, room = 8): StageInfo | null {
    const vp = this.viewport()
    const own = this.stageOf(id)
    const rest = own === this.ledge
    if (own && !rest && this.landable(own, vp, room)) return own
    let spare: StageInfo | null = null
    for (const s of this.stages) {
      if (s.id !== id || s === own || !this.landable(s, vp, room)) continue
      if (!s.spare) return s
      spare ??= s
    }
    return spare ?? (own && rest && this.landable(own, vp, room) ? own : null)
  }

  /** From the cruise: the box to land on now. The wanted section's, else the nearest one that is on screen. */
  private inView(from: { y: number }): StageInfo | null {
    const want = this.landing(this.wanted, ROOM_LAND)
    if (want) return want
    const vp = this.viewport()
    let best: StageInfo | null = null
    let near = Infinity
    for (const s of this.stages) {
      if (!this.landable(s, vp, ROOM_LAND)) continue
      const d = Math.abs(this.anchorAt(s, vp).y - from.y)
      if (d < near) {
        near = d
        best = s
      }
    }
    return best
  }

  /**
   * Leaves the box it rests on (or the flight it is in) and flies along with the scroll, in screen space. Where
   * it is on screen never waits for a clip: while a critical scene owns its bones (the landing of a visitor who
   * comes back) it is carried along as it is, and the flying clips start when that ends (owed).
   */
  private takeOff(from: Anchor, airborne: boolean): void {
    const vp = this.viewport()
    const c: Cruise = {
      x: Math.min(vp.width - from.size * 0.7, Math.max(from.size * 0.7, from.x)),
      y: Math.min(vp.height - ROOM_STAY, Math.max(vp.header + from.size + ROOM_STAY, from.y)),
      size: from.size,
      since: performance.now(),
      left: from.x < vp.width * 0.5 - 1,
    }
    this.travel?.tl.kill()
    this.travel = null
    gsap.killTweensOf(this.pose)
    this.pose.presence = 1
    this.pending = ''
    this.target = ''
    this.cruise = c
    this.owed = !this.flap(c, airborne)
    this.opts.onEvent?.('travel', this.wanted)
  }

  /** The flying clips of the cruise. False while a critical scene owns its bones. */
  private flap(c: Cruise, airborne: boolean): boolean {
    const posture = this.dragon.posture
    const steps: Step[] = [
      ...(posture === 'sleep' ? [{ clip: 'WakeUp', opts: { fade: 0.3, timeScale: 1.7 } } satisfies Step] : []),
      ...(airborne ? [] : [{ clip: 'TakeOff', opts: { fade: 0.2, timeScale: 2.2 } } satisfies Step]),
      { clip: 'Fly', opts: { loop: true, fade: 0.25 }, until: () => this.cruise !== c },
    ]
    return this.dragon.run({ name: 'travel', priority: Priority.Scroll }, steps)
  }

  /**
   * What it may not rest on, as boxes in the viewport: every run of text that is laid out (also text a scroll
   * reveal has not shown yet), and the controls, pictures and fixed page UI (SOLID). Parts of the page that are
   * wholly out of view are skipped with all they hold. Read once when it looks for a rest, never per frame.
   */
  private obstacles(vp: Viewport): DOMRect[] {
    const out: DOMRect[] = []
    const seen = (r: DOMRect): boolean => r.bottom > vp.header && r.top < vp.height && r.right > 0 && r.left < vp.width
    const range = document.createRange()
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => {
        if (!(n instanceof Element)) return n.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
        if (n.matches(NOT_CONTENT) || !n.checkVisibility({ visibilityProperty: true })) return NodeFilter.FILTER_REJECT
        const r = n.getBoundingClientRect()
        if (r.width > 0 && r.height > 0) {
          if (!seen(r)) return NodeFilter.FILTER_REJECT
          if (n.matches(SOLID)) out.push(r)
        }
        return NodeFilter.FILTER_ACCEPT
      },
    })
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n instanceof Element) continue
      range.selectNodeContents(n)
      for (const r of range.getClientRects()) if (r.width >= 1 && r.height >= 1 && seen(r)) out.push(r)
    }
    return out
  }

  /** A dragon sitting `size` tall with its feet at x, y touches none of the boxes (and keeps clear of `avoid`). */
  private free(x: number, y: number, size: number, solid: DOMRect[], avoid: DOMRect[]): boolean {
    const gap = 6
    const l = x - size * REST_BOX.side - gap
    const r = x + size * REST_BOX.side + gap
    const t = y - size * REST_BOX.up - gap
    const b = y + size * REST_BOX.down + gap
    for (const o of solid) if (o.left < r && o.right > l && o.top < b && o.bottom > t) return false
    // the fixed page UI (the chat widget): the same room landable() asks for, the landing pose included
    for (const o of avoid) if (x - size < o.right && x + size > o.left && y - size * 1.2 < o.bottom && y + size * 0.25 > o.top) return false
    return true
  }

  /** The free spot in view nearest to `near` (feet, px) where it can sit, or null when the screen has none. */
  private restSpot(near: { x: number; y: number }, vp: Viewport): Anchor | null {
    const solid = this.obstacles(vp)
    const avoid = [...document.querySelectorAll('[data-magic-avoid]')].map((el) => el.getBoundingClientRect()).filter((o) => o.width > 0 && o.height > 0)
    const base = this.opts.compact ? REST_SIZE.compact : REST_SIZE.wide
    for (const size of [base, base * 0.8]) {
      const side = size * REST_BOX.side + 8
      let best: Anchor | null = null
      let nearest = Infinity
      for (let y = vp.header + ROOM_LAND + size * REST_BOX.up; y <= vp.height - ROOM_LAND - size * REST_BOX.down; y += REST_STEP) {
        for (let x = side; x <= vp.width - side; x += REST_STEP) {
          const d = (x - near.x) ** 2 + (y - near.y) ** 2
          if (d >= nearest || !this.free(x, y, size, solid, avoid)) continue
          nearest = d
          best = { x, y, size }
        }
      }
      if (best) return best
    }
    return null
  }

  /**
   * The rest for the wanted section: the ledge, moved under a free spot near `near`. Null when the screen has
   * no free spot. The ledge is a real, invisible box on the page, so everything that holds for a perch holds
   * for it: it scrolls with the page, and it takes off from it when the page carries it away.
   */
  private rest(near: { x: number; y: number }, vp: Viewport): StageInfo | null {
    const spot = this.restSpot(near, vp)
    if (!spot) {
      this.gaveUp = this.page.movedAt
      return null
    }
    let box = this.ledge?.box
    if (!box) {
      box = document.createElement('div')
      box.className = 'rest-ledge'
      box.setAttribute('aria-hidden', 'true')
      document.body.append(box)
    }
    // the ledge is one box that moves: at its new spot it is measured afresh
    if (this.unfit === box) this.unfit = null
    box.dataset.restLedge = this.wanted
    // where it stands is worked out here, so it is set through the CSSOM (the CSP allows no style attributes in the markup)
    const set = (left: number, top: number): void => {
      box.style.setProperty('left', `${String(left)}px`)
      box.style.setProperty('top', `${String(top)}px`)
    }
    box.style.setProperty('width', `${String(spot.size * REST_BOX.side * 2)}px`)
    box.style.setProperty('height', `${String(spot.size)}px`)
    set(0, 0)
    const origin = box.getBoundingClientRect()
    set(spot.x - spot.size * REST_BOX.side - origin.left, spot.y - spot.size - origin.top)
    this.ledge = { id: this.wanted, side: 'corner', box, section: box, perch: true, spare: true }
    return this.ledge
  }

  /**
   * Out of sight on a page that stands still (the page opened here, a jump, a resize, a box that is not on
   * screen), and not looked after yet. MagicRig keeps the frames coming while this holds.
   */
  get astray(): boolean {
    if (!this.enabled || this.opts.reduced || this.hold || this.cruise || this.travel || this.pose.presence < 0.9) return false
    if (this.gaveUp === this.page.movedAt || this.dragon.machine.current?.priority === Priority.Critical) return false
    const own = this.stageOf(this.current)
    return own !== undefined && !this.landable(own, this.viewport(), 8)
  }

  /**
   * MagicRig measured it sitting still and its drawn body does not fit where it sits: an edge cuts it, or it is
   * under the fixed page UI (the chat widget grew its hint, the layout changed), which landable() with its rough
   * box did not see. That box is refused for this page position, so it is astray and comes back to another box
   * or a new rest. Once only: a second miss at the same page position ends the search until the page moves.
   */
  misfit(): void {
    if (!this.enabled || this.opts.reduced || this.hold || this.cruise || this.travel || this.settleTimer || this.pose.presence < 0.9) return
    const at = this.page.movedAt
    if (performance.now() - at <= REST_MS || this.gaveUp === at) return
    if (this.unfitAt === at) {
      this.gaveUp = at
      return
    }
    const own = this.stageOf(this.current)
    if (!own) return
    this.unfit = own.box
    this.unfitAt = at
  }

  /** Astray: it comes to a box that is in view, else to a rest. */
  private comeBack(): void {
    const from = this.here()
    const s = this.inView(from) ?? this.rest(from, this.viewport())
    if (!s) return
    this.held.set(s.id, s.box)
    this.go(s.id, { hop: true, rest: s === this.ledge })
  }

  /** One frame of the cruise: eases to its lane, turns with the scroll, and lands when a box is in view. */
  private fly(c: Cruise, dt: number, now: number): Anchor {
    const vp = this.viewport()
    const page = this.page
    if (page.slow >= SLOW_FOR_S && now - c.since >= CRUISE_MIN_MS && !this.owed) {
      const from = { x: c.x, y: c.y, size: c.size }
      // the page stands still with no box in view: it never hovers on (nothing loops), it sits down on a rest
      const still = now - page.movedAt > REST_MS
      const s = this.inView(c) ?? (still ? this.rest(c, vp) : null)
      if (s) {
        this.held.set(s.id, s.box)
        const to = this.anchorAt(s, vp)
        const rest = s === this.ledge
        this.cruise = null
        this.go(s.id, { from, entry: 'flying', rest, duration: Math.min(rest ? 1 : 1.3, 0.7 + Math.hypot(to.x - from.x, to.y - from.y) / 1400) })
        // (a critical scene refused the flight: it rests where go() left it)
        return from
      }
      // no free spot anywhere on this screen: on to the wanted section's box, out of sight until the next scroll
      if (still && this.stageOf(this.wanted)) {
        this.cruise = null
        this.go(this.wanted, { from, entry: 'flying', duration: 1.1 })
        return from
      }
    }
    const size = this.opts.compact ? CRUISE_SIZE.compact : CRUISE_SIZE.wide
    const k = 1 - Math.exp(-Math.min(0.1, dt) / CRUISE_LAG_S)
    const laneX = c.left ? size * 1.2 + 12 : vp.width - size * 1.2 - 12
    // a little ahead of the reading line the way the page moves: lower going down, higher going up
    const laneY = vp.header + (vp.height - vp.header) * (page.dir > 0 ? 0.62 : 0.46) + size * 0.5
    const sway = Math.max(-1, Math.min(1, (laneX - c.x) / 220))
    c.x += (laneX - c.x) * k
    c.y += (laneY - c.y) * k
    c.size += (size - c.size) * k
    const push = Math.max(-1, Math.min(1, page.flow / 1400))
    this.pose.pitch += (push * 0.3 - this.pose.pitch) * k
    this.pose.bank += (-sway * 0.3 - this.pose.bank) * k
    this.pose.yaw += ((c.left ? 0.35 : -0.35) + sway * 0.9 - this.pose.yaw) * k
    // the page drags it along a little before it catches up, and it bobs on its wings
    return { x: c.x, y: c.y - push * 26 + Math.sin(now / 380) * 5, size: c.size }
  }

  /**
   * The renderer found it cut by an edge (or about to be) while the page scrolls: it takes off from where it is.
   * Returns where it flies this frame, or null when it stays (no scroll, reduced motion, a critical scene).
   */
  rescue(): Anchor | null {
    if (!this.enabled || this.opts.reduced || this.hold || this.cruise || this.pose.presence < 0.9) return null
    if (performance.now() - this.page.movedAt > 250) return null
    const t = this.travel
    if (t && t.plan.mode !== 'fly') return null
    const from = t ? { x: this.screen.x, y: this.screen.y, size: this.screen.size || 120 } : this.anchor(this.current)
    this.takeOff(from, t !== null)
    const c = this.cruise as Cruise | null
    return c ? { x: c.x, y: c.y, size: c.size } : null
  }

  /** The cruise position moved by the renderer, which keeps the drawn box inside the visible area. */
  nudge(dx: number, dy: number): void {
    if (!this.cruise) return
    this.cruise.x += dx
    this.cruise.y += dy
  }

  /** Flying along with the scroll (see takeOff). */
  get cruising(): boolean {
    return this.cruise !== null
  }

  /** Sets off for `id` now; for a perch stage with no perch on screen yet, as soon as one is (see frame()). */
  private head(id: string): void {
    // in the cruise it picks its own landing (fly)
    if (this.cruise) return
    let hop = false
    // (already flying there: it keeps the perch it is heading for, so the flight never snaps to another)
    // (phones: every box is small and sits in its section's padding, so there it waits for any box the same way)
    if ((this.isPerch(id) || this.opts.compact) && !this.opts.reduced && id !== this.target) {
      const perch = this.landing(id)
      if (!perch) {
        this.pending = id
        return
      }
      // already resting in this section, on a perch that has scrolled away: a hop to the one on screen
      hop = id === this.current && !this.travel && perch !== this.stageOf(id)
      this.held.set(id, perch.box)
    }
    this.pending = ''
    this.go(id, { hop })
  }

  sideOf(id: string): StageSide {
    return this.stageOf(id)?.side ?? 'right'
  }

  /** Yaw that turns it toward the page content from its side (radians). */
  restYaw(id: string): number {
    const face = (behaviourFor(id).faceContent ?? 12) * DEG
    const side = this.sideOf(id)
    return side === 'right' ? -face : side === 'left' ? face : -face
  }

  /** A section became active (ScrollTrigger). Waits for it to hold still, then travels. */
  request(id: string): void {
    this.wanted = id
    // only the latest wanted section may start a flight: a perch it waited for elsewhere is forgotten
    if (this.pending !== id) this.pending = ''
    if (!this.enabled) return
    if (this.settleTimer) clearTimeout(this.settleTimer)
    this.settleTimer = setTimeout(() => {
      this.settleTimer = null
      this.head(this.wanted)
    }, SETTLE_MS)
  }

  /** Re-checks the active section now (after the intro, a nav jump, resize). */
  sync(): void {
    if (!this.enabled) return
    this.request(this.activeFromLayout())
  }

  /** Puts the dragon at a stage at once, resting (a load with no intro, skip, reduced motion start). */
  placeAt(id: string): void {
    this.travel?.tl.kill()
    this.travel = null
    this.cruise = null
    this.owed = false
    this.hold = null
    this.pending = ''
    this.target = ''
    this.current = id
    this.wanted = id
    this.visited.add(id)
    if (this.ledge?.id === id) this.held.delete(id)
    // a section with more than one perch: the one that is on screen now (a page opened on #about)
    const perch = this.isPerch(id) ? this.landing(id) : null
    if (perch) this.held.set(id, perch.box)
    this.dragon.setStage(id)
    this.dragon.placeAtRest(this.dragon.rest)
    gsap.killTweensOf(this.pose)
    this.pose.yaw = this.restYaw(id)
    this.pose.pitch = 0
    this.pose.bank = 0
    this.pose.presence = 1
  }

  /** Current screen anchor of the dragon (where a new move starts from), clamped near the viewport. */
  private here(): Anchor {
    const vp = this.viewport()
    const pad = this.screen.size || 150
    return {
      x: Math.min(vp.width + pad, Math.max(-pad, this.screen.x)),
      y: Math.min(vp.height + pad, Math.max(-pad * 0.5, this.screen.y)),
      size: this.screen.size || 150,
    }
  }

  /**
   * Starts a move to `id`. `from` overrides the start (where the summoned dragon appears); `entry` replaces the
   * default take-off steps (it is already flying). A flight that is redirected in the air stays in the air and
   * keeps its speed for a moment. `hop`: a move to another perch of the section it rests in. `duration`: a
   * landing out of the cruise (seconds), on a low arc. `rest`: a landing on the ledge: no arrival beat, and it
   * reports 'rest' (a short move that ends in a still) instead of 'travel' and 'arrive'.
   */
  go(id: string, options: { from?: Anchor; entry?: 'flying'; critical?: boolean; hop?: boolean; duration?: number; rest?: boolean } = {}): void {
    if (!options.from && !options.hop && (id === this.target || (id === this.current && !this.travel))) return
    const airborne = !options.from && this.travel?.plan.mode === 'fly' && this.travel.p > 0.02 && this.travel.p < 0.9
    let from = options.from ?? this.here()
    // The perch it left has scrolled off screen (a long scroll, a nav jump): it does not take off out of sight
    // and cross the gap. It comes in over the nearest edge, already flying, so the whole flight is seen.
    const vp = this.viewport()
    const unseen = !options.from && !airborne && !this.opts.reduced && this.isPerch(id) && (from.y - from.size < vp.header || from.y > vp.height)
    if (unseen) {
      const half = from.size * 0.7
      from = {
        x: Math.min(vp.width - half, Math.max(half, from.x)),
        y: from.y > vp.height ? vp.height - 12 : vp.header + from.size + 12,
        size: from.size,
      }
    }
    const entry = options.entry ?? (airborne || unseen ? 'flying' : undefined)
    const to = this.anchor(id)
    const plan = options.from && entry === 'flying'
      ? { mode: 'fly' as const, duration: options.duration ?? 1.1, timeScale: 1 }
      : planTravel(from, to, { ...this.opts, perch: this.isPerch(id) && this.isPerch(this.current), airborne: airborne || unseen })
    const first = !this.visited.has(id)
    if (!options.rest) this.visited.add(id)
    // a perch gets its short arrival beat every time; other stages once (and Experience, which looks around)
    const arrive = !options.rest && (first || id === 'experience' || this.isPerch(id)) ? (behaviourFor(id).arrive ?? []) : []
    const carry = airborne && plan.mode === 'fly' ? { x: this.speed.x, y: this.speed.y, at: performance.now() } : null

    this.travel?.tl.kill()
    gsap.killTweensOf(this.pose)
    this.hold = null
    this.cruise = null
    this.owed = false
    this.pending = ''
    const prevStage = this.current
    this.target = id
    const state = { from, p: 0, arc: 0, plan, tl: gsap.timeline(), carry }
    this.travel = state
    // the rest pose it settles into when the moving steps end is the destination's
    this.dragon.setStage(id)
    this.opts.onEvent?.(options.rest ? 'rest' : 'travel', id)

    const finish = (): void => {
      if (this.travel !== state) return
      this.travel = null
      this.current = id
      this.target = ''
      this.dragon.setStage(id)
      if (!options.rest) this.opts.onEvent?.('arrive', id)
    }

    const posture = this.dragon.posture
    const dx = to.x - from.x
    const dy = to.y - from.y
    // how much of the move is sideways (-1 left .. 1 right) and how much is down (-1 up .. 1 down)
    const lean = Math.max(-1, Math.min(1, dx / 220))
    const dive = Math.max(-1, Math.min(1, dy / 420))
    const travelYaw = lean * 70 * DEG
    const turn = (yaw: number, duration: number, at: number): void => {
      state.tl.to(this.pose, { yaw, duration, ease: 'sine.inOut' }, at)
    }

    if (plan.mode === 'fade' || plan.mode === 'pop') {
      // reduced motion: a crossfade; phones: shrink out, grow in at the new box. Never across the text.
      const out = plan.mode === 'pop' ? 0.25 : 0.22
      state.tl.to(this.pose, { presence: 0, duration: out, ease: plan.mode === 'pop' ? 'back.in(2)' : 'sine.in' }, 0)
      state.tl.call(() => {
        state.p = 1
        this.dragon.setStage(id)
        this.dragon.placeAtRest(this.dragon.rest)
        this.pose.yaw = this.restYaw(id)
        this.pose.pitch = 0
        this.pose.bank = 0
        if (plan.mode === 'pop') this.opts.onEvent?.('pop', id)
      })
      state.tl.to(this.pose, { presence: 1, duration: plan.mode === 'pop' ? 0.35 : 0.28, ease: plan.mode === 'pop' ? 'back.out(2)' : 'sine.out' })
      state.tl.call(finish)
      this.dragon.run({ name: 'travel', priority: options.critical ? Priority.Critical : Priority.Scroll }, [{ wait: out + 0.4 }])
      return
    }

    const flying = plan.mode === 'fly'
    const gait = plan.mode === 'walk' ? 'Walk' : 'Run'
    let steps: Step[]
    let lead: number
    if (flying) {
      // wake first if asleep (scrolling back up from Contact), then take off, fly, land
      const wake: Step[] = posture === 'sleep' ? [{ clip: 'WakeUp', opts: { fade: 0.3, timeScale: 1.7 } }] : []
      const takeOff: Step[] = entry === 'flying' ? [] : [{ clip: 'TakeOff', opts: { fade: 0.25, timeScale: 1.8 }, hold: 0.15 }]
      lead = entry === 'flying' ? 0 : (posture === 'sleep' ? 2.4 / 1.7 - 0.3 : 0) + (1.4 / 1.8) * 0.45
      steps = [
        ...wake,
        ...takeOff,
        { clip: plan.duration > 1.3 ? 'Glide' : 'Fly', opts: { loop: true, fade: 0.25 }, until: () => state.p >= 0.8 || this.travel !== state },
        { clip: 'Land', opts: { fade: 0.3, timeScale: 1.2 } },
        ...arrive.map((clip): Step => ({ clip, opts: { fade: 0.3 } })),
      ]
      // the arc: up and over, higher for longer flights; it eases out at the top and again at the perch, so it
      // glides in and touches down softly
      const height = Math.min(220, 60 + Math.hypot(dx, dy) * 0.25) * (options.duration ? 0.3 : 1)
      state.tl.to(state, { p: 1, duration: plan.duration, ease: 'power1.inOut' }, lead)
      state.tl.to(state, { arc: height, duration: plan.duration * 0.5, ease: 'sine.out' }, lead)
      state.tl.to(state, { arc: 0, duration: plan.duration * 0.5, ease: 'sine.inOut' }, lead + plan.duration * 0.5)
      turn(travelYaw * 0.8, 0.35, Math.max(0, lead - 0.2))
      turn(this.restYaw(id), 0.6, lead + plan.duration * 0.75)
      // nose toward where it is going, banked into the turn; level again before the landing
      state.tl.to(this.pose, { pitch: dive * 0.32, bank: -lean * 0.3, duration: 0.4, ease: 'sine.inOut' }, Math.max(0, lead - 0.1))
      state.tl.to(this.pose, { pitch: 0, bank: 0, duration: 0.5, ease: 'sine.inOut' }, lead + plan.duration * 0.7)
    } else {
      const stand = this.dragon.toStand(posture)
      lead = stand.length ? 0.6 : 0
      steps = [
        ...stand,
        { clip: gait, opts: { loop: true, fade: 0.25, timeScale: plan.timeScale }, until: () => state.p >= 0.97 || this.travel !== state },
        ...arrive.map((clip): Step => ({ clip, opts: { fade: 0.3 } })),
      ]
      state.tl.to(state, { p: 1, duration: plan.duration, ease: 'none' }, lead)
      turn(travelYaw, 0.3, Math.max(0, lead - 0.15))
      turn(this.restYaw(id), 0.45, lead + plan.duration)
    }
    state.tl.call(finish, undefined, lead + plan.duration)

    const accepted = this.dragon.run({ name: 'travel', priority: options.critical ? Priority.Critical : Priority.Scroll }, steps)
    if (!accepted) {
      // a critical scene owns it: try again once it ends
      state.tl.kill()
      this.travel = null
      this.target = ''
      this.current = prevStage
      this.request(id)
    }
  }

  get moving(): boolean {
    return this.travel !== null || this.cruise !== null
  }

  /** The current move is a flight. */
  get flying(): boolean {
    return this.cruise !== null || this.travel?.plan.mode === 'fly'
  }

  /**
   * In a flight between two boxes it shrinks away softly near a screen edge (MagicRig) instead of vanishing. At
   * rest on a perch only where it cannot take off when the page scrolls (reduced motion, before it is live); in
   * the cruise never: the renderer keeps it inside.
   */
  get softEdges(): boolean {
    if (this.cruise) return false
    if (this.travel) return this.travel.plan.mode === 'fly'
    return this.isPerch(this.current) && (this.opts.reduced || !this.enabled)
  }

  /**
   * A perch has come on screen: one of the section it waits for, or, while it rests in a section whose perch has
   * scrolled away, another perch of that section. Off it goes.
   */
  private seek(): void {
    if (!this.enabled || this.opts.reduced) return
    if (this.pending) {
      if (this.pending === this.wanted && this.landing(this.pending)) this.head(this.pending)
      return
    }
    if (this.travel || this.cruise || this.settleTimer) return
    if (this.wanted !== this.current) {
      // it landed on another section's box (the nearest in view) and the wanted one has come on screen since
      if (this.page.slow >= SLOW_FOR_S && this.landing(this.wanted, ROOM_LAND)) this.head(this.wanted)
      return
    }
    const own = this.stageOf(this.current)
    if (!own?.perch) return
    // (off a rest only for a box with the room a landing asks for: the room it had none of when it sat down)
    const perch = this.landing(this.current, own === this.ledge ? ROOM_LAND : 8)
    if (perch && perch !== own) this.head(this.current)
  }

  /** Where the dragon is this frame (screen px feet + size), composed from the live anchors and GSAP state. */
  frame(): Anchor {
    const now = performance.now()
    const dt = (now - this.frameAt) / 1000
    const page = this.page
    const y = window.scrollY
    if (dt > 0 && dt < 0.1) page.flow += ((y - page.y) / dt - page.flow) * Math.min(1, dt * 10)
    else page.flow = 0
    if (y !== page.y) {
      page.movedAt = now
      page.dir = y > page.y ? 1 : -1
    }
    page.y = y
    page.slow = Math.abs(page.flow) < SLOW_PX_S ? page.slow + Math.max(0, Math.min(0.1, dt)) : 0
    this.seek()
    if (this.cruise && this.owed) this.owed = !this.flap(this.cruise, true)
    if (now - page.movedAt > REST_MS && !this.settleTimer && this.astray) this.comeBack()
    // the page is scrolling its box out of view: off it goes, along with the scroll
    const adrift = this.enabled && !this.opts.reduced && !this.hold && !this.cruise && this.pose.presence > 0.9 && now - page.movedAt < 250
    if (adrift) {
      const vp = this.viewport()
      const t0 = this.travel
      if (!t0) {
        const own = this.stageOf(this.current)
        if (own && !this.landable(own, vp, ROOM_STAY)) this.takeOff(this.anchorAt(own, vp), false)
      } else if (t0.plan.mode === 'fly' && t0.p > 0.05 && t0.p < 1) {
        const to = this.stageOf(this.target)
        if (to && !this.landable(to, vp, 8)) this.takeOff({ x: this.screen.x, y: this.screen.y, size: this.screen.size || 120 }, true)
      }
    }
    const t = this.travel
    let a: Anchor
    if (this.cruise) a = this.fly(this.cruise, dt, now)
    else if (this.hold && !t) a = this.hold
    else if (t) {
      const to = this.anchor(this.target)
      if (t.p >= 1) a = to
      else {
        const p = t.p
        a = {
          x: t.from.x + (to.x - t.from.x) * p,
          y: t.from.y + (to.y - t.from.y) * p - t.arc,
          size: t.from.size + (to.size - t.from.size) * p,
        }
        if (t.carry) {
          // the speed it had when it was redirected, fading out: x(t) = v * t * e^(-t / T)
          const s = (now - t.carry.at) / 1000
          const k = s * Math.exp(-s / CARRY_S)
          a.x += t.carry.x * k
          a.y += t.carry.y * k
        }
      }
    } else a = this.anchor(this.current)
    // the watch follows him: the box he sits at now (none while he moves, so a rest being put down is no change)
    const seat = this.travel || this.cruise ? null : (this.stageOf(this.current)?.box ?? null)
    if (seat !== this.seat && this.watch) {
      if (this.seat) {
        this.watch.unobserve(this.seat)
        this.sizes.delete(this.seat)
      }
      if (seat) this.watch.observe(seat)
      this.seat = seat
    }
    // a frame is drawn: he is looked after here. The place of his box is watched again once the frames have stopped.
    if (this.place) {
      this.place.disconnect()
      this.place = null
    }
    this.placeTimer ??= setTimeout(this.armPlace, PLACE_MS)
    this.frameAt = now
    if (dt > 0 && dt < 0.1) {
      const vx = (a.x - this.screen.x) / dt
      const vy = (a.y - this.screen.y) / dt
      const v = Math.hypot(vx, vy)
      const k = v > CARRY_MAX ? CARRY_MAX / v : 1
      this.speed.x = vx * k
      this.speed.y = vy * k
    } else {
      this.speed.x = 0
      this.speed.y = 0
    }
    this.screen.x = a.x
    this.screen.y = a.y
    this.screen.size = a.size
    live.dragon.stage = this.current
    live.dragon.target = this.target
    live.dragon.cruising = this.cruise !== null
    return a
  }

  /**
   * Reduced motion changed at runtime. The next move is planned with the new setting (planTravel reads it); a
   * move in progress under reduced motion ends at its destination at once. The scroll watcher stays as it is:
   * both kinds report the same active section.
   */
  setReduced(on: boolean): void {
    this.opts.reduced = on
    if (on && (this.travel || this.cruise)) {
      const to = this.target || (this.cruise ? this.wanted : this.current)
      this.dragon.machine.clear()
      this.placeAt(to)
      this.opts.onEvent?.('arrive', to)
    }
  }

  dispose(): void {
    if (this.settleTimer) clearTimeout(this.settleTimer)
    if (this.relook) clearTimeout(this.relook)
    if (this.placeTimer) clearTimeout(this.placeTimer)
    this.watch?.disconnect()
    this.watch = null
    this.place?.disconnect()
    this.place = null
    this.grown?.disconnect()
    this.grown = null
    document.removeEventListener('toggle', this.ask, true)
    document.fonts.removeEventListener('loadingdone', this.ask)
    this.travel?.tl.kill()
    gsap.killTweensOf(this.pose)
    this.disposed = true
    this.ScrollTrigger?.removeEventListener('refresh', this.onRefresh)
    this.unlisten?.()
    for (const t of this.triggers) t.kill()
    this.triggers = []
    this.ledge?.box.remove()
    this.ledge = null
  }
}
