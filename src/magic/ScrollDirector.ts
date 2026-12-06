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
 * - Fast scrolling: a new destination waits for the active section to hold still for a moment, so sections the
 *   visitor flies past are skipped and it goes straight to the last one with one short flight. A destination
 *   change mid-flight starts a new flight from wherever it is (never a teleport).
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
}

export interface DirectorOptions {
  reduced: boolean
  compact: boolean
  /** called when the dragon starts or ends a move (render loop wake-up, effects) */
  onEvent?: (event: 'travel' | 'arrive' | 'pop', stage: string) => void
}

const DEG = Math.PI / 180
/** how long the active section must stay the same before the dragon sets off (fast scroll skips) */
const SETTLE_MS = 220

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
  private travel: { from: Anchor; p: number; arc: number; plan: TravelPlan; tl: gsap.core.Timeline } | null = null
  /** GSAP-owned: 0..1 visibility scale (pop, graph panel), yaw in radians */
  readonly pose = { presence: 1, yaw: 0, hide: 1 }
  private visited = new Set<string>()
  /** a screen point to look at for a while (milestones, hovered project cards) */
  focus: { x: number; y: number; until: number } | null = null
  enabled = false
  /** a fixed screen anchor that overrides the stages (the summoning portal), until the next move */
  hold: Anchor | null = null
  /** last feet position drawn (screen px) */
  readonly screen = { x: 0, y: 0, size: 0 }
  private readonly onRefresh = (): void => {
    this.collect()
  }

  constructor(dragon: DragonCharacter, opts: DirectorOptions) {
    this.dragon = dragon
    this.opts = opts
    this.collect()
    if (opts.reduced) this.watchNative()
    else void this.watchTriggers()
    this.wanted = this.activeFromLayout()
    this.current = this.wanted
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
      return [{ id, side: (box.dataset.stageSide as StageSide | undefined) ?? 'right', box, section }]
    })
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
    const s = this.stages.find((st) => st.id === id) ?? this.stages[0]
    const vp = this.viewport()
    if (!s) return { x: vp.width * 0.75, y: vp.height * 0.7, size: 200 }
    const r = s.box.getBoundingClientRect()
    const max = id === 'home' ? (this.opts.compact ? 170 : 400) : this.opts.compact ? 90 : 300
    return anchorIn(r, s.side, vp, max)
  }

  sideOf(id: string): StageSide {
    return this.stages.find((s) => s.id === id)?.side ?? 'right'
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
    if (!this.enabled) return
    if (this.settleTimer) clearTimeout(this.settleTimer)
    this.settleTimer = setTimeout(() => {
      this.settleTimer = null
      this.go(this.wanted)
    }, SETTLE_MS)
  }

  /** Re-checks the active section now (after the intro, a nav jump, resize). */
  sync(): void {
    if (!this.enabled) return
    this.request(this.activeFromLayout())
  }

  /** Puts the dragon at a stage at once, resting (returning visitor, skip, reduced motion start). */
  placeAt(id: string): void {
    this.travel?.tl.kill()
    this.travel = null
    this.hold = null
    this.target = ''
    this.current = id
    this.wanted = id
    this.visited.add(id)
    this.dragon.setStage(id)
    this.dragon.placeAtRest(this.dragon.rest)
    gsap.killTweensOf(this.pose)
    this.pose.yaw = this.restYaw(id)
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
   * Starts a move to `id`. `from` overrides the start (the summoning portal); `entry` replaces the default
   * take-off steps (the summoned dragon is already flying).
   */
  go(id: string, options: { from?: Anchor; entry?: 'flying'; critical?: boolean } = {}): void {
    if (!options.from && (id === this.target || (id === this.current && !this.travel))) return
    const from = options.from ?? this.here()
    const to = this.anchor(id)
    const plan = options.entry === 'flying' ? { mode: 'fly' as const, duration: 1.1, timeScale: 1 } : planTravel(from, to, this.opts)
    const first = !this.visited.has(id)
    this.visited.add(id)
    const arrive = first || id === 'experience' ? (behaviourFor(id).arrive ?? []) : []

    this.travel?.tl.kill()
    gsap.killTweensOf(this.pose)
    this.hold = null
    const prevStage = this.current
    this.target = id
    const state = { from, p: 0, arc: 0, plan, tl: gsap.timeline() }
    this.travel = state
    // the rest pose it settles into when the moving steps end is the destination's
    this.dragon.setStage(id)
    this.opts.onEvent?.('travel', id)

    const finish = (): void => {
      if (this.travel !== state) return
      this.travel = null
      this.current = id
      this.target = ''
      this.dragon.setStage(id)
      this.opts.onEvent?.('arrive', id)
    }

    const posture = this.dragon.posture
    const dx = to.x - from.x
    const travelYaw = Math.abs(dx) < 40 ? 0 : Math.sign(dx) * 70 * DEG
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
      const takeOff: Step[] = options.entry === 'flying' ? [] : [{ clip: 'TakeOff', opts: { fade: 0.25, timeScale: 1.8 }, hold: 0.15 }]
      lead = (posture === 'sleep' ? 2.4 / 1.7 - 0.3 : 0) + (options.entry === 'flying' ? 0 : (1.4 / 1.8) * 0.45)
      steps = [
        ...wake,
        ...takeOff,
        { clip: plan.duration > 1.3 ? 'Glide' : 'Fly', opts: { loop: true, fade: 0.25 }, until: () => state.p >= 0.8 || this.travel !== state },
        { clip: 'Land', opts: { fade: 0.3, timeScale: 1.2 } },
        ...arrive.map((clip): Step => ({ clip, opts: { fade: 0.3 } })),
      ]
      // the arc: up and over, higher for longer flights
      const height = Math.min(220, 60 + Math.hypot(dx, to.y - from.y) * 0.25)
      state.tl.to(state, { p: 1, duration: plan.duration, ease: 'power1.inOut' }, lead)
      state.tl.to(state, { arc: height, duration: plan.duration * 0.5, ease: 'sine.out' }, lead)
      state.tl.to(state, { arc: 0, duration: plan.duration * 0.5, ease: 'sine.in' }, lead + plan.duration * 0.5)
      turn(travelYaw * 0.8, 0.35, Math.max(0, lead - 0.2))
      turn(this.restYaw(id), 0.6, lead + plan.duration * 0.75)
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
    return this.travel !== null
  }

  /** The current move is a flight (the contact shadow hides while airborne). */
  get flying(): boolean {
    return this.travel?.plan.mode === 'fly'
  }

  /** Where the dragon is this frame (screen px feet + size), composed from the live anchors and GSAP state. */
  frame(): Anchor {
    const t = this.travel
    let a: Anchor
    if (this.hold && !t) a = this.hold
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
      }
    } else a = this.anchor(this.current)
    this.screen.x = a.x
    this.screen.y = a.y
    this.screen.size = a.size
    live.dragon.stage = this.current
    live.dragon.target = this.target
    return a
  }

  /**
   * Reduced motion changed at runtime. The next move is planned with the new setting (planTravel reads it); a
   * move in progress under reduced motion ends at its destination at once. The scroll watcher stays as it is:
   * both kinds report the same active section.
   */
  setReduced(on: boolean): void {
    this.opts.reduced = on
    if (on && this.travel) {
      const to = this.target || this.current
      this.dragon.machine.clear()
      this.placeAt(to)
      this.opts.onEvent?.('arrive', to)
    }
  }

  dispose(): void {
    if (this.settleTimer) clearTimeout(this.settleTimer)
    this.travel?.tl.kill()
    gsap.killTweensOf(this.pose)
    this.disposed = true
    this.ScrollTrigger?.removeEventListener('refresh', this.onRefresh)
    this.unlisten?.()
    for (const t of this.triggers) t.kill()
    this.triggers = []
  }
}
