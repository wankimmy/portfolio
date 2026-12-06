/**
 * A prop GLB (staff, spellbook) attached to a character's socket bone. The prop's origin and orientation line
 * up with the socket (STYLE_GUIDE "Rig"), so it is added as a child with an identity transform. A rigged prop
 * (the spellbook: Open, Close, TurnPage) gets its own small mixer; clips hold their last frame.
 */
import { AnimationMixer, LoopOnce, type AnimationAction, type Mesh, type MeshStandardMaterial, type Object3D } from 'three'
import type { LoadedModel } from '../three/AssetLoader.ts'

export class Prop {
  readonly root: Object3D
  private readonly mixer: AnimationMixer | null
  private readonly actions = new Map<string, AnimationAction>()
  private current: AnimationAction | null = null
  private delayed: { name: string; at: number } | null = null

  constructor(model: LoadedModel) {
    this.root = model.scene
    this.mixer = model.animations.length ? new AnimationMixer(model.scene) : null
    if (this.mixer) {
      for (const clip of model.animations) {
        const a = this.mixer.clipAction(clip)
        a.setLoop(LoopOnce, 1)
        a.clampWhenFinished = true
        this.actions.set(clip.name, a)
      }
    }
  }

  attach(character: Object3D, socket: string): boolean {
    const bone = character.getObjectByName(socket)
    if (!bone) return false
    bone.add(this.root)
    return true
  }

  set visible(on: boolean) {
    this.root.visible = on
  }

  get visible(): boolean {
    return this.root.visible
  }

  /** Plays a prop clip (held on its last frame), optionally after `delay` seconds. */
  play(name: string, delay = 0, timeScale = 1): void {
    if (delay > 0) {
      this.delayed = { name, at: delay }
      return
    }
    const next = this.actions.get(name)
    if (!next) return
    if (this.current && this.current !== next) this.current.stop()
    next.reset()
    next.timeScale = timeScale
    next.play()
    this.current = next
  }

  /** Jumps to the end of a clip (e.g. the book already open). */
  pose(name: string): void {
    const a = this.actions.get(name)
    if (!a) return
    if (this.current && this.current !== a) this.current.stop()
    a.reset()
    a.play()
    a.time = a.getClip().duration
    this.current = a
    this.mixer?.update(0)
  }

  update(dt: number): void {
    if (this.delayed) {
      this.delayed.at -= dt
      if (this.delayed.at <= 0) {
        const { name } = this.delayed
        this.delayed = null
        this.play(name)
      }
    }
    this.mixer?.update(dt)
  }

  /** The first material with this name (the staff's orb_glow). */
  material(name: string): MeshStandardMaterial | null {
    let found: MeshStandardMaterial | null = null
    this.root.traverse((o) => {
      const mesh = o as Mesh
      if (found || !mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const m of mats) if (m.name === name) found = m as MeshStandardMaterial
    })
    return found
  }

  dispose(): void {
    this.mixer?.stopAllAction()
    this.root.removeFromParent()
  }
}
