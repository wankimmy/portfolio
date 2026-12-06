/**
 * MagicRig (the CharacterManager): owns the magic layer's scene, camera, lights, effects, the dragon, the
 * intro's wizard and the ScrollDirector, and runs the intro (Scene 01 Awakening, Scene 02 Summoning) and the
 * persistent dragon (brief sections 9 to 12, 17). Rendered by MagicScene.tsx as one extra pass in the
 * persistent canvas. No React here.
 *
 * Phases (src/store/magic.ts): loading -> intro (wizard waits) -> summoning -> live, or straight loading -> live
 * (returning visitor, reduced motion, intro skipped or timed out). Any load failure: fallback (static image).
 */
import { gsap } from 'gsap'
import { Group, Scene, Vector3, type Object3D, type WebGLRenderer } from 'three'
import { useGraph } from '../graph/state.ts'
import { live, magicBus, useMagic } from '../store/magic.ts'
import { useUi } from '../store/ui.ts'
import type { Tier } from '../store/quality.ts'
import { disposeSkeletons, loadModel, release, type LoadedModel } from '../three/AssetLoader.ts'
import { CameraController } from './CameraController.ts'
import { MODEL_HEIGHT } from './choreography.ts'
import { DragonCharacter } from './DragonCharacter.ts'
import { LightingRig } from './LightingRig.ts'
import { MagicEffects } from './MagicEffects.ts'
import { PointerTracking } from './PointerTracking.ts'
import { debugMagic, markIntroSeen } from './prefs.ts'
import { ScrollDirector } from './ScrollDirector.ts'
import { Priority } from './StateMachine.ts'
import { WizardCharacter } from './WizardCharacter.ts'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'

export interface RigOptions {
  tier: Tier
  reduced: boolean
  compact: boolean
  pixelRatio: number
}

const WIZARD_HEIGHT = 1.0
const SPELLBOOK_URL = '/models/spellbook.glb'
const tmp = new Vector3()
const tmp2 = new Vector3()

export class MagicRig {
  readonly scene = new Scene()
  readonly cam = new CameraController()
  private readonly opts: RigOptions
  private readonly renderer: WebGLRenderer
  private readonly lights: LightingRig
  private readonly effects: MagicEffects
  private readonly pointer = new PointerTracking()
  private readonly world = new Group()
  dragon: DragonCharacter | null = null
  private wizard: WizardCharacter | null = null
  private wizardModels: { url: string; model: LoadedModel }[] = []
  /** the wizard's own copy of the spellbook (its skeleton is the wizard's; geometry and materials are shared) */
  private wizardBook: Object3D | null = null
  /** the wizard load in flight, shared by every caller until it settles */
  private wizardLoad: Promise<boolean> | null = null
  director: ScrollDirector | null = null
  private summon: gsap.core.Timeline | null = null
  private charging = false
  /** the summoned dragon has set off for the hero (the landing watch may end the intro) */
  private flown = false
  private disposed = false
  private cleanups: (() => void)[] = []
  /** the dragon is hidden for the graph's panel, explore or fullscreen (0 hidden .. 1 shown); GSAP owns it */
  private readonly graphHide = { v: 1 }
  private lastActivity = performance.now()
  private hoverCheckAt = 0
  private pointerOver = false
  /** asks the canvas for a frame (set by MagicScene): anything that starts moving off a still frame calls it */
  private wake: () => void = () => undefined
  /** pending timeouts (landing watch, ice breath): cleared on skip and dispose */
  private readonly timers = new Set<ReturnType<typeof setTimeout>>()
  /** the models this rig loaded for the dragon (released with it) */
  private dragonModels: { url: string; model: LoadedModel }[] = []
  /** particle budget without reduced motion (tier and phone scaling) */
  private readonly baseDensity: number
  /** 0..1: the dragon fades in once its whole drawn box fits on screen; 0 at once when an edge would cut it */
  private edgeVis = 0
  /** the test hook is on (?debug=magic): also measure the exact mesh box each frame */
  private readonly debug = debugMagic()

  setWake(fn: () => void): void {
    this.wake = fn
  }

  constructor(renderer: WebGLRenderer, opts: RigOptions) {
    this.renderer = renderer
    this.opts = { ...opts }
    this.scene.add(this.world)
    this.lights = new LightingRig(this.scene, renderer, opts.tier !== 'low')
    const density = opts.tier === 'high' ? 1 : opts.tier === 'medium' ? 0.6 : 0.35
    this.baseDensity = opts.compact ? density * 0.6 : density
    // full pools at the tier's budget; reduced motion only stops emission (it can be turned off later)
    this.effects = new MagicEffects(this.world, this.baseDensity, !opts.reduced)
    this.effects.pixelRatio = opts.pixelRatio
  }

  /** A timeout that skip() and dispose() cancel. */
  private later(fn: () => void, ms: number): void {
    const id = setTimeout(() => {
      this.timers.delete(id)
      if (!this.disposed) fn()
    }, ms)
    this.timers.add(id)
  }

  private clearTimers(): void {
    for (const id of this.timers) clearTimeout(id)
    this.timers.clear()
  }

  /**
   * Reduced motion changed while the page is open (the OS or browser setting): everything follows at once. On:
   * no particles, no fidgets, crossfades instead of flights (a flight in progress ends at its destination), and an
   * intro that is still running jumps to its end state. Off: the full choreography again from the next move.
   */
  setReduced(on: boolean): void {
    if (this.opts.reduced === on) return
    this.opts.reduced = on
    this.effects.enabled = !on
    if (this.dragon) this.dragon.reduced = on
    if (this.wizard) this.wizard.reduced = on
    this.director?.setReduced(on)
    const phase = useMagic.getState().phase
    if (on && (phase === 'intro' || phase === 'summoning' || useMagic.getState().introOpen)) this.skip()
    this.wake()
  }

  get reduced(): boolean {
    return this.opts.reduced
  }

  // ---------------------------------------------------------------- loading

  private dragonUrl(): string {
    return this.opts.compact || this.opts.tier === 'low' ? '/models/dragon-mobile.glb' : '/models/dragon.glb'
  }

  private wizardUrl(): string {
    return this.opts.compact || this.opts.tier === 'low' ? '/models/wizard-mobile.glb' : '/models/wizard.glb'
  }

  /** Loads the dragon (required) and its spellbook. Throws on failure: the caller falls back. */
  async loadDragon(): Promise<void> {
    const url = this.dragonUrl()
    const [dragon, book] = await Promise.all([loadModel(url), loadModel(SPELLBOOK_URL).catch(() => null)])
    if (this.disposed) return
    // the dragon holds the loaded spellbook itself; the wizard gets a skinned clone of it that shares its
    // geometry and materials, so the book's GPU resources are freed only with the dragon (dispose)
    this.dragonModels = [{ url, model: dragon }, ...(book ? [{ url: SPELLBOOK_URL, model: book }] : [])]
    this.dragon = new DragonCharacter(dragon, book)
    this.dragon.reduced = this.opts.reduced
    this.dragon.group.visible = false
    this.world.add(this.dragon.group)
  }

  /**
   * Loads the wizard and its props. Resolves false on failure (the intro is skipped silently) or when the intro
   * closed meanwhile. One load at a time: a call while a load is in flight shares it (Skip, then Replay at once),
   * so two loads never adopt the same cached scene.
   */
  loadWizard(): Promise<boolean> {
    if (this.wizard) return Promise.resolve(true)
    this.wizardLoad ??= this.loadWizardOnce().finally(() => {
      this.wizardLoad = null
    })
    return this.wizardLoad
  }

  private async loadWizardOnce(): Promise<boolean> {
    try {
      const urls = [this.wizardUrl(), '/models/staff.glb'] as const
      const [w, staff, book] = await Promise.all([loadModel(urls[0]), loadModel(urls[1]).catch(() => null), loadModel(SPELLBOOK_URL).catch(() => null)])
      if (this.disposed) return false
      this.wizardModels = [{ url: urls[0], model: w }, ...(staff ? [{ url: urls[1], model: staff }] : [])]
      // the spellbook file is shared with the dragon's book: the wizard gets its own skinned copy (shared
      // geometry and materials, so only its own skeleton is freed with the wizard)
      const ownBook = book ? { scene: cloneSkinned(book.scene), animations: book.animations } : null
      this.wizardBook = ownBook?.scene ?? null
      this.wizard = new WizardCharacter(w, staff, ownBook)
      live.wizard.instances++
      this.wizard.reduced = this.opts.reduced
      this.wizard.start()
      // drawn only once the intro shows it (showIntro)
      this.wizard.group.visible = false
      this.world.add(this.wizard.group)
      await this.warm()
      if (this.disposed) return false
      // the intro closed while it loaded (Skip, the slow-network timeout, reduced motion): not wanted any more
      if (!useMagic.getState().introOpen) {
        this.releaseWizard()
        return false
      }
      return true
    } catch {
      return false
    }
  }

  /** Compiles the shaders off the main thread where the browser can (KHR_parallel_shader_compile). */
  async warm(): Promise<void> {
    try {
      await this.renderer.compileAsync(this.scene, this.cam.camera)
    } catch {
      // compiling lazily on the first frame is fine too
    }
  }

  private releaseWizard(): void {
    if (!this.wizard) return
    // the glow and shadow fades of the summoning target the wizard
    gsap.killTweensOf(this.wizard)
    this.wizard.dispose()
    this.wizard = null
    live.wizard.instances--
    if (this.wizardBook) disposeSkeletons(this.wizardBook)
    this.wizardBook = null
    for (const { url, model } of this.wizardModels) release(url, model)
    this.wizardModels = []
    live.wizard.visible = false
    live.wizard.clip = ''
  }

  // ---------------------------------------------------------------- lifecycle

  /** Wires the director and the page listeners once the dragon exists. */
  startDirector(): void {
    const dragon = this.dragon
    if (!dragon || this.director) return
    this.director = new ScrollDirector(dragon, {
      reduced: this.opts.reduced,
      compact: this.opts.compact,
      onEvent: (event, stage) => {
        this.wake()
        if (event === 'pop' && this.director) {
          const a = this.director.anchor(stage)
          this.effects.burst('sparkle', this.cam.toWorld(a.x, a.y - a.size * 0.5, tmp, 80), 8, 70, 14)
        }
        if (event === 'arrive' && stage === 'star-map' && !this.opts.reduced) {
          // the small ice-breath spell over the graph: a puff of snow from the mouth
          this.later(() => this.breath(), 650)
        }
      },
    })
    this.listen()
  }

  /** Shows the dragon resting at its stage (returning visitors, skip, reduced motion). */
  goLive(landing: boolean): void {
    const dragon = this.dragon
    const director = this.director
    if (!dragon || !director) return
    const stage = director.activeFromLayout()
    director.placeAt(stage)
    dragon.group.visible = true
    director.enabled = true
    if (landing && !this.opts.reduced && stage === 'home') {
      // a short, subtle landing for returning visitors
      dragon.run({ name: 'arrive', priority: Priority.Critical }, [{ clip: 'Land', opts: { fade: 0, timeScale: 1.1, from: 0.55 } }])
    }
    useMagic.getState().setPhase('live')
    useUi.getState().setMagicReady(true)
  }

  // ---------------------------------------------------------------- intro

  /** The wizard is loaded and the overlay shows "Click to begin the magic." */
  showIntro(): void {
    if (!this.wizard) return
    this.wizard.group.visible = true
    this.wizard.idling = true
    if (this.dragon) this.dragon.group.visible = false
    useMagic.getState().setIntro(true, false)
    useMagic.getState().setPhase('intro')
  }

  /** Scene 02: the summoning (about 5 s). Every step can be cut short by skip(). */
  begin(): void {
    const w = this.wizard
    const dragon = this.dragon
    const director = this.director
    if (!w || !dragon || !director || useMagic.getState().phase !== 'intro') return
    useMagic.getState().setPhase('summoning')
    this.flown = false
    w.idling = false
    const reading = w.isReading
    const portalAt = new Vector3()
    const portalScreen = { x: 0, y: 0, size: 0 }

    const placePortal = (): void => {
      const box = live.wizard.box
      const portrait = this.cam.height > this.cam.width
      // beside the wizard (above him on portrait screens), on the side the hero dragon will fly to
      portalScreen.size = Math.min(box.h * 0.62, this.cam.width * 0.42)
      portalScreen.x = portrait ? box.x + box.w * 0.5 : box.x + box.w * 0.5 + box.h * 0.62
      portalScreen.y = portrait ? box.y + box.h * 0.08 : box.y + box.h * 0.32
      this.cam.toWorld(portalScreen.x, portalScreen.y, portalAt, 120)
      this.effects.portal.position.copy(portalAt)
      this.effects.portal.scale.setScalar(portalScreen.size)
    }

    const tl = gsap.timeline()
    this.summon = tl
    const emerge = (): void => {
      placePortal()
      // the dragon comes out of the portal, flapping, then flies to the hero stage
      dragon.machine.clear()
      director.hold = { x: portalScreen.x, y: portalScreen.y + portalScreen.size * 0.35, size: portalScreen.size * 0.75 }
      dragon.group.visible = true
      director.pose.presence = 0
      director.pose.yaw = 0.5
      dragon.run({ name: 'summon', priority: Priority.Critical }, [
        { clip: 'TakeOff', opts: { fade: 0, from: 0.55 } },
        { clip: 'Fly', opts: { loop: true, fade: 0.2 }, hold: 0.5 },
      ])
      tl.to(director.pose, { presence: 1, duration: 0.45, ease: 'back.out(1.6)' }, '>')
      this.effects.burst('snow', portalAt, 14, 120, 18)
      tl.call(() => {
        this.flown = true
        director.go('home', { from: { x: portalScreen.x, y: portalScreen.y + portalScreen.size * 0.35, size: portalScreen.size * 0.75 }, entry: 'flying', critical: true })
        // the homepage appears while it flies (soft white fade, no flash)
        useMagic.getState().setIntroLeaving(true)
      }, undefined, '+=0.35')
    }

    w.run(
      [
        reading
          ? { call: () => w.book?.play('Close', 0.1) }
          : { call: () => undefined },
        reading ? { clip: 'CloseBook', opts: { fade: 0.2 } } : { clip: 'LookAtVisitor', opts: { fade: 0.2, timeScale: 1.4 } },
        { clip: 'RaiseStaff', opts: { fade: 0.25 } },
        {
          call: () => {
            this.charging = true
            gsap.to(w, { glow: 1, duration: 0.9, ease: 'sine.in' })
          },
        },
        { clip: 'ChargeMagic', opts: { loop: true, fade: 0.25 }, hold: 0.85 },
        {
          call: () => {
            placePortal()
            this.effects.portal.scale.setScalar(portalScreen.size * 0.2)
            tl.to(this.effects, { portalOpacity: 1, duration: 0.5, ease: 'sine.out' }, 0)
            tl.to(this.effects.portal.scale, { x: portalScreen.size, y: portalScreen.size, duration: 0.6, ease: 'back.out(1.4)' }, 0)
            tl.call(emerge, undefined, 0.55)
            tl.play(0)
          },
        },
        { clip: 'CastSpell', opts: { fade: 0.25 } },
        {
          call: () => {
            this.charging = false
            gsap.to(w, { glow: 0, duration: 0.4 })
            this.effects.hideOrb()
            const box = live.wizard.box
            this.effects.burst('sparkle', this.cam.toWorld(box.x + box.w / 2, box.y + box.h * 0.55, tmp, 200), 26, 150, 20)
            gsap.to(this.effects, { portalOpacity: 0, duration: 0.7, delay: 0.3 })
            gsap.to(w, { shadowOpacity: 0, duration: 0.8, delay: 0.2 })
          },
        },
        { clip: 'Disappear', opts: { fade: 0.2 } },
        {
          call: () => {
            if (this.wizard) this.wizard.group.visible = false
          },
        },
      ],
    )
    tl.pause()

    // the dragon has landed: the intro is over
    const watchLanding = (): void => {
      if (useMagic.getState().phase !== 'summoning') return
      if (this.flown && director.current === 'home' && !director.moving && dragon.machine.current?.name !== 'travel') this.endIntro()
      else this.later(watchLanding, 120)
    }
    this.later(watchLanding, 2500)
  }

  /** Normal end of the summoning: the overlay is gone, the wizard released, the page is live. */
  private endIntro(): void {
    this.closeOverlay()
    this.releaseWizard()
    if (this.director) this.director.enabled = true
    this.director?.sync()
    useMagic.getState().setPhase('live')
    useUi.getState().setMagicReady(true)
  }

  private closeOverlay(): void {
    markIntroSeen()
    useMagic.getState().setIntro(false)
  }

  /** Skip (button, Escape, a click during the summoning, scrolling): straight to the end state. */
  skip(): void {
    const phase = useMagic.getState().phase
    if (phase !== 'intro' && phase !== 'summoning' && phase !== 'loading') {
      if (useMagic.getState().introOpen) this.closeOverlay()
      return
    }
    this.summon?.kill()
    this.summon = null
    // the landing watch and the separate portal fades end here too
    this.clearTimers()
    gsap.killTweensOf(this.effects)
    gsap.killTweensOf(this.effects.portal.scale)
    this.charging = false
    this.effects.portalOpacity = 0
    this.effects.hideOrb()
    this.closeOverlay()
    this.releaseWizard()
    if (this.dragon && this.director) {
      this.dragon.machine.clear()
      this.goLive(false)
    }
  }

  /** "Replay the magic": the overlay and the wizard again, then the summoning on click. */
  async replay(): Promise<void> {
    if (useMagic.getState().phase !== 'live' || this.opts.reduced) return
    const director = this.director
    if (!director) return
    useMagic.getState().setIntro(true, true)
    useMagic.getState().setPhase('loading')
    director.enabled = false
    // the summoned dragon lands in the hero: start from the top, hidden behind the white overlay
    window.scrollTo({ top: 0, behavior: 'instant' })
    const ok = await this.loadWizard()
    if (this.disposed) return
    if (!ok || !useMagic.getState().introOpen) {
      this.closeOverlay()
      this.goLive(false)
      return
    }
    this.dragon?.machine.clear()
    if (this.dragon) this.dragon.group.visible = false
    this.showIntro()
  }

  private breath(): void {
    const dragon = this.dragon
    if (!dragon) return
    const jaw = dragon.model.getObjectByName('jaw') ?? dragon.model.getObjectByName('head')
    if (!jaw) return
    jaw.getWorldPosition(tmp)
    tmp.z += 60
    const dir = tmp2.set(dragon.pivot.rotation.y > 0 ? 1 : -1, 0.15, 0.2).normalize()
    this.effects.burst('snow', tmp, 18, 90, 16, dir)
  }

  // ---------------------------------------------------------------- page listeners

  private listen(): void {
    const on = <K extends keyof WindowEventMap>(target: Window | Document | Element, type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions): void => {
      target.addEventListener(type, fn as EventListener, opts)
      this.cleanups.push(() => {
        target.removeEventListener(type, fn as EventListener, opts)
      })
    }
    const bus = (type: string, fn: () => void): void => {
      magicBus.addEventListener(type, fn)
      this.cleanups.push(() => {
        magicBus.removeEventListener(type, fn)
      })
    }
    bus('begin', () => {
      this.begin()
      this.wake()
    })
    bus('skip', () => {
      this.skip()
      this.wake()
    })
    bus('pet', () => {
      this.lastActivity = performance.now()
      this.dragon?.react('pet')
      this.wake()
    })
    bus('replay', () => {
      void this.replay().then(() => this.wake())
      this.wake()
    })

    // clicking the dragon: head, nose (sometimes a sneeze), body. Raycast on the dragon only; page clicks are
    // never prevented (the dragon stands in empty, aria-hidden stage boxes)
    on(window, 'pointerdown', (e) => {
      this.lastActivity = performance.now()
      const dragon = this.dragon
      if (!dragon || useMagic.getState().phase !== 'live' || !live.dragon.visible) return
      if ((e.target as Element | null)?.closest('a, button, input, textarea, select, summary, [data-graph-shell]')) return
      if (!this.inBox(e.clientX, e.clientY)) return
      const zone = dragon.pick((e.clientX / this.cam.width) * 2 - 1, -(e.clientY / this.cam.height) * 2 + 1, this.cam.camera)
      if (!zone) return
      if (dragon.react(zone) && zone === 'nose' && dragon.clip !== 'Sneeze') this.sneezeLater()
    }, { passive: true })
    on(window, 'pointermove', (e) => {
      this.lastActivity = performance.now()
      if (e.pointerType !== 'mouse') return
      const now = performance.now()
      if (now - this.hoverCheckAt < 90) return
      this.hoverCheckAt = now
      const over = useMagic.getState().phase === 'live' && live.dragon.visible && this.inBox(e.clientX, e.clientY) && !(e.target as Element | null)?.closest('a, button, [data-graph-shell]')
      const hit = over && this.dragon ? this.dragon.pick((e.clientX / this.cam.width) * 2 - 1, -(e.clientY / this.cam.height) * 2 + 1, this.cam.camera) !== null : false
      if (hit !== this.pointerOver) {
        this.pointerOver = hit
        document.body.style.cursor = hit ? 'pointer' : ''
      }
    }, { passive: true })
    on(window, 'scroll', () => {
      this.lastActivity = performance.now()
    }, { passive: true })
    on(window, 'resize', () => {
      this.director?.sync()
    }, { passive: true })
    on(window, 'orientationchange', () => {
      this.director?.sync()
    })
    // nav jumps: Lenis or the browser lands far away; the active section is re-read when it settles
    on(window, 'hashchange', () => {
      this.director?.sync()
    })

    // contact: hovering or focusing a link wakes the sleeping dragon for a happy moment (the link acts at once)
    const contact = document.getElementById('contact')
    if (contact) {
      const wake = (e: Event): void => {
        if (!(e.target as Element | null)?.closest('a, button')) return
        if (this.director?.current !== 'contact' || this.director.moving) return
        this.dragon?.react('wake')
        this.wake()
      }
      on(contact, 'pointerover', wake)
      on(contact, 'focusin', wake)
    }

    // experience: it looks toward each milestone as it enters
    const milestones = [...document.querySelectorAll<HTMLElement>('#experience ol > li')]
    if (milestones.length) {
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting || this.director?.current !== 'experience') continue
            const r = entry.target.getBoundingClientRect()
            this.director.focus = { x: r.left + Math.min(r.width, 300) / 2, y: r.top + 40, until: performance.now() + 2600 }
          }
        },
        { threshold: 0.6 },
      )
      for (const m of milestones) io.observe(m)
      this.cleanups.push(() => {
        io.disconnect()
      })
    }

    // projects: it looks toward the hovered or focused card
    const projects = document.getElementById('projects')
    if (projects) {
      const look = (e: Event): void => {
        const card = (e.target as Element | null)?.closest<HTMLElement>('li[id^="project-"]')
        if (!card || !this.director) return
        const r = card.getBoundingClientRect()
        this.director.focus = { x: r.left + r.width * 0.3, y: r.top + r.height * 0.4, until: performance.now() + 4000 }
        if (this.director.current === 'projects' && !this.director.moving && Math.random() < 0.25) this.dragon?.run({ name: 'section:peek', priority: Priority.Section }, [...(this.dragon.toStand()), { clip: 'Peek', opts: { fade: 0.3 } }])
      }
      on(projects, 'pointerover', look)
      on(projects, 'focusin', look)
    }

    // the graph: never cover its controls or panel. Explore, fullscreen and the phone sheet hide the dragon;
    // the desktop panel shrinks it a little and it looks toward the graph
    const graphState = (): void => {
      const s = useGraph.getState()
      const atGraph = this.director?.current === 'star-map' || this.director?.target === 'star-map'
      const desktop = window.matchMedia('(min-width: 64rem)').matches
      const hidden = s.fullscreen || (atGraph && (s.explore || (!desktop && s.selectedId !== null)))
      const shrink = atGraph && desktop && s.selectedId !== null
      const v = hidden ? 0 : shrink ? 0.72 : 1
      if (v !== this.graphHide.v) {
        gsap.to(this.graphHide, { v, duration: hidden ? 0.2 : 0.4, ease: 'sine.inOut', overwrite: true, onUpdate: this.wake })
      }
      if (shrink && this.director) {
        const stage = document.querySelector('[data-graph-stage]')?.getBoundingClientRect()
        if (stage) this.director.focus = { x: stage.left + stage.width * 0.45, y: stage.top + stage.height * 0.5, until: performance.now() + 3000 }
      }
    }
    this.cleanups.push(useGraph.subscribe(graphState))
    const graphInterval = setInterval(graphState, 600)
    this.cleanups.push(() => {
      clearInterval(graphInterval)
    })
  }

  private sneezeLater(): void {
    // the snow puff lands on the sneeze itself (about 0.9 s into the 1.5 s clip)
    this.later(() => this.breath(), 900)
  }

  /** Bottom of the sticky site header in viewport px (nothing is drawn under it). 0 while the intro covers it. */
  private headerBottom(): number {
    if (useMagic.getState().introOpen) return 0
    const r = document.querySelector('header')?.getBoundingClientRect()
    return r ? Math.max(0, r.bottom) : 0
  }

  /** Fixed page UI the dragon is never drawn over ([data-magic-avoid]: the chat widget), as boxes this frame. */
  private avoidBoxes(): DOMRect[] {
    if (useMagic.getState().introOpen) return []
    const boxes: DOMRect[] = []
    for (const el of document.querySelectorAll('[data-magic-avoid]')) {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) boxes.push(r)
    }
    return boxes
  }

  private inBox(x: number, y: number): boolean {
    const b = live.dragon.box
    return b.w > 0 && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
  }

  // ---------------------------------------------------------------- frame

  /** Advances everything by dt. Returns true while something on screen moves (keep rendering). */
  update(dt: number, width: number, height: number): boolean {
    if (this.cam.width !== width || this.cam.height !== height) this.cam.resize(width, height)
    const phase = useMagic.getState().phase
    const now = performance.now()
    let busy = false

    // the wizard stands on its overlay box ([data-magic-wizard])
    const w = this.wizard
    if (w && w.group.visible) {
      const el = document.querySelector<HTMLElement>('[data-magic-wizard]')
      const r = el?.getBoundingClientRect()
      if (r && r.width > 0) {
        const size = r.height * 0.9
        this.cam.toWorld(r.left + r.width / 2, r.bottom - r.height * 0.04, w.group.position, -100)
        w.group.scale.setScalar(size / WIZARD_HEIGHT)
        live.wizard.box = { x: r.left + r.width / 2 - size * 0.4, y: r.bottom - size, w: size * 0.8, h: size }
      }
      this.aim(w.look.target, w.group.position, w.group.scale.x, 0.85)
      w.update(dt)
      if (this.charging || w.glow > 0.01 || (phase === 'intro' && !this.opts.reduced)) {
        w.orbPosition(tmp)
        this.effects.setOrb(tmp, 26 + w.group.scale.x * 0.08, w.glow)
        if (this.charging) this.effects.orbit(tmp, 18 + w.group.scale.x * 0.05, dt, 28, 12)
      }
      live.wizard.visible = true
      busy = true
    } else live.wizard.visible = false

    const dragon = this.dragon
    const director = this.director
    if (dragon && director && dragon.group.visible) {
      const a = director.frame()
      const shown = director.pose.presence * this.graphHide.v
      this.cam.toWorld(a.x, a.y, dragon.group.position, 0)
      let scale = (a.size / MODEL_HEIGHT) * Math.max(0.0001, shown)
      dragon.group.scale.setScalar(scale)
      dragon.pivot.rotation.y = director.pose.yaw
      dragon.altitude = director.flying || director.hold ? 1 : 0
      // look target: a focus point (milestone, card, graph), else the cursor, else the visitor (straight out)
      const f = director.focus && director.focus.until > now ? director.focus : null
      if (f) this.cam.toWorld(f.x, f.y, dragon.look.target, a.size * 0.6)
      else if (this.pointer.known && this.pointer.idleFor(now) < 8) this.aim(dragon.look.target, dragon.group.position, scale, 1.25)
      else this.cam.toWorld(a.x, a.y - a.size * 0.75, dragon.look.target, a.size * 3)
      dragon.update(dt)
      // Never cut by the screen edge, drawn under the header or over the chat widget: the drawn box (this frame's
      // pose, DragonCharacter.bounds) must fit inside the visible area, or the dragon is not drawn at all; it fades
      // back in once it fits again.
      const near = a.x > -a.size && a.x < width + a.size && a.y > -a.size * 0.2 && a.y - a.size < height && shown > 0.02
      const full = near ? dragon.bounds(this.cam.camera, width, height) : { x: 0, y: 0, w: 0, h: 0 }
      const top = this.headerBottom()
      const avoid = near ? this.avoidBoxes() : []
      const inside = (b: { x: number; y: number; w: number; h: number }): boolean =>
        b.w > 0 &&
        b.x >= 0 &&
        b.x + b.w <= width &&
        b.y >= top &&
        b.y + b.h <= height &&
        !avoid.some((r) => b.x < r.right && b.x + b.w > r.left && b.y < r.bottom && b.y + b.h > r.top)
      const fits = near && inside(full)
      this.edgeVis = fits ? Math.min(1, this.edgeVis + dt * 4) : 0
      const presence = shown * this.edgeVis
      let drawnBox = full
      if (this.edgeVis < 1) {
        // fading in: smaller, toward the feet. The smaller pose is measured again (it is not a scaled copy of the
        // full box), so every drawn frame of the fade fits too
        scale = (a.size / MODEL_HEIGHT) * Math.max(0.0001, presence)
        dragon.group.scale.setScalar(scale)
        if (presence > 0.02) drawnBox = dragon.bounds(this.cam.camera, width, height)
      }
      const onScreen = fits && presence > 0.02 && inside(drawnBox)
      // a fade frame that would not fit is not drawn
      if (!onScreen && presence > 0.02) dragon.group.scale.setScalar((a.size / MODEL_HEIGHT) * 0.0001)
      const box = onScreen ? drawnBox : { x: 0, y: 0, w: 0, h: 0 }
      live.dragon.box = box
      live.dragon.meshBox = onScreen && this.debug ? dragon.meshBounds(this.cam.camera, width, height) : { x: 0, y: 0, w: 0, h: 0 }
      live.dragon.visible = onScreen
      live.dragon.x = a.x
      live.dragon.y = a.y
      live.dragon.size = a.size * presence
      live.dragon.state = dragon.activity
      live.dragon.clip = dragon.clip
      // minimal floating ice motes around the resting hero dragon
      if (onScreen && director.current === 'home' && !director.moving && !this.opts.compact) {
        this.effects.drift(this.cam.toWorld(a.x, a.y - a.size * 0.2, tmp, -50), a.size * 1.4, dt, 0.8, 12)
      }
      // an activity in progress (a landing, a reaction) keeps ticking while the dragon is not drawn, so it finishes
      // (the summoning ends on the hero landing, which may be below the fold on a phone)
      busy ||= onScreen || director.moving || dragon.machine.current !== null
    } else {
      live.dragon.visible = false
      live.dragon.box = { x: 0, y: 0, w: 0, h: 0 }
    }

    this.effects.update(dt)
    live.particles = this.effects.spawned
    busy ||= this.effects.busy
    live.frames++
    return busy
  }

  /** Points a look target at the cursor, on a plane a little in front of the character. */
  private aim(out: Vector3, at: Vector3, scale: number, forward: number): void {
    if (!this.pointer.known) {
      out.set(at.x, at.y + scale * 0.4, at.z + scale * forward * 2)
      return
    }
    this.cam.toWorld(this.pointer.x, this.pointer.y, out, at.z + scale * forward)
  }

  /** Seconds since the visitor last scrolled, moved or tapped (idle throttling). */
  get idleSeconds(): number {
    return (performance.now() - this.lastActivity) / 1000
  }

  render(): void {
    const gl = this.renderer
    const auto = gl.autoClear
    gl.autoClear = false
    gl.setScissorTest(false)
    gl.setViewport(0, 0, this.cam.width, this.cam.height)
    gl.clearDepth()
    gl.render(this.scene, this.cam.camera)
    gl.autoClear = auto
    live.calls = gl.info.render.calls
  }

  dispose(): void {
    this.disposed = true
    this.summon?.kill()
    this.summon = null
    this.clearTimers()
    gsap.killTweensOf(this.graphHide)
    gsap.killTweensOf(this.effects)
    gsap.killTweensOf(this.effects.portal.scale)
    for (const undo of this.cleanups) undo()
    this.cleanups = []
    document.body.style.cursor = ''
    this.director?.dispose()
    this.director = null
    // the wizard first: its spellbook clone shares the dragon's book resources, released just below
    this.releaseWizard()
    this.dragon?.dispose()
    this.dragon = null
    for (const { url, model } of this.dragonModels) release(url, model)
    this.dragonModels = []
    this.effects.dispose()
    this.lights.dispose(this.scene)
    this.pointer.dispose()
    live.dragon.visible = false
    live.dragon.box = { x: 0, y: 0, w: 0, h: 0 }
    // no layer, no Replay (it would do nothing)
    useUi.getState().setMagicReady(false)
  }
}
