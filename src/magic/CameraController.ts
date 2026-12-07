/**
 * CameraController: one orthographic camera whose world units are CSS pixels, so a DOM stage box maps to the
 * 3D scene without any projection maths (screen (sx, sy) from the top left -> world (sx - w/2, h/2 - sy)).
 * The characters are tilted toward it a little (their pivots), which reads as looking slightly down at a floor.
 * GSAP owns `zoom` during the intro (a gentle push-in); nothing else moves the camera.
 */
import { OrthographicCamera, Vector3 } from 'three'

export class CameraController {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 1, 6000)
  width = 1
  height = 1

  constructor() {
    this.camera.position.set(0, 0, 3000)
    this.camera.lookAt(0, 0, 0)
  }

  resize(width: number, height: number): void {
    this.width = width
    this.height = height
    const c = this.camera
    c.left = -width / 2
    c.right = width / 2
    c.top = height / 2
    c.bottom = -height / 2
    c.updateProjectionMatrix()
  }

  set zoom(z: number) {
    this.camera.zoom = z
    this.camera.updateProjectionMatrix()
  }

  get zoom(): number {
    return this.camera.zoom
  }

  /** Screen point (CSS px from the viewport's top left) to world, on the z = `z` plane. */
  toWorld(sx: number, sy: number, out: Vector3, z = 0): Vector3 {
    return out.set(sx - this.width / 2, this.height / 2 - sy, z)
  }

  /** World to screen (CSS px), ignoring zoom (zoom only changes during the intro). */
  toScreen(world: Vector3): { x: number; y: number } {
    return { x: world.x + this.width / 2, y: this.height / 2 - world.y }
  }
}
