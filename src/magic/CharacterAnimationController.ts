/**
 * CharacterAnimationController: one AnimationMixer per character. It owns the bones and the clip-driven morphs.
 * - `play()` crossfades the base layer to a clip (crossFadeTo semantics: the old action fades out while the
 *   new one fades in) and returns its duration.
 * - The Blink clip is morph-only, so it plays as an extra layer on top of whatever the base layer does.
 * - Expressions (smile, squint, cheek_puff...) are morph weights eased toward a target after the mixer, so a
 *   happy reaction works over any clip; a clip that animates the same morph wins when its value is larger.
 * Run order per frame: restore() -> mixer.update() -> expressions -> LookAt (src/magic/LookAt.ts).
 */
import { AnimationMixer, LoopOnce, LoopRepeat, type AnimationAction, type AnimationClip, type Mesh, type Object3D } from 'three'

export interface PlayOptions {
  loop?: boolean
  fade?: number
  timeScale?: number
  /** start offset in seconds */
  from?: number
}

export class CharacterAnimationController {
  readonly mixer: AnimationMixer
  private readonly clips = new Map<string, AnimationClip>()
  private readonly actions = new Map<string, AnimationAction>()
  private base: AnimationAction | null = null
  private baseName = ''
  private readonly faces: Mesh[] = []
  private readonly expressionTarget = new Map<string, number>()
  private readonly expressionValue = new Map<string, number>()
  /** morph values as the mixer left them, restored before the next mixer update (morphs without a track) */
  private readonly morphBase = new Map<Mesh, number[]>()

  constructor(root: Object3D, clips: AnimationClip[]) {
    this.mixer = new AnimationMixer(root)
    for (const c of clips) this.clips.set(c.name, c)
    root.traverse((o) => {
      const mesh = o as Mesh
      if (mesh.isMesh && mesh.morphTargetDictionary && mesh.morphTargetInfluences) this.faces.push(mesh)
    })
  }

  has(name: string): boolean {
    return this.clips.has(name)
  }

  duration(name: string): number {
    return this.clips.get(name)?.duration ?? 0
  }

  get current(): string {
    return this.baseName
  }

  /** Seconds into the base clip (scaled by its timeScale it is the clip's own time). */
  get time(): number {
    return this.base?.time ?? 0
  }

  private action(name: string): AnimationAction | null {
    let a = this.actions.get(name)
    if (!a) {
      const clip = this.clips.get(name)
      if (!clip) return null
      a = this.mixer.clipAction(clip)
      this.actions.set(name, a)
    }
    return a
  }

  /** Crossfades the base layer to `name`. Returns the clip's playing time in seconds (0 when missing). */
  play(name: string, opts: PlayOptions = {}): number {
    const next = this.action(name)
    if (!next) return 0
    const fade = opts.fade ?? 0.3
    const loop = opts.loop ?? false
    const prev = this.base
    next.reset()
    next.setLoop(loop ? LoopRepeat : LoopOnce, loop ? Infinity : 1)
    next.clampWhenFinished = !loop
    next.timeScale = opts.timeScale ?? 1
    next.time = opts.from ?? 0
    next.setEffectiveWeight(1)
    next.play()
    if (prev && prev !== next && fade > 0) prev.crossFadeTo(next, fade, false)
    else if (prev && prev !== next) prev.stop()
    this.base = next
    this.baseName = name
    return next.getClip().duration / Math.max(0.01, Math.abs(next.timeScale))
  }

  /** Changes the base clip's playback rate (gait speed matching). */
  setTimeScale(scale: number): void {
    if (this.base) this.base.timeScale = scale
  }

  /** True once a non-looping base clip reached `lead` seconds before its end. */
  nearEnd(lead = 0): boolean {
    const a = this.base
    if (!a || a.loop === LoopRepeat) return false
    return a.time >= a.getClip().duration - lead * Math.abs(a.timeScale) - 1e-3
  }

  /** Plays a morph-only clip (Blink) on top of the base layer. */
  layer(name: string, timeScale = 1): void {
    const a = this.action(name)
    if (!a) return
    a.reset()
    a.setLoop(LoopOnce, 1)
    a.clampWhenFinished = false
    a.timeScale = timeScale
    a.setEffectiveWeight(1)
    a.play()
  }

  /** Eases a morph toward `value` (0..1). */
  express(morph: string, value: number): void {
    this.expressionTarget.set(morph, value)
  }

  /** Puts back the morph values the mixer produced last frame, before it runs again. */
  restore(): void {
    for (const [mesh, values] of this.morphBase) {
      const inf = mesh.morphTargetInfluences
      if (inf) for (let i = 0; i < values.length; i++) inf[i] = values[i] ?? 0
    }
  }

  update(dt: number): void {
    this.mixer.update(dt)
    // remember the mixer's own result, then layer the expressions on top
    for (const mesh of this.faces) {
      const inf = mesh.morphTargetInfluences
      if (inf) this.morphBase.set(mesh, inf.slice())
    }
    const k = 1 - Math.exp(-dt * 7)
    for (const [morph, target] of this.expressionTarget) {
      const v = (this.expressionValue.get(morph) ?? 0) + (target - (this.expressionValue.get(morph) ?? 0)) * k
      this.expressionValue.set(morph, v)
      if (v < 1e-3 && target === 0) {
        this.expressionValue.delete(morph)
        this.expressionTarget.delete(morph)
        continue
      }
      for (const mesh of this.faces) {
        const i = mesh.morphTargetDictionary?.[morph]
        const inf = mesh.morphTargetInfluences
        if (i !== undefined && inf) inf[i] = Math.max(inf[i] ?? 0, v)
      }
    }
  }

  dispose(root: Object3D): void {
    this.mixer.stopAllAction()
    for (const clip of this.clips.values()) this.mixer.uncacheClip(clip)
    this.mixer.uncacheRoot(root)
    this.actions.clear()
    this.base = null
  }
}
