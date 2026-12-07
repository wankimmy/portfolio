/**
 * WizardCharacter: the elderly wizard (MASTER_BRIEF sections 6, 9, 10). He casts the intro and then stays in
 * the hero. Staff on `staff_socket`, spellbook on `book_socket` (its Open/Close/TurnPage clips
 * follow the wizard's ReadBook/TurnPage/CloseBook timings from art/manifest/animations.json).
 *
 * Idle life without playing everything at once: Idle with breathing, a Blink layer at natural gaps, and every
 * few seconds one behaviour from WIZARD_IDLES (reading with a page turn, a head tilt, a look, a smile).
 * Head and eyes follow the cursor through LookAt. The orb pulses softly; ChargeMagic makes it glow.
 */
import { Group, type Mesh, type MeshStandardMaterial, type Object3D, type Vector3 } from 'three'
import { live } from '../store/magic.ts'
import type { LoadedModel } from '../three/AssetLoader.ts'
import { CharacterAnimationController } from './CharacterAnimationController.ts'
import { IdleBehaviourScheduler, WIZARD_IDLES } from './IdleBehaviourScheduler.ts'
import { LookAt } from './LookAt.ts'
import { orbColor } from './palette.ts'
import { Prop } from './Prop.ts'
import { Sequencer, type Step } from './Sequencer.ts'

export class WizardCharacter {
  readonly group = new Group()
  readonly pivot = new Group()
  readonly model: Object3D
  readonly anim: CharacterAnimationController
  readonly look: LookAt
  readonly staff: Prop | null
  readonly book: Prop | null
  private readonly seq: Sequencer
  private readonly idles = new IdleBehaviourScheduler(WIZARD_IDLES, { gap: [3.5, 7], start: 0 })
  private readonly orb: MeshStandardMaterial | null
  private readonly orbBase: number
  private orbMesh: Mesh | null = null
  private time = 0
  private nextBlink = 1.4
  private reading = false
  /** 0..1 extra orb glow (ChargeMagic) */
  glow = 0
  /** false while the summoning script runs: no idles */
  idling = true
  /** in the page (after the intro): short idle beats only, no long read */
  quick = false
  reduced = false

  constructor(model: LoadedModel, staff: LoadedModel | null, book: LoadedModel | null) {
    this.model = model.scene
    this.pivot.rotation.x = 0.1
    this.pivot.add(this.model)
    this.group.add(this.pivot)
    this.group.name = 'Wizard'
    this.anim = new CharacterAnimationController(this.model, model.animations)
    this.look = new LookAt(this.model, { yaw: 40, up: 18, down: 15, eyeYaw: 20, eyePitch: 15 })
    this.seq = new Sequencer(this.anim)
    this.staff = staff ? new Prop(staff) : null
    this.staff?.attach(this.model, 'staff_socket')
    this.book = book ? new Prop(book) : null
    this.book?.attach(this.model, 'book_socket')
    this.orb = this.staff?.material('orb_glow') ?? null
    this.orbBase = this.orb?.emissiveIntensity ?? 1
    this.retint()
    this.staff?.root.traverse((o) => {
      const mesh = o as Mesh
      if (mesh.isMesh && !Array.isArray(mesh.material) && mesh.material.name === 'orb_glow') this.orbMesh = mesh
    })
  }

  start(): void {
    this.anim.play('Idle', { loop: true, fade: 0 })
    live.wizard.clip = 'Idle'
  }

  /** Runs a list of steps on the wizard (the summoning script uses it). */
  run(steps: Step[], onDone?: () => void): void {
    this.seq.run(steps, onDone)
  }

  private idle(name: string): void {
    if (name === 'ReadBook') {
      this.reading = true
      this.book?.play('Open', 0.05)
      // read for a moment, turn a page, a last look, close the book: about 3.5 s, so it ends inside a burst
      // (nothing moves for more than 5 s on its own, .bossku/DESIGN.md)
      this.seq.run(
        [
          { clip: 'ReadBook', opts: { loop: true, fade: 0.4 }, hold: 1.4 },
          { call: () => this.book?.play('TurnPage', 0.33) },
          { clip: 'TurnPage', opts: { fade: 0.25 } },
          { clip: 'ReadBook', opts: { loop: true, fade: 0.25 }, hold: 0.5 },
          { call: () => this.book?.play('Close', 0.1) },
          { clip: 'CloseBook', opts: { fade: 0.25 } },
          { call: () => (this.reading = false) },
          { clip: 'Idle', opts: { loop: true, fade: 0.4 } },
        ],
      )
      return
    }
    this.seq.run([{ clip: name, opts: { fade: 0.3 } }, { clip: 'Idle', opts: { loop: true, fade: 0.35 } }])
  }

  /** The next idle beat comes within `seconds` (he has just appeared on the intro layer). */
  beatSoon(seconds: number): void {
    this.idles.hurry(this.time, seconds)
  }

  /** A scripted clip or an idle beat is playing (anything but the resting Idle). */
  get busy(): boolean {
    return this.anim.current !== 'Idle'
  }

  /** Back to the resting pose at once (Skip in the middle of the summoning). */
  rest(): void {
    this.seq.cancel()
    if (this.reading) this.book?.play('Close', 0.1)
    this.reading = false
    this.idling = true
    this.quick = true
    this.anim.play('Idle', { loop: true, fade: 0.3 })
  }

  /** Is the book open in its hands right now (CloseBook is needed before the staff goes up)? */
  get isReading(): boolean {
    return this.reading
  }

  update(dt: number): void {
    this.time += dt
    this.look.restore()
    this.anim.restore()
    this.seq.update(dt)
    if (this.idling && !this.reduced && !this.reading && (this.anim.current === 'Idle' || !this.seq.running)) {
      const pick = this.idles.next(this.time)
      if (pick) this.idle(pick === 'ReadBook' && this.quick ? 'HeadTilt' : pick)
    }
    this.anim.update(dt)
    this.staff?.update(dt)
    this.book?.update(dt)
    live.wizard.clip = this.anim.current

    if (this.time >= this.nextBlink) {
      this.anim.layer('Blink')
      this.nextBlink = this.time + (Math.random() < 0.18 ? 0.3 : 2.4 + Math.random() * 3.4)
    }

    // look-at: free while idling, off while reading or casting
    const free = this.anim.current === 'Idle' || this.anim.current === 'LookAtVisitor' || this.anim.current === 'Smile'
    this.look.weightTarget = free ? 1 : this.anim.current === 'HeadTilt' ? 0.5 : 0
    this.look.amount = this.reduced ? 0.3 : 1
    this.look.apply(dt, this.pivot)

    // the orb breathes softly; charging makes it bright
    if (this.orb) {
      const pulse = this.reduced ? 0 : Math.sin(this.time * 2.2) * 0.25
      this.orb.emissiveIntensity = this.orbBase * (1 + pulse + this.glow * 2.2)
    }
  }

  /** World position of the staff orb (effects anchor), or the right hand when the staff is missing. */
  orbPosition(out: Vector3): Vector3 {
    if (this.orbMesh) {
      const sphere = this.orbMesh.geometry.boundingSphere ?? (this.orbMesh.geometry.computeBoundingSphere(), this.orbMesh.geometry.boundingSphere)
      out.copy(sphere?.center ?? out.set(0, 0, 0))
      this.orbMesh.updateWorldMatrix(true, false)
      return out.applyMatrix4(this.orbMesh.matrixWorld)
    }
    const hand = this.model.getObjectByName('hand_R') ?? this.model
    return hand.getWorldPosition(out)
  }

  /** The orb's colour, from the token (again on a change of theme). */
  retint(): void {
    if (this.orb) this.orb.emissive = orbColor()
  }

  dispose(): void {
    this.seq.cancel()
    this.anim.dispose(this.model)
    this.staff?.dispose()
    this.book?.dispose()
    this.group.removeFromParent()
  }
}
