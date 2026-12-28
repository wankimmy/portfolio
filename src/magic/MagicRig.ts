/**
 * MagicRig (the CharacterManager): owns the magic layer's scene, camera, lights, effects, the dragon, the
 * wizard and the ScrollDirector, and runs the intro (the wizard waits, then the summoning) and the two
 * characters in the page (brief sections 9 to 12, 17). Rendered by MagicScene.tsx as one extra pass in the
 * persistent canvas. No React here.
 *
 * Phases (src/store/magic.ts): loading -> intro (wizard waits) -> summoning -> live, or straight loading -> live
 * (a deep link or a phone, intro skipped or timed out). Any load failure: fallback (still renders).
 *
 * The look: both characters are drawn as die-cut stickers (DieCut.ts), like their still renders. Phones and the
 * low tier have no screen pass: there they are drawn straight to the canvas with an ink rim in their own shader.
 * The clock: nothing here runs on its own for long. A trigger (an arrival, a flight, the pointer near a character,
 * a click, the intro) opens a burst of at most BURST_MS; when it is over and no scripted move is running, the
 * characters hold their pose and the canvas stops asking for frames. They still follow the page when it scrolls.
 */
import { gsap } from 'gsap'
import { Group, Scene, Vector3, Vector4, WebGLRenderTarget, type Object3D, type WebGLRenderer } from 'three'
import { useGraph } from '../graph/state.ts'
import { live, magicBus, useMagic } from '../store/magic.ts'
import { useUi } from '../store/ui.ts'
import type { Tier } from '../store/quality.ts'
import { disposeSkeletons, heldModels, loadModel, release, type LoadedModel } from '../three/AssetLoader.ts'
import { CameraController } from './CameraController.ts'
import { JUMP_LAND_MS, JUMP_MS, MODEL_HEIGHT } from './choreography.ts'
import { DragonCharacter } from './DragonCharacter.ts'
import { LightingRig } from './LightingRig.ts'
import { DieCut, inkRim, setInkRim, setRimInk } from './DieCut.ts'
import { FX_LAYER, MagicEffects } from './MagicEffects.ts'
import { PointerTracking } from './PointerTracking.ts'
import { onTheme } from '../store/theme.ts'
import { tokenValue } from './palette.ts'
import { debugIdle, debugMagic } from './prefs.ts'
import { play } from './sound.ts'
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
/**
 * How the 3D wizard sits in his box (the hero's [data-wizard-slot], the box of his still render): his height as
 * a share of the box, where his feet stand from the box's bottom, and his centre line from its left.
 */
const WIZARD_FIT = { size: 0.98, foot: 0.022, x: 0.5 }
/** His box's width to its height (the still render's, 508 x 931): a box squashed or stretched off it squashes him too */
const WIZARD_ASPECT = 508 / 931
/** The longest a burst of life lasts after its trigger (ms). Then a still. */
const BURST_MS = 5000
/** A landing on a rest (no box in view when the scroll stopped): the flight, the landing and sitting down, then a still. */
const REST_BURST_MS = 3000
/** A tap on Frosty or the Pet button: his answer (the icy breath) and a moment after it, then a still, well inside 5 s. */
const PET_BURST_MS = 4200
/**
 * The icy breath on the IceBreath clip's own clock (s; 2 s at 30 fps: he breathes in to 0.67, blows to about 1.47):
 * the sound starts as he opens his mouth, the frost flame is emitted for 0.63 s. Its particles live 0.55 s at the
 * most, so the whole effect is 1.18 s (the bigger breath of 2026-12-07 is longer in px, not in time).
 */
const BREATH = { sound: 0.5, from: 0.62, to: 1.25 } as const
/**
 * The sneeze on the Sneeze clip's own clock (s; 1.5 s): the "achoo" starts a little before the sneeze itself (its
 * breath in comes first), the snow puff leaves his nose on the sneeze.
 */
const SNEEZE = { sound: 0.7, puff: 0.9 } as const
/**
 * A tap's answer runs on the wall clock, not on the canvas's capped frame step (round 6, A4): each frame steps
 * his clips and the particles by the time that really passed, this much at the most (s). So it takes the same
 * time at 8 frames a second as at 60. Below 4 frames a second the deadline ends it.
 */
const ANSWER_STEP_MAX = 0.25
/** The deadline of a tap's answer: this long after it should be over by its own clips (ms). Never before the burst ends. */
const ANSWER_SLACK_MS = 300
/**
 * And never later than this (ms after the tap), whatever its clips add up to (round 7: asleep at Contact they
 * added up to 7.2 s, and the deadline followed them). One last frame is drawn after it, and at 2 frames a second
 * that frame comes half a second later, so this keeps it inside 5 s.
 */
const ANSWER_MAX_MS = 4300
/** The wizard's first idle beat on the intro layer starts this soon (s), so it plays inside the first burst. */
const INTRO_BEAT_S = 0.8
/** His idle beats start only this long (ms) before a burst ends, so they end with it: the short ones, and the read. */
const BEAT_FITS_MS = 2500
const READ_FITS_MS = 3800
/** how close the pointer has to come to a character to stir it (CSS px around its box) */
const NEAR_PX = 180
/** gap (px) kept between the flying dragon's drawn box and the edges of the visible area */
const EDGE = 6
const NO_BOX = { x: 0, y: 0, w: 0, h: 0 }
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
  private readonly fx = new Group()
  /** the sticker pass; null on phones and the low tier (no post-processing there, .bossku/DESIGN.md) */
  private readonly dieCut: DieCut | null
  dragon: DragonCharacter | null = null
  private wizard: WizardCharacter | null = null
  private wizardModels: { url: string; model: LoadedModel }[] = []
  /** the wizard's own copy of the spellbook (its skeleton is the wizard's; geometry and materials are shared) */
  private wizardBook: Object3D | null = null
  /** the wizard load in flight, shared by every caller until it settles */
  private wizardLoad: Promise<boolean> | null = null
  director: ScrollDirector | null = null
  private charging = false
  /** the summoned dragon has set off for the hero (the landing watch may end the intro) */
  private flown = false
  private disposed = false
  private cleanups: (() => void)[] = []
  /** the dragon is hidden for the graph's panel, explore or fullscreen (0 hidden .. 1 shown); GSAP owns it */
  private readonly graphHide = { v: 1 }
  /** the current burst of life ends at this time (performance.now) */
  private stirUntil = 0
  /** the icy breath: its sound was started for the IceBreath clip that plays now, and that clip's time last frame */
  private breathHeard = false
  private breathAt = 0
  /** the sneeze: its sound and its snow puff were started for the Sneeze clip that plays now */
  private sneezeHeard = false
  private sneezePuffed = false
  /** the wall clock of a tap's answer: when the last frame was stepped, and when the answer's time is up (0: none) */
  private clockAt = 0
  private answerUntil = 0
  private answerTimer: ReturnType<typeof setTimeout> | null = null
  /** a few ice motes drift around Frosty until this time (just after he lands in the hero) */
  private moteUntil = 0
  /** the test knob ?debug=magic&idle=<name> keeps the characters awake, so a rare idle can be watched */
  private readonly awake = debugIdle() !== null
  private wizardSlot: HTMLElement | null = null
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
  /** stops listening for a change of theme */
  private readonly offTheme: () => void

  setWake(fn: () => void): void {
    this.wake = fn
  }

  constructor(renderer: WebGLRenderer, opts: RigOptions) {
    this.renderer = renderer
    this.opts = { ...opts }
    this.scene.add(this.world, this.fx)
    // the characters' sticker edge: MSAA in the offscreen target (the canvas's own does not reach it). Phones and
    // the low tier get no screen pass: the ink edge is a rim in the characters' own shader (inkRim)
    this.dieCut = opts.compact || opts.tier === 'low' ? null : new DieCut(tokenValue('ink'), opts.pixelRatio > 1.25 ? 2 : 4)
    setInkRim(!this.dieCut)
    this.lights = new LightingRig(this.scene, renderer, opts.tier !== 'low')
    const density = opts.tier === 'high' ? 1 : opts.tier === 'medium' ? 0.6 : 0.35
    this.baseDensity = opts.compact ? density * 0.6 : density
    // full pools at the tier's budget; reduced motion only stops emission (it can be turned off later)
    // (the particle budget, .bossku/DESIGN.md: 700 alive at the most on a desktop, 120 on a phone)
    this.effects = new MagicEffects(this.fx, this.baseDensity, !opts.reduced, opts.compact ? 120 : 700)
    this.effects.pixelRatio = opts.pixelRatio
    // the test hook reads the renderer's memory and the loader's models when asked, never per frame
    if (this.debug) live.probe = () => ({ geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, models: heldModels() })
    this.offTheme = onTheme(() => {
      this.retheme()
    })
    this.noteColors()
  }

  /**
   * A change of theme while the layer runs (src/store/theme.ts): the same scene, lights, characters and effects
   * read their colours from the tokens again, and one new frame is drawn. Nothing is built again.
   */
  private retheme(): void {
    if (this.disposed) return
    const ink = tokenValue('ink')
    this.dieCut?.setInk(ink)
    setRimInk(ink)
    this.lights.retint()
    this.effects.retint()
    this.wizard?.retint()
    this.noteColors()
    this.wake()
  }

  private noteColors(): void {
    if (this.debug) live.colors = { ink: tokenValue('ink'), light: tokenValue('light'), rim: tokenValue('light-rim') }
  }

  /** A timeout that skip() and dispose() cancel. */
  private later(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
    const id = setTimeout(() => {
      this.timers.delete(id)
      if (!this.disposed) fn()
    }, ms)
    this.timers.add(id)
    return id
  }

  private clearTimers(): void {
    for (const id of this.timers) clearTimeout(id)
    this.timers.clear()
    this.answerTimer = null
    this.answerUntil = 0
  }

  /** Something happened: the characters come alive for a moment (at most BURST_MS), then hold still again. */
  private stir(ms = BURST_MS): void {
    this.stirUntil = Math.max(this.stirUntil, performance.now() + ms)
    this.wake()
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
    return this.opts.compact || this.opts.tier === 'low' ? `/models/dragon-mobile.glb?v=${__CHARACTER_VERSION__}` : `/models/dragon.glb?v=${__CHARACTER_VERSION__}`
  }

  private wizardUrl(): string {
    return this.opts.compact || this.opts.tier === 'low' ? `/models/wizard-mobile.glb?v=${__CHARACTER_VERSION__}` : `/models/wizard.glb?v=${__CHARACTER_VERSION__}`
  }

  /**
   * Loads a character's models together; the first one is required (throws when it fails). Resolves null when the
   * rig was thrown away meanwhile (a resize across the phone breakpoint rebuilds it). In both cases what did
   * arrive is handed back to the loader, so a load nobody waits for any more leaves no decoded model behind.
   */
  private async claim(urls: readonly string[]): Promise<{ models: (LoadedModel | null)[]; held: { url: string; model: LoadedModel }[] } | null> {
    const required: { error: Error | null } = { error: null }
    const models = await Promise.all(
      urls.map((url, i) =>
        loadModel(url).catch((err: unknown) => {
          if (i === 0) required.error = err instanceof Error ? err : new Error(`could not load ${url}`)
          return null
        }),
      ),
    )
    const held = urls.flatMap((url, i) => {
      const model = models[i]
      return model ? [{ url, model }] : []
    })
    if (!required.error && !this.disposed) return { models, held }
    for (const { url, model } of held) release(url, model)
    if (required.error) throw required.error
    return null
  }

  /** Loads the dragon (required) and its spellbook. Throws on failure: the caller falls back. */
  async loadDragon(): Promise<void> {
    const url = this.dragonUrl()
    const got = await this.claim([url, SPELLBOOK_URL])
    const [dragon, book = null] = got?.models ?? []
    if (!got || !dragon) return
    // the dragon holds the loaded spellbook; the wizard gets a skinned clone of it that shares its geometry and
    // materials and holds a claim of its own on the file, so the book's GPU resources go with its last holder
    this.dragonModels = got.held
    if (!this.dieCut) for (const { model } of this.dragonModels) inkRim(model.scene, tokenValue('ink'))
    this.dragon = new DragonCharacter(dragon, book)
    this.dragon.reduced = this.opts.reduced
    this.dragon.group.visible = false
    this.world.add(this.dragon.group)
  }

  /**
   * Loads the wizard and its props. Resolves false on failure (the intro is skipped silently and the hero keeps
   * his still render). One load at a time: a call while a load is in flight shares it (Skip, then Replay at
   * once), so two loads never adopt the same cached scene.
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
      const got = await this.claim([this.wizardUrl(), '/models/staff.glb', SPELLBOOK_URL])
      const [w, staff = null, book = null] = got?.models ?? []
      if (!got || !w) return false
      this.wizardModels = got.held
      if (!this.dieCut) for (const model of [w, staff, book]) if (model) inkRim(model.scene, tokenValue('ink'))
      // the spellbook file is shared with the dragon's book: the wizard gets its own skinned copy (shared
      // geometry and materials, so with the wizard go only its own skeleton and its claim on the file)
      const ownBook = book ? { scene: cloneSkinned(book.scene), animations: book.animations } : null
      this.wizardBook = ownBook?.scene ?? null
      this.wizard = new WizardCharacter(w, staff, ownBook)
      live.wizard.instances++
      this.wizard.reduced = this.opts.reduced
      this.wizard.start()
      // drawn only once the intro or the live page shows him (showWizard)
      this.wizard.group.visible = false
      this.world.add(this.wizard.group)
      await this.warm()
      return !this.disposed
    } catch {
      return false
    }
  }

  /**
   * Gets the shaders ready before anything is shown with them. First they are compiled off the main thread where
   * the browser can (KHR_parallel_shader_compile), each for the pass that draws it (a program is keyed on its
   * target and lights, so one compiled for another pass would not be used). Then everything is drawn once into
   * a tiny offscreen target: some drivers (ANGLE on Direct3D) finish a program only at its first real draw, and
   * that first draw of Frosty stalled the frame he appeared in by 60 to 110 ms (measured 2026-12-07, headed
   * Edge: GetProgramiv waiting on the GPU process when his meshes were first drawn, at the summoning's rise).
   */
  async warm(): Promise<void> {
    const gl = this.renderer
    const camera = this.cam.camera
    try {
      // the characters: into the die-cut target where there is one, with the scene's lights (layer 0)
      if (this.dieCut) gl.setRenderTarget(this.dieCut.target)
      const characters = gl.compileAsync(this.world, camera, this.scene)
      gl.setRenderTarget(null)
      // the effects: straight to the screen, on their own layer (render() draws them so)
      camera.layers.set(FX_LAYER)
      const effects = gl.compileAsync(this.fx, camera, this.scene)
      camera.layers.set(0)
      await Promise.all([characters, effects])
      if (!this.disposed) this.drawOnce()
    } catch {
      gl.setRenderTarget(null)
      camera.layers.set(0)
      // compiling lazily on the first frame is fine too
    }
  }

  /**
   * One draw of every character mesh (hidden ones too, none culled) where nobody sees it, into the same kind of
   * target they are drawn into later (three keys a program on that too): with the die-cut pass a 16 px target,
   * without it (phones, the low tier) the canvas itself, inside one scissored pixel that is cleared at once.
   */
  private drawOnce(): void {
    const gl = this.renderer
    const shown: Object3D[] = []
    const culled: Object3D[] = []
    this.world.traverse((o) => {
      if (!o.visible) {
        o.visible = true
        shown.push(o)
      }
      if (o.frustumCulled) {
        o.frustumCulled = false
        culled.push(o)
      }
    })
    const target = this.dieCut ? new WebGLRenderTarget(16, 16, { samples: this.dieCut.target.samples }) : null
    const before = gl.getRenderTarget()
    const auto = gl.autoClear
    const viewport = gl.getViewport(new Vector4())
    try {
      gl.setRenderTarget(target)
      if (!target) {
        gl.setViewport(0, 0, 1, 1)
        gl.setScissor(0, 0, 1, 1)
        gl.setScissorTest(true)
      }
      gl.autoClear = false
      gl.render(this.scene, this.cam.camera)
      if (!target) gl.clear(true, true, false)
    } finally {
      gl.autoClear = auto
      gl.setScissorTest(false)
      gl.setRenderTarget(before)
      gl.setViewport(viewport)
      target?.dispose()
      for (const o of shown) o.visible = false
      for (const o of culled) o.frustumCulled = true
    }
  }

  /** The wizard takes his place (the intro, or the hero once the page is live): his still render gives way. */
  showWizard(quick = true): void {
    if (!this.wizard || this.disposed) return
    // in the page he makes short idle beats only; while he waits on the intro layer he may read his book
    this.wizard.quick = quick
    this.wizard.group.visible = true
    useMagic.getState().setWizard(true)
    this.stir()
  }

  private releaseWizard(): void {
    if (!this.wizard) return
    useMagic.getState().setWizard(false)
    // the glow fade of the summoning targets the wizard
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
        if (event === 'layout') {
          this.wake()
          return
        }
        if (event === 'rest') {
          // the scroll was the trigger, and its burst ends with this landing: no new one starts
          this.stirUntil = performance.now() + REST_BURST_MS
          this.wake()
          return
        }
        this.stir()
        if (event === 'arrive' && stage === 'home' && !this.opts.reduced) this.moteUntil = performance.now() + 1200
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

  /** Shows the dragon resting at its stage and the wizard in the hero (a load with no intro, skip). */
  goLive(landing: boolean): void {
    const dragon = this.dragon
    const director = this.director
    if (!dragon || !director) return
    const stage = director.activeFromLayout()
    director.placeAt(stage)
    dragon.group.visible = true
    director.enabled = true
    if (landing && !this.opts.reduced && stage === 'home') {
      // a short, subtle landing when there was no intro
      dragon.run({ name: 'arrive', priority: Priority.Critical }, [{ clip: 'Land', opts: { fade: 0, timeScale: 1.1, from: 0.55 } }])
    }
    this.showWizard()
    useMagic.getState().setPhase('live')
    useUi.getState().setMagicReady(true)
    this.stir()
  }

  // ---------------------------------------------------------------- intro

  /** The wizard is loaded and stands in his place on the white layer, beside "Click to begin the magic." */
  showIntro(): void {
    if (!this.wizard) return
    this.showWizard(false)
    // he looks alive to a visitor who just arrived: the first idle beat comes at once, inside the burst
    this.wizard.beatSoon(INTRO_BEAT_S)
    if (this.dragon) this.dragon.group.visible = false
    useMagic.getState().setIntro(true, false)
    useMagic.getState().setPhase('intro')
  }

  /**
   * The summoning, about 4 s from the click to the hero: the staff goes up and charges, the cast throws small blue
   * stars from the orb (the DOM layer lets the skill words drift out to their places at the same moment), Frosty
   * rises in a burst of ice above his perch and glides down onto the label while the white layer fades and the
   * name sets. The wizard stays. Every step can be cut short by skip().
   */
  begin(): void {
    const w = this.wizard
    const dragon = this.dragon
    const director = this.director
    if (!w || !dragon || !director || useMagic.getState().phase !== 'intro') return
    useMagic.getState().setPhase('summoning')
    // the cast is heard: a chime, on the click that began it (owner, 2026-12-07)
    play('cast')
    this.flown = false
    w.idling = false
    const reading = w.isReading
    // phones (owner, 2026-12-07): he casts the spell where he waits, in the middle of the screen, and then jumps
    // down to his hero place (a CSS animation of his button, which he follows); the white layer starts to leave
    // as he lands, so the hero's name appears at the top, and Frosty rises once he stands
    const jump = this.opts.compact && !this.opts.reduced

    const rise = (): void => {
      if (useMagic.getState().phase !== 'summoning') return
      const perch = director.anchor('home')
      const size = perch.size * 0.8
      const from = { x: perch.x + perch.size * 0.3, y: Math.max(size + 24, perch.y - perch.size * 1.3), size }
      dragon.machine.clear()
      director.hold = from
      dragon.group.visible = true
      director.pose.presence = 0
      director.pose.yaw = -0.4
      dragon.run({ name: 'summon', priority: Priority.Critical }, [
        { clip: 'TakeOff', opts: { fade: 0, from: 0.55 } },
        { clip: 'Fly', opts: { loop: true, fade: 0.2 }, hold: 0.5 },
      ])
      gsap.to(director.pose, { presence: 1, duration: 0.45, ease: 'back.out(1.6)' })
      this.effects.burst('snow', this.cam.toWorld(from.x, from.y - size * 0.5, tmp, 80), 20, 130, 18)
      this.later(() => {
        this.flown = true
        director.go('home', { from, entry: 'flying', critical: true })
        // the homepage appears while it flies (the white layer fades, the name sets)
        useMagic.getState().setIntroLeaving(true)
      }, 420)
    }

    w.run([
      { call: () => (reading ? w.book?.play('Close', 0.1) : undefined) },
      ...(reading ? [{ clip: 'CloseBook', opts: { fade: 0.2, timeScale: 1.6 } }] : []),
      { clip: 'RaiseStaff', opts: { fade: 0.2, timeScale: 1.3 } },
      {
        call: () => {
          this.charging = true
          gsap.to(w, { glow: 1, duration: 0.5, ease: 'sine.in' })
        },
      },
      { clip: 'ChargeMagic', opts: { loop: true, fade: 0.2 }, hold: 0.5 },
      {
        call: () => {
          // the cast: small blue stars fly from the orb, and the DOM layer sends the logos out of it (it reads
          // where the orb is on screen when the cast flag is set)
          w.orbPosition(tmp)
          live.wizard.orb = this.cam.toScreen(tmp)
          useMagic.getState().setIntroCast(true)
          tmp.z = 200
          this.effects.burst('sparkle', tmp, 30, 190, 20)
          if (!jump) this.later(rise, 120)
        },
      },
      { clip: 'CastSpell', opts: { fade: 0.2 } },
      {
        call: () => {
          this.charging = false
          gsap.to(w, { glow: 0, duration: 0.4 })
          this.effects.hideOrb()
          if (!jump) return
          useMagic.getState().setIntroJump(true)
          this.later(() => useMagic.getState().setIntroLeaving(true), JUMP_LAND_MS)
          this.later(rise, JUMP_MS)
        },
      },
      { clip: 'Idle', opts: { loop: true, fade: jump ? 0.15 : 0.4 } },
    ])

    // the dragon has landed: the intro is over
    const watchLanding = (): void => {
      if (useMagic.getState().phase !== 'summoning') return
      if (this.flown && director.current === 'home' && !director.moving && dragon.machine.current?.name !== 'travel') this.endIntro()
      else this.later(watchLanding, 100)
    }
    this.later(watchLanding, 2000)
  }

  /** Normal end of the summoning: the overlay is gone, both characters are in the hero, the page is live. */
  private endIntro(): void {
    this.closeOverlay()
    if (this.wizard) this.wizard.quick = true
    if (this.director) this.director.enabled = true
    this.director?.sync()
    useMagic.getState().setPhase('live')
    useUi.getState().setMagicReady(true)
    // long enough for Frosty to sit down, then the hero is a still
    this.stirUntil = performance.now() + 2200
  }

  private closeOverlay(): void {
    useMagic.getState().setIntro(false)
  }

  /** Skip (button, Escape, a click during the summoning, scrolling): straight to the end state. */
  skip(): void {
    const phase = useMagic.getState().phase
    if (phase !== 'intro' && phase !== 'summoning' && phase !== 'loading') {
      if (useMagic.getState().introOpen) this.closeOverlay()
      return
    }
    // the landing watch and the rise end here too
    this.clearTimers()
    this.charging = false
    this.effects.hideOrb()
    const w = this.wizard
    if (w) {
      gsap.killTweensOf(w)
      w.glow = 0
      w.rest()
    }
    this.closeOverlay()
    if (this.dragon && this.director) {
      this.dragon.machine.clear()
      this.goLive(false)
    }
  }

  /** "Replay the magic": the white layer and the waiting wizard again, then the summoning on click. */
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
      if (this.dragon?.react('pet')) this.petted()
      else this.stir()
    })
    bus('replay', () => {
      void this.replay().then(() => this.wake())
      this.wake()
    })

    // clicking the dragon: head, nose (sometimes a sneeze), body. Raycast on the dragon only; page clicks are
    // never prevented (the dragon stands in empty, aria-hidden stage boxes)
    on(window, 'pointerdown', (e) => {
      if (this.near(e.clientX, e.clientY)) this.stir()
      const dragon = this.dragon
      if (!dragon || useMagic.getState().phase !== 'live' || !live.dragon.visible) return
      if ((e.target as Element | null)?.closest('a, button, input, textarea, select, summary, [data-graph-shell]')) return
      if (!this.inBox(e.clientX, e.clientY)) return
      const zone = dragon.pick((e.clientX / this.cam.width) * 2 - 1, -(e.clientY / this.cam.height) * 2 + 1, this.cam.camera)
      if (!zone) return
      if (!dragon.react(zone)) return
      this.petted()
    }, { passive: true })
    on(window, 'pointermove', (e) => {
      if (e.pointerType !== 'mouse') return
      const now = performance.now()
      if (now - this.hoverCheckAt < 90) return
      this.hoverCheckAt = now
      // the pointer near a character (anywhere, while the wizard waits in the intro) stirs it for a moment
      if (useMagic.getState().phase === 'intro' || this.near(e.clientX, e.clientY)) this.stir()
      const over = useMagic.getState().phase === 'live' && live.dragon.visible && this.inBox(e.clientX, e.clientY) && !(e.target as Element | null)?.closest('a, button, [data-graph-shell]')
      const hit = over && this.dragon ? this.dragon.pick((e.clientX / this.cam.width) * 2 - 1, -(e.clientY / this.cam.height) * 2 + 1, this.cam.camera) !== null : false
      if (hit !== this.pointerOver) {
        this.pointerOver = hit
        document.body.toggleAttribute('data-hot', hit)
      }
    }, { passive: true })
    // (each also asks for a frame: on a calm page nothing else would look at where he sits now)
    on(window, 'resize', () => {
      this.director?.sync()
      this.wake()
    }, { passive: true })
    on(window, 'orientationchange', () => {
      this.director?.sync()
      this.wake()
    })
    // nav jumps: Lenis or the browser lands far away; the active section is re-read when it settles
    on(window, 'hashchange', () => {
      this.director?.sync()
      this.wake()
    })

    // contact: hovering or focusing a link wakes the sleeping dragon for a happy moment (the link acts at once)
    const contact = document.getElementById('contact')
    if (contact) {
      const wake = (e: Event): void => {
        if (!(e.target as Element | null)?.closest('a, button')) return
        if (this.director?.current !== 'contact' || this.director.moving) return
        // (his answer runs on the wall clock with the deadline of a tap: awake and asleep again inside 5 s)
        if (this.dragon?.react('wake')) this.petted()
        else this.stir()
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
            this.stir(2600)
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
        this.stir(4000)
        if (this.director.current === 'projects' && !this.director.moving && Math.random() < 0.25) this.dragon?.run({ name: 'section:peek', priority: Priority.Section }, [...(this.dragon.toStand()), { clip: 'Peek', opts: { fade: 0.3 } }])
      }
      on(projects, 'pointerover', look)
      on(projects, 'focusin', look)
    }

    // the graph: never cover its controls or panel. Explore, fullscreen and the phone sheet hide the dragon;
    // the desktop panel shrinks it a little and it looks toward the graph: one look when a topic opens (or he
    // arrives while one is open), never again while it stays open, so the canvas goes calm under an open panel
    let looked: string | null = null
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
      const open = shrink ? s.selectedId : null
      if (open !== looked) {
        looked = open
        const stage = open && this.director ? document.querySelector('[data-graph-stage]')?.getBoundingClientRect() : null
        if (stage && this.director) {
          this.director.focus = { x: stage.left + stage.width * 0.45, y: stage.top + stage.height * 0.5, until: performance.now() + 3000 }
          this.stir(3000)
        }
      }
    }
    this.cleanups.push(useGraph.subscribe(graphState))
    // (which stage he is at is not in the store: the poll sees him arrive at or leave the graph. It asks for no frame.)
    const graphInterval = setInterval(graphState, 600)
    this.cleanups.push(() => {
      clearInterval(graphInterval)
    })
  }

  /**
   * He answers a tap or the Pet button (DragonCharacter.react). The burst this opens is shorter than the others,
   * so with his answer in it the page is still again well inside 5 s.
   */
  private petted(): void {
    const now = performance.now()
    // his answer runs on the wall clock from this moment, and has a deadline on it (round 6, A4): however slow
    // the frames come, the breath takes its own time and the canvas is calm again when the burst ends
    const length = Math.min(ANSWER_MAX_MS, Math.max(PET_BURST_MS, (this.dragon?.answerSeconds ?? 0) * 1000 + ANSWER_SLACK_MS))
    this.stirUntil = now + PET_BURST_MS
    this.clockAt = now
    this.answerUntil = now + length
    if (this.answerTimer !== null) {
      clearTimeout(this.answerTimer)
      this.timers.delete(this.answerTimer)
    }
    this.answerTimer = this.later(() => {
      this.answerTimer = null
      this.endAnswer()
    }, length)
    this.wake()
  }

  /** The deadline of a tap's answer: if he is still at it, he rests at once and its particles are gone. One last frame shows it. */
  private endAnswer(): void {
    this.answerUntil = 0
    if (this.dragon?.endAnswer()) this.effects.clear()
    this.wake()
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

  /** The point is on or near a character that is on screen. */
  private near(x: number, y: number): boolean {
    for (const c of [live.dragon, live.wizard]) {
      const b = c.box
      if (c.visible && b.w > 0 && x >= b.x - NEAR_PX && x <= b.x + b.w + NEAR_PX && y >= b.y - NEAR_PX && y <= b.y + b.h + NEAR_PX) return true
    }
    return false
  }

  /** The box the wizard stands in: his button on the intro layer while it is open, else his place in the hero. */
  private wizardRect(): DOMRect | null {
    const el = useMagic.getState().introOpen ? document.querySelector<HTMLElement>('[data-magic-wizard]') : null
    if (el) return el.getBoundingClientRect()
    if (!this.wizardSlot?.isConnected) this.wizardSlot = document.querySelector<HTMLElement>('[data-wizard-slot]')
    return this.wizardSlot?.getBoundingClientRect() ?? null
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
    // a tap's answer is stepped by the time that really passed since the last frame (the first one: since the tap)
    const wall = Math.min(ANSWER_STEP_MAX, Math.max(0, (now - this.clockAt) / 1000))
    this.clockAt = now
    const tick = now < this.answerUntil ? wall : dt
    const dragon = this.dragon
    const director = this.director
    const w = this.wizard
    // the wizard stands in his box: the intro's button, then his place in the hero
    const r = w?.group.visible ? this.wizardRect() : null
    const seen = r !== null && r.width > 0 && r.bottom > 0 && r.top < height
    // the burst is over and no scripted move is running: the characters hold their pose (they still follow the
    // page), and no further frame is asked for. A wizard who is out of view is not updated, so a beat he was in
    // the middle of waits for him there: it counts only while he is seen
    // (the dragon lying down or sitting down after a move is part of the move: it is never frozen half way)
    const scripted = (dragon?.machine.current ?? null) !== null || (dragon?.settling ?? false) || (director?.moving ?? false) || (seen && (w?.busy ?? false)) || this.effects.busy || this.charging
    // (the intro waits for a click as a still too: its bursts are the wizard's arrival and the pointer moving)
    const calm = (phase === 'live' || phase === 'intro') && !this.awake && now > this.stirUntil && !scripted
    const step = calm ? 0 : tick
    let busy = false

    if (w) w.pivot.visible = seen
    if (w && r && seen) {
      const size = r.height * WIZARD_FIT.size
      this.cam.toWorld(r.left + r.width * WIZARD_FIT.x, r.bottom - r.height * WIZARD_FIT.foot, w.group.position, -100)
      w.group.scale.setScalar(size / WIZARD_HEIGHT)
      // a squashed or stretched box (the phone intro's jump) squashes or stretches him with it
      const squash = Math.min(1.4, Math.max(0.7, r.width / r.height / WIZARD_ASPECT))
      if (Math.abs(squash - 1) > 0.01) {
        w.group.scale.x *= squash
        w.group.scale.z *= squash
      }
      live.wizard.box = { x: r.left, y: r.top, w: r.width, h: r.height }
      // idle beats start early in a burst only, so the burst can end on time; on the intro layer he may read
      // his book, a longer beat, while there is time left for it
      if (phase !== 'summoning') w.idling = this.awake || now < this.stirUntil - BEAT_FITS_MS
      if (phase === 'intro') w.quick = !this.awake && now > this.stirUntil - READ_FITS_MS
      this.aim(w.look.target, w.group.position, w.group.scale.x, 0.85)
      w.update(step)
      if (this.charging || w.glow > 0.01 || (phase === 'intro' && !this.opts.reduced && !calm)) {
        w.orbPosition(tmp)
        this.effects.setOrb(tmp, 26 + w.group.scale.x * 0.08, w.glow)
        if (this.charging) this.effects.orbit(tmp, 18 + w.group.scale.x * 0.05, dt, 28, 12)
      } else this.effects.hideOrb()
      live.wizard.visible = true
      busy ||= !calm
    } else {
      live.wizard.visible = false
      live.wizard.box = NO_BOX
      this.effects.hideOrb()
    }

    if (dragon && director && dragon.group.visible) {
      let a = director.frame()
      const top = this.headerBottom()
      // in a flight between two boxes (and at a perch it cannot leave: reduced motion) it shrinks away as it nears
      // the header or the bottom edge, instead of vanishing at once when the edge would cut it. The zone under the header is half its own height at most, so a small
      // Frosty on a perch close under the header (About's chapter label on a phone) still stands full size
      let soft = 1
      if (director.softEdges) {
        const k = Math.max(0, Math.min(1, (a.y - a.size - top) / Math.min(60, a.size * 0.5), (height - a.y) / 40))
        soft = k * k * (3 - 2 * k)
      }
      let shown = director.pose.presence * this.graphHide.v * soft
      this.cam.toWorld(a.x, a.y, dragon.group.position, 0)
      let scale = (a.size / MODEL_HEIGHT) * Math.max(0.0001, shown)
      dragon.group.scale.setScalar(scale)
      dragon.pivot.rotation.y = director.pose.yaw
      dragon.tilt.rotation.x = director.pose.pitch
      dragon.tilt.rotation.z = director.pose.bank
      dragon.quiet = !this.awake && now > this.stirUntil - 3000
      // look target: a focus point (milestone, card, graph), else the cursor, else the visitor (straight out)
      const f = director.focus && director.focus.until > now ? director.focus : null
      if (f) this.cam.toWorld(f.x, f.y, dragon.look.target, a.size * 0.6)
      else if (this.pointer.known && this.pointer.idleFor(now) < 8) this.aim(dragon.look.target, dragon.group.position, scale, 1.25)
      else this.cam.toWorld(a.x, a.y - a.size * 0.75, dragon.look.target, a.size * 3)
      dragon.update(step)
      // Never cut by the screen edge, drawn under the header or over the chat widget: the drawn box (this frame's
      // pose, DragonCharacter.bounds) must fit inside the visible area, or the dragon is not drawn at all; it fades
      // back in once it fits again.
      const close = (): boolean => a.x > -a.size && a.x < width + a.size && a.y > -a.size * 0.2 && a.y - a.size < height && shown > 0.02
      let near = close()
      let full = near ? dragon.bounds(this.cam.camera, width, height) : NO_BOX
      const hits = (b: { x: number; y: number; w: number; h: number }): boolean =>
        this.avoidBoxes().some((o) => b.x < o.right && b.x + b.w > o.left && b.y < o.bottom && b.y + b.h > o.top)
      const cut = soft < 1 || full.w <= 0 || full.x < 0 || full.x + full.w > width || full.y < top || full.y + full.h > height || hits(full)
      // The page scrolls and an edge is about to cut it (or shrink it away): it takes off and flies along instead
      // (ScrollDirector cruise), from this very frame.
      const off = cut && this.graphHide.v > 0.99 ? director.rescue() : null
      if (off) {
        a = off
        shown = director.pose.presence * this.graphHide.v
        scale = (a.size / MODEL_HEIGHT) * Math.max(0.0001, shown)
        this.cam.toWorld(a.x, a.y, dragon.group.position, 0)
        dragon.group.scale.setScalar(scale)
        near = close()
        full = near ? dragon.bounds(this.cam.camera, width, height) : NO_BOX
      }
      const avoid = near ? this.avoidBoxes() : []
      if (director.cruising && full.w > 0) {
        // flying along with the scroll it stays whole inside the visible area: moved by exactly what its drawn
        // box (wings and all) sticks out, and to the left of the chat widget
        let dx = full.x < EDGE ? EDGE - full.x : full.x + full.w > width - EDGE ? width - EDGE - full.x - full.w : 0
        const dy = full.y < top + EDGE ? top + EDGE - full.y : full.y + full.h > height - EDGE ? height - EDGE - full.y - full.h : 0
        for (const o of avoid) {
          const hit = full.x + dx < o.right && full.x + dx + full.w > o.left && full.y + dy < o.bottom && full.y + dy + full.h > o.top
          if (hit && o.left - EDGE - full.w >= EDGE) dx = o.left - EDGE - full.x - full.w
        }
        if (dx !== 0 || dy !== 0) {
          director.nudge(dx, dy)
          a.x += dx
          a.y += dy
          this.cam.toWorld(a.x, a.y, dragon.group.position, 0)
          full = { x: full.x + dx, y: full.y + dy, w: full.w, h: full.h }
        }
      }
      const inside = (b: { x: number; y: number; w: number; h: number }): boolean =>
        b.w > 0 &&
        b.x >= 0 &&
        b.x + b.w <= width &&
        b.y >= top &&
        b.y + b.h <= height &&
        !avoid.some((o) => b.x < o.right && b.x + b.w > o.left && b.y < o.bottom && b.y + b.h > o.top)
      const fits = near && inside(full)
      // sitting still where his drawn body does not fit (under the chat widget, cut by an edge): the director
      // refuses that box and brings him to another one or a new rest (once: ScrollDirector.misfit)
      if (near && full.w > 0 && !fits && this.graphHide.v > 0.99 && !director.moving && dragon.machine.current === null && !dragon.settling) director.misfit()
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
      live.dragon.box = onScreen ? drawnBox : NO_BOX
      live.dragon.meshBox = onScreen && this.debug ? dragon.meshBounds(this.cam.camera, width, height) : NO_BOX
      if (this.debug) live.dragon.nose = dragon.nosePoint(this.cam.camera, width, height)
      live.dragon.visible = onScreen
      live.dragon.x = a.x
      live.dragon.y = a.y
      live.dragon.size = a.size * presence
      live.dragon.state = dragon.activity
      live.dragon.clip = dragon.clip
      // the icy breath (a tap on him, the Pet button): while the IceBreath clip of that answer blows, a frost flame
      // leaves his mouth the way he faces, and its sound starts as the mouth opens
      if (dragon.machine.current?.name === 'breath' && dragon.clip === 'IceBreath') {
        const t = dragon.clipTime
        if (t < this.breathAt) this.breathHeard = false
        this.breathAt = t
        if (t >= BREATH.sound && !this.breathHeard) {
          this.breathHeard = true
          play('breath')
        }
        const jaw = dragon.model.getObjectByName('jaw') ?? dragon.model.getObjectByName('head')
        if (jaw && onScreen && t >= BREATH.from && t <= BREATH.to) {
          // (the jaw bone is its hinge, inside the head: the flame starts in front of the muzzle, a little lower)
          const dir = tmp2.set(dragon.pivot.rotation.y > 0 ? 1 : -1, -0.12, 0.2).normalize()
          jaw.getWorldPosition(tmp).addScaledVector(dir, a.size * 0.13)
          tmp.y -= a.size * 0.05
          tmp.z += 60
          // (owner, 2026-12-07: about twice as long as the first breath, which carried 1.1 times his height)
          this.effects.flame(tmp, dir, tick, a.size * 2.2)
        }
      } else {
        this.breathHeard = false
        this.breathAt = 0
      }
      // the sneeze (a tap on his nose, sometimes): its "achoo", and the snow puff from his nose on the sneeze itself
      if (dragon.machine.current?.name === 'sneeze' && dragon.clip === 'Sneeze') {
        const t = dragon.clipTime
        if (t >= SNEEZE.sound && !this.sneezeHeard) {
          this.sneezeHeard = true
          play('sneeze')
        }
        if (t >= SNEEZE.puff && !this.sneezePuffed) {
          this.sneezePuffed = true
          if (onScreen) this.breath()
        }
      } else {
        this.sneezeHeard = false
        this.sneezePuffed = false
      }
      // a few ice motes for a moment after it lands in the hero (a burst, not a loop)
      if (onScreen && director.current === 'home' && !director.moving && !this.opts.compact && now < this.moteUntil) {
        this.effects.drift(this.cam.toWorld(a.x, a.y - a.size * 0.2, tmp, -50), a.size * 1.4, dt, 5, 12)
      }
      // an activity in progress (a landing, a reaction) keeps ticking while the dragon is not drawn, so it finishes
      // (the summoning ends on the hero landing, which may be below the fold on a phone); the fade back in too
      // (out of sight on a still page: the frames keep coming until the director has brought it back in)
      // (sitting down after a landing is finished out of sight too: only then is where he sits measured, misfit above)
      busy ||= director.moving || dragon.machine.current !== null || dragon.settling || (!calm && onScreen) || (fits && this.edgeVis < 1) || director.astray
    } else {
      live.dragon.visible = false
      live.dragon.box = NO_BOX
    }

    this.effects.update(tick)
    live.particles = this.effects.spawned
    live.alive = this.effects.alive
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

  /**
   * One frame: the characters as die-cut stickers (their own offscreen pass and one quad, see DieCut.ts), or on
   * phones and the low tier straight to the canvas, then the effects over them. With no character on screen and
   * no effect alive nothing is drawn.
   */
  render(): void {
    const gl = this.renderer
    const camera = this.cam.camera
    const auto = gl.autoClear
    gl.autoClear = false
    gl.setScissorTest(false)
    gl.setViewport(0, 0, this.cam.width, this.cam.height)
    const boxes = [live.wizard.visible ? live.wizard.box : NO_BOX, live.dragon.visible ? live.dragon.box : NO_BOX]
    let calls = 0
    // beyond the characters' own meshes: the die-cut quad, and one call per effect that is drawn
    let extra = 0
    if (this.dieCut) {
      calls = this.dieCut.render(gl, this.scene, camera, boxes, this.cam.width, this.cam.height)
      extra = calls > 0 ? 1 : 0
    } else if (boxes.some((b) => b.w > 0)) {
      camera.layers.set(0)
      gl.clearDepth()
      gl.render(this.scene, camera)
      calls = gl.info.render.calls
    }
    if (this.effects.drawn) {
      camera.layers.set(FX_LAYER)
      gl.clearDepth()
      gl.render(this.scene, camera)
      calls += gl.info.render.calls
      extra += gl.info.render.calls
      camera.layers.set(0)
    }
    gl.autoClear = auto
    live.calls = calls
    live.extra = extra
  }

  dispose(): void {
    this.disposed = true
    this.clearTimers()
    gsap.killTweensOf(this.graphHide)
    for (const undo of this.cleanups) undo()
    this.cleanups = []
    document.body.removeAttribute('data-hot')
    this.director?.dispose()
    this.director = null
    // the wizard first: its spellbook clone shares the dragon's book resources, freed with the last claim just below
    this.releaseWizard()
    this.dragon?.dispose()
    this.dragon = null
    for (const { url, model } of this.dragonModels) release(url, model)
    this.dragonModels = []
    this.offTheme()
    this.effects.dispose()
    this.dieCut?.dispose()
    this.lights.dispose(this.scene)
    this.pointer.dispose()
    live.dragon.visible = false
    live.dragon.box = NO_BOX
    // no layer, no Replay (it would do nothing)
    useUi.getState().setMagicReady(false)
  }
}
