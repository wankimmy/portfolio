/**
 * DragonCharacter: Frosty, the one persistent dragon instance (MASTER_BRIEF sections 7, 11, 12).
 *
 * Ownership, one controller per property:
 * - `group` position, scale and `pivot` yaw belong to the ScrollDirector (GSAP tweens them);
 * - the bones and clip morphs belong to the mixer (CharacterAnimationController);
 * - LookAt and the small procedural secondary motions (wing flick, tail swish, head cock: things no clip
 *   covers) are added after the mixer every frame and restored before the next update;
 * - which activity runs is decided by the CharacterStateMachine (priority order from brief section 12).
 *
 * Clip postures (art/renders/strips): SitIdle and ReadBook sit, SleepIdle is curled up, TakeOff/Fly/Glide are
 * airborne, everything else starts and ends on the standing Idle pose. Steps that change posture are inserted
 * automatically (SitToStand before a standing reaction, StandToSit before sitting, WakeUp after sleep).
 */
import {
  Group,
  Quaternion,
  Raycaster,
  Vector3,
  type Camera,
  type Mesh,
  type Object3D,
  type SkinnedMesh,
} from 'three'
import { live } from '../store/magic.ts'
import type { LoadedModel } from '../three/AssetLoader.ts'
import { CharacterAnimationController } from './CharacterAnimationController.ts'
import { createContactShadow, disposeContactShadow } from './contactShadow.ts'
import { behaviourFor, MODEL_HEIGHT, type Rest } from './choreography.ts'
import { DRAGON_IDLES, IdleBehaviourScheduler } from './IdleBehaviourScheduler.ts'
import { LookAt } from './LookAt.ts'
import { Prop } from './Prop.ts'
import { debugIdle } from './prefs.ts'
import { Sequencer, type Step } from './Sequencer.ts'
import { CharacterStateMachine, Priority, type Activity } from './StateMachine.ts'

export type Posture = 'stand' | 'sit' | 'sleep' | 'air'

const POSTURE_AFTER: Record<string, Posture> = {
  SitIdle: 'sit',
  ReadBook: 'sit',
  StandToSit: 'sit',
  SleepEnter: 'sleep',
  SleepIdle: 'sleep',
  TakeOff: 'air',
  Fly: 'air',
  Glide: 'air',
}

/** How much the head may follow the cursor during each clip (0: scripted, the clip owns the head). */
const LOOK_WEIGHT: Record<string, number> = {
  Idle: 1,
  SitIdle: 1,
  LookAtTarget: 1,
  HeadTilt: 0.45,
  Wave: 0.6,
  Peek: 0.5,
  Celebrate: 0.3,
  ReadBook: 0.2,
  Walk: 0.35,
}

export type HitZone = 'head' | 'nose' | 'body'

const tmpV = new Vector3()
/** the 26 directions of a cube's faces, edges and corners: a vertex region's extremes along them approximate its hull */
const HULL_DIRS: Vector3[] = []
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) HULL_DIRS.push(new Vector3(x, y, z).normalize())

/**
 * The vertices that can be the outermost of a mesh in any pose: for each bone region (vertices by their main bone)
 * the extreme vertex along each HULL_DIRS direction. A region moves almost rigidly under skinning, so its on-screen
 * extremes stay among these. A plain mesh is one region.
 */
function hullIndices(mesh: Mesh): number[] {
  const position = mesh.geometry.getAttribute('position')
  const skinIndex = (mesh as SkinnedMesh).isSkinnedMesh ? mesh.geometry.getAttribute('skinIndex') : undefined
  const skinWeight = skinIndex ? mesh.geometry.getAttribute('skinWeight') : undefined
  const best = new Map<number, { d: number; i: number }>()
  const v = new Vector3()
  for (let i = 0; i < position.count; i++) {
    let bone = 0
    if (skinIndex && skinWeight) {
      let top = -1
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k)
        if (w > top) {
          top = w
          bone = skinIndex.getComponent(i, k)
        }
      }
    }
    v.fromBufferAttribute(position, i)
    for (let k = 0; k < HULL_DIRS.length; k++) {
      const d = v.dot(HULL_DIRS[k] as Vector3)
      const key = bone * HULL_DIRS.length + k
      const was = best.get(key)
      if (!was || d > was.d) best.set(key, { d, i })
    }
  }
  return [...new Set([...best.values()].map((b) => b.i))]
}
const tmpQ = new Quaternion()
const AXIS_X = new Vector3(1, 0, 0)
const AXIS_Y = new Vector3(0, 1, 0)
const AXIS_Z = new Vector3(0, 0, 1)

interface Secondary {
  kind: 'wingFlick' | 'tailSwish' | 'headCock'
  t: number
  duration: number
}

export class DragonCharacter {
  /** world transform (ScrollDirector / GSAP): position in CSS px, uniform scale px per model metre */
  readonly group = new Group()
  /** yaw (ScrollDirector / GSAP) and a constant forward tilt so we look slightly down on it */
  readonly pivot = new Group()
  readonly model: Object3D
  readonly anim: CharacterAnimationController
  readonly look: LookAt
  readonly machine = new CharacterStateMachine()
  readonly idles: IdleBehaviourScheduler
  private readonly seq: Sequencer
  private readonly book: Prop | null
  private readonly shadow = createContactShadow(0.7, 0.17)
  private bookClosing = 0
  private time = 0
  private nextBlink = 2
  private secondary: Secondary[] = []
  private readonly savedBones = new Map<Object3D, Quaternion>()
  private readonly bones: Record<string, Object3D | undefined> = {}
  private readonly raycaster = new Raycaster()
  /** posture the current clip ends in (planning input for the next steps) */
  posture: Posture = 'stand'
  /** rest pose for the stage it is at */
  rest: Rest = 'sit'
  stage = 'home'
  /** reduced motion: no fidgets beyond blinking, small look-at */
  reduced = false
  /** the reduced-motion reaction's smile reset (cleared on dispose) */
  private smileTimer: ReturnType<typeof setTimeout> | null = null
  /** 0..1 extra shadow fade (airborne arcs) */
  altitude = 0
  /** ?debug=magic&idle=<name>: the test knob (prefs.debugIdle) */
  private readonly forcedIdle: string | null
  /** the visitor just interacted (expressions, look-at attention) */
  private attentionUntil = 0
  /** per mesh (the book included), the vertices that can be outermost in any pose (hullIndices) */
  private readonly hull: { mesh: Mesh; index: number[] }[] = []

  constructor(model: LoadedModel, spellbook: LoadedModel | null) {
    this.model = model.scene
    this.pivot.rotation.x = 0.16
    this.pivot.add(this.model)
    this.group.add(this.pivot)
    this.group.name = 'Frosty'
    this.anim = new CharacterAnimationController(this.model, model.animations)
    this.look = new LookAt(this.model)
    this.seq = new Sequencer(this.anim)
    this.forcedIdle = debugIdle()
    this.idles = new IdleBehaviourScheduler(DRAGON_IDLES, { gap: this.forcedIdle ? [1, 1.5] : [7, 14], start: 0 })
    for (const name of ['head', 'wing_L_01', 'wing_R_01', 'wing_L_02', 'wing_R_02', 'tail_02', 'tail_03', 'tail_04', 'tail_05', 'tail_06', 'foot_L', 'foot_R', 'hand_L', 'hand_R', 'wing_L_05', 'wing_R_05', 'hips', 'jaw'])
      this.bones[name] = this.model.getObjectByName(name)

    this.book = spellbook ? new Prop(spellbook) : null
    if (this.book && this.book.attach(this.model, 'book_socket')) this.book.visible = false
    this.model.traverse((o) => {
      const mesh = o as Mesh
      if (mesh.isMesh) this.hull.push({ mesh, index: hullIndices(mesh) })
    })

    this.group.add(this.shadow)
  }

  /** Counts clip starts the tests read (Yawn, SleepIdle, WakeUp, Sneeze...). */
  private count(name: string): void {
    live.dragon.counts[name] = (live.dragon.counts[name] ?? 0) + 1
  }

  /** Records the posture a clip ends in and counts it. */
  private noteClip(name: string): void {
    this.posture = POSTURE_AFTER[name] ?? 'stand'
    this.count(name)
  }

  /** Wraps steps so every clip start updates the posture and the counters. */
  private tracked(steps: Step[]): Step[] {
    const out: Step[] = []
    for (const s of steps) {
      if ('clip' in s) {
        const clip = s.clip
        out.push({ call: () => this.noteClip(clip) })
      }
      out.push(s)
    }
    return out
  }

  /** Steps that bring it onto its feet from the posture it will be in. */
  toStand(from: Posture = this.posture): Step[] {
    if (from === 'sit') return [{ clip: 'SitToStand', opts: { fade: 0.25, timeScale: 1.5 } }]
    if (from === 'sleep') return [{ clip: 'WakeUp', opts: { fade: 0.3, timeScale: 1.25 } }]
    if (from === 'air') return [{ clip: 'Land', opts: { fade: 0.25, timeScale: 1.2 } }]
    return []
  }

  /** Steps into a rest pose, from the posture it will be in. The last step loops forever. */
  restSteps(rest: Rest, from: Posture = this.posture): Step[] {
    if (rest === 'stand') return [...this.toStand(from), { clip: 'Idle', opts: { loop: true, fade: 0.4 } }]
    if (rest === 'sleep') {
      if (from === 'sleep') return [{ clip: 'SleepIdle', opts: { loop: true, fade: 0.5 } }]
      return [...this.toStand(from), { clip: 'SleepEnter', opts: { fade: 0.4 } }, { clip: 'SleepIdle', opts: { loop: true, fade: 0.4 } }]
    }
    const sit: Step[] = from === 'sit' ? [] : [...this.toStand(from), { clip: 'StandToSit', opts: { fade: 0.3 } }]
    if (rest === 'read') {
      return [
        ...sit,
        {
          call: () => {
            this.showBook()
          },
        },
        { clip: 'ReadBook', opts: { loop: true, fade: 0.45 } },
      ]
    }
    return [...sit, { clip: 'SitIdle', opts: { loop: true, fade: 0.45 } }]
  }

  private showBook(): void {
    if (!this.book) return
    this.book.visible = true
    this.book.play('Open', 0.15)
    this.bookClosing = 0
  }

  /**
   * Runs an activity if the state machine allows it. `steps` play in order; when they finish the dragon
   * settles into its rest pose. Returns false when a more important activity is running.
   */
  run(activity: Activity, steps: Step[], onDone?: () => void): boolean {
    if (!this.machine.request(activity)) return false
    this.seq.run(this.tracked(steps), () => {
      onDone?.()
      this.machine.finish(activity.name)
      this.settle()
    })
    return true
  }

  /** Drops the running activity and goes straight to the rest pose (skip, teleport to an end state). */
  settle(immediate = false): void {
    if (this.machine.current) return
    const steps = this.restSteps(this.rest)
    if (immediate) {
      // only the final loop, so it appears already resting
      const last = steps[steps.length - 1]
      if (this.rest === 'read') this.showBook()
      if (last && 'clip' in last) {
        this.seq.run(this.tracked([{ clip: last.clip, opts: { ...last.opts, fade: 0 } }]))
        return
      }
    }
    this.seq.run(this.tracked(steps))
  }

  /** Puts it into its rest pose now, with no transition (returning visitors, reduced motion, skip). */
  placeAtRest(rest: Rest): void {
    this.machine.clear()
    this.seq.cancel()
    this.rest = rest
    this.posture = rest === 'stand' ? 'stand' : rest === 'sleep' ? 'sleep' : 'sit'
    this.settle(true)
  }

  /** The stage's rest pose changed (it arrived somewhere): settle when nothing else runs. */
  setStage(stage: string): void {
    this.stage = stage
    this.rest = behaviourFor(stage).rest
  }

  get activity(): string {
    return this.machine.current?.name ?? (this.posture === 'sleep' ? 'sleep' : 'rest')
  }

  /** A friendly reaction to the visitor (click, Pet button, a contact link). */
  react(zone: HitZone | 'pet' | 'wake'): boolean {
    const now = this.time
    this.attentionUntil = now + 2.5
    if (zone === 'nose' && (live.dragon.counts.sneezeReady ?? 0) <= now && Math.random() < 0.65) {
      live.dragon.counts.sneezeReady = now + 8
      return this.run({ name: 'sneeze', priority: Priority.Interaction }, [
        ...this.toStand(),
        { call: () => this.anim.express('squint', 1) },
        { clip: 'Sneeze', opts: { fade: 0.25 } },
        { call: () => this.anim.express('squint', 0) },
      ])
    }
    this.anim.express('smile', 1)
    const clip = zone === 'head' || zone === 'wake' ? 'HeadTilt' : zone === 'pet' ? (Math.random() < 0.5 ? 'Wave' : 'Celebrate') : Math.random() < 0.5 ? 'Celebrate' : 'Wave'
    this.count('reaction')
    if (this.reduced) {
      // no fidgets under reduced motion: the smile is the whole reaction
      if (this.smileTimer) clearTimeout(this.smileTimer)
      this.smileTimer = setTimeout(() => {
        this.smileTimer = null
        this.anim.express('smile', 0)
      }, 1400)
      return true
    }
    const steps: Step[] = [...this.toStand(), { clip, opts: { fade: 0.25 } }, { call: () => this.anim.express('smile', 0) }]
    if (this.rest === 'sleep') steps.push({ wait: 1.5 })
    return this.run({ name: 'react', priority: Priority.Interaction }, steps)
  }

  /** Is this the sneeze signal (for the effects) this frame? */
  get clip(): string {
    return this.anim.current
  }

  private startSecondary(kind: Secondary['kind']): void {
    if (this.secondary.some((s) => s.kind === kind)) return
    this.secondary.push({ kind, t: 0, duration: kind === 'headCock' ? 1.6 : 1.1 })
    this.count(kind)
  }

  private applySecondary(dt: number): void {
    for (const [bone, q] of this.savedBones) bone.quaternion.copy(q)
    this.savedBones.clear()
    const save = (b: Object3D | undefined): Object3D | undefined => {
      if (b && !this.savedBones.has(b)) this.savedBones.set(b, b.quaternion.clone())
      return b
    }
    this.secondary = this.secondary.filter((s) => (s.t += dt) < s.duration)
    for (const s of this.secondary) {
      const env = Math.sin((s.t / s.duration) * Math.PI)
      if (s.kind === 'wingFlick') {
        const a = Math.sin(s.t * 18) * 0.12 * env
        save(this.bones.wing_L_01)?.quaternion.multiply(tmpQ.setFromAxisAngle(AXIS_Z, a))
        save(this.bones.wing_R_01)?.quaternion.multiply(tmpQ.setFromAxisAngle(AXIS_Z, -a))
      } else if (s.kind === 'tailSwish') {
        const names = ['tail_03', 'tail_04', 'tail_05', 'tail_06'] as const
        names.forEach((n, i) => {
          save(this.bones[n])?.quaternion.multiply(tmpQ.setFromAxisAngle(AXIS_X, Math.sin(s.t * 7 - i * 0.7) * 0.16 * env))
        })
      } else {
        save(this.bones.head)?.quaternion.multiply(tmpQ.setFromAxisAngle(AXIS_Z, 0.2 * env))
      }
    }
  }

  /** Restore what was added last frame (look-at, secondary, expressions) before the mixer runs again. */
  private restore(): void {
    this.look.restore()
    for (const [bone, q] of this.savedBones) bone.quaternion.copy(q)
    this.savedBones.clear()
    this.anim.restore()
  }

  update(dt: number): void {
    this.time += dt
    this.restore()
    this.seq.update(dt)
    // a running step may have changed the clip; keep the counters and posture honest for idle choices
    this.anim.update(dt)
    this.book?.update(dt)

    // close and hide the book once it stops reading
    if (this.book?.visible && this.anim.current !== 'ReadBook') {
      if (this.bookClosing === 0) this.book.play('Close')
      this.bookClosing += dt
      if (this.bookClosing > 0.45) {
        this.book.visible = false
        this.bookClosing = 0
      }
    }

    // blink layer: natural gaps, sometimes a double blink; not while asleep or mid-sneeze
    if (this.time >= this.nextBlink) {
      const asleep = this.posture === 'sleep' || this.anim.current === 'SleepEnter'
      if (!asleep && this.anim.current !== 'Sneeze' && this.anim.current !== 'Yawn') {
        this.anim.layer('Blink')
        this.count('Blink')
        if (Math.random() < 0.2) this.nextBlink = this.time + 0.32
        else this.nextBlink = this.time + 2.2 + Math.random() * 3.8
      } else this.nextBlink = this.time + 1.5
    }

    // idles: only while nothing else owns it, and not while asleep
    if (!this.machine.current && !this.reduced && (this.anim.current === 'SitIdle' || this.anim.current === 'Idle')) {
      const sitting = this.posture === 'sit'
      const forced = this.forcedIdle
      const boost = forced
        ? Object.fromEntries(DRAGON_IDLES.map((e) => [e.name, e.name === forced ? 1 : 0]))
        : { ...behaviourFor(this.stage).idleBoost, ...(sitting ? { LookAround: 0.25, HeadTilt: 0.35, Wave: 0.3, Yawn: 0.6, Stretch: 0.3, wingFlick: 2, tailSwish: 2 } : {}) }
      const pick = this.idles.next(this.time, boost)
      if (pick === 'wingFlick' || pick === 'tailSwish') this.startSecondary(pick)
      else if (pick === 'HeadTilt' && sitting) this.startSecondary('headCock')
      else if (pick) {
        this.run({ name: `idle:${pick}`, priority: Priority.Idle }, [...this.toStand(), { clip: pick, opts: { fade: 0.3 } }])
      }
    }

    this.applySecondary(dt)

    // look-at weight follows the clip; scripted moments and sleep turn it off
    const base = LOOK_WEIGHT[this.anim.current] ?? 0
    this.look.amount = this.reduced ? 0.35 : 1
    this.look.weightTarget = this.posture === 'air' || this.posture === 'sleep' ? 0 : base
    this.look.apply(dt, this.pivot)

    // the contact shadow fades while it is in the air
    const air = this.posture === 'air' || this.anim.current === 'TakeOff' ? 0.45 : 0
    const target = 1 - Math.max(air, this.altitude)
    this.shadow.material.opacity += (target - this.shadow.material.opacity) * (1 - Math.exp(-dt * 6))
    if (this.attentionUntil < this.time && this.attentionUntil > 0) {
      this.attentionUntil = 0
    }
  }

  /**
   * Screen bounds (CSS px from the top left) of the drawn meshes in this frame's pose: the hull vertices (a few
   * hundred of the model's ~20k) skinned and projected, with a small margin. The contact shadow is not included.
   */
  bounds(camera: Camera, width: number, height: number): { x: number; y: number; w: number; h: number } {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    this.group.updateMatrixWorld(true)
    for (const { mesh, index } of this.hull) {
      if (!this.drawn(mesh)) continue
      for (const i of index) {
        mesh.getVertexPosition(i, tmpV)
        tmpV.applyMatrix4(mesh.matrixWorld).project(camera)
        const x = (tmpV.x * 0.5 + 0.5) * width
        const y = (0.5 - tmpV.y * 0.5) * height
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
    if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 }
    const pad = Math.max(1, (maxY - minY) * 0.02)
    return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 }
  }

  /** The object and every parent up to the dragon's group are visible (a hidden book is not drawn). */
  private drawn(o: Object3D): boolean {
    for (let p: Object3D | null = o; p && p !== this.group; p = p.parent) if (!p.visible) return false
    return true
  }

  /**
   * The exact on-screen box of the drawn meshes this frame (every skinned vertex projected; the contact shadow is
   * not part of it). Costly: the test hook only (?debug=magic), never the per-frame placement.
   */
  meshBounds(camera: Camera, width: number, height: number): { x: number; y: number; w: number; h: number } {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    this.group.updateMatrixWorld(true)
    this.group.traverseVisible((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh || o === this.shadow) return
      const position = mesh.geometry.getAttribute('position')
      for (let i = 0; i < position.count; i++) {
        mesh.getVertexPosition(i, tmpV)
        tmpV.applyMatrix4(mesh.matrixWorld).project(camera)
        const x = (tmpV.x * 0.5 + 0.5) * width
        const y = (0.5 - tmpV.y * 0.5) * height
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    })
    if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
  }

  /** Raycast pick against the skinned meshes; which part was hit. */
  pick(ndcX: number, ndcY: number, camera: Camera): HitZone | null {
    this.raycaster.setFromCamera({ x: ndcX, y: ndcY } as never, camera)
    const hits = this.raycaster.intersectObject(this.model, true)
    const hit = hits[0]
    if (!hit) return null
    const head = this.bones.head
    if (!head) return 'body'
    const s = this.group.scale.x
    const headPos = head.getWorldPosition(new Vector3())
    const fwd = AXIS_Z.clone().applyQuaternion(head.getWorldQuaternion(new Quaternion()))
    const nose = headPos.clone().addScaledVector(fwd, 0.1 * s).addScaledVector(AXIS_Y, 0.02 * s)
    if (hit.point.distanceTo(nose) < 0.055 * s) return 'nose'
    if (hit.point.distanceTo(headPos.clone().addScaledVector(AXIS_Y, 0.04 * s)) < 0.14 * s) return 'head'
    return 'body'
  }

  /** Model metres to the drawn height in px for a scale. */
  static scaleFor(px: number): number {
    return px / MODEL_HEIGHT
  }

  dispose(): void {
    if (this.smileTimer) clearTimeout(this.smileTimer)
    this.smileTimer = null
    this.seq.cancel()
    this.machine.clear()
    this.anim.dispose(this.model)
    this.book?.dispose()
    disposeContactShadow(this.shadow)
    this.group.removeFromParent()
  }
}
