/**
 * LightingRig: soft studio light for clay (MASTER_BRIEF section 19). A large soft key from the upper left
 * front, a cool fill from the right, a faint warm rim from behind, a hemisphere ambient (white sky, warm floor
 * bounce) and, from the medium tier up, a low-intensity room environment for soft specular falloff, so the clay
 * reads as matte clay rather than flat colour or glossy plastic. Contact shadows are soft blobs under each
 * character (DragonCharacter / the wizard's own), not shadow maps: cheap, soft, tier-independent.
 */
import { Color, DirectionalLight, HemisphereLight, PMREMGenerator, type Scene, type Texture, type WebGLRenderer } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

export class LightingRig {
  private readonly lights: (DirectionalLight | HemisphereLight)[] = []
  private env: Texture | null = null

  constructor(scene: Scene, renderer: WebGLRenderer, withEnvironment: boolean) {
    const hemi = new HemisphereLight(new Color('#ffffff'), new Color('#efe4d6'), 1.15)
    const key = new DirectionalLight(new Color('#fffaf2'), 1.9)
    key.position.set(-0.55, 0.85, 0.75)
    const fill = new DirectionalLight(new Color('#e6f1ff'), 0.7)
    fill.position.set(0.8, 0.25, 0.6)
    const rim = new DirectionalLight(new Color('#fff1dc'), 0.9)
    rim.position.set(0.2, 0.6, -1)
    this.lights.push(hemi, key, fill, rim)
    for (const l of this.lights) scene.add(l)

    if (withEnvironment) {
      const pmrem = new PMREMGenerator(renderer)
      const room = new RoomEnvironment()
      this.env = pmrem.fromScene(room, 0.04).texture
      room.dispose()
      pmrem.dispose()
      scene.environment = this.env
      scene.environmentIntensity = 0.35
    }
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
