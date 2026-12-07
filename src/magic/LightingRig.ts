/**
 * LightingRig: soft studio light for clay (MASTER_BRIEF section 19). A large soft key from the upper left
 * front, a cool fill from the right, a faint rim from behind, a hemisphere ambient (white sky, cool grey floor
 * bounce) and, from the medium tier up, a low-intensity room environment for soft specular falloff, so the clay
 * reads as matte clay rather than flat colour or glossy plastic. No shadow maps and no contact shadows: the
 * characters are die-cut stickers (DieCut.ts draws their ink edge and hard offset shadow).
 * The light colours are palette tokens (palette.ts lightColors): no colour value lives here.
 */
import { DirectionalLight, HemisphereLight, PMREMGenerator, type Scene, type WebGLRenderer, type WebGLRenderTarget } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { lightColors } from './palette.ts'

export class LightingRig {
  private readonly lights: (DirectionalLight | HemisphereLight)[] = []
  private readonly hemi: HemisphereLight
  private readonly key: DirectionalLight
  private readonly fill: DirectionalLight
  private readonly rim: DirectionalLight
  /** the environment's render target: it is the target that must be disposed (disposing only its texture frees nothing) */
  private env: WebGLRenderTarget | null = null

  constructor(scene: Scene, renderer: WebGLRenderer, withEnvironment: boolean) {
    const colors = lightColors()
    const hemi = new HemisphereLight(colors.sky, colors.bounce, 1.15)
    const key = new DirectionalLight(colors.key, 1.9)
    key.position.set(-0.55, 0.85, 0.75)
    const fill = new DirectionalLight(colors.fill, 0.7)
    fill.position.set(0.8, 0.25, 0.6)
    const rim = new DirectionalLight(colors.rim, 0.9)
    rim.position.set(0.2, 0.6, -1)
    this.hemi = hemi
    this.key = key
    this.fill = fill
    this.rim = rim
    this.lights.push(hemi, key, fill, rim)
    for (const l of this.lights) scene.add(l)

    if (withEnvironment) {
      const pmrem = new PMREMGenerator(renderer)
      const room = new RoomEnvironment()
      this.env = pmrem.fromScene(room, 0.04)
      room.dispose()
      pmrem.dispose()
      scene.environment = this.env.texture
      scene.environmentIntensity = 0.35
    }
  }

  /** Reads the light colours from the tokens again (a change of theme): the same lights, new colours. */
  retint(): void {
    const colors = lightColors()
    this.hemi.color.copy(colors.sky)
    this.hemi.groundColor.copy(colors.bounce)
    this.key.color.copy(colors.key)
    this.fill.color.copy(colors.fill)
    this.rim.color.copy(colors.rim)
  }

  dispose(scene: Scene): void {
    for (const l of this.lights) {
      scene.remove(l)
      l.dispose()
    }
    if (this.env) {
      scene.environment = null
      this.env.dispose()
    }
  }
}
