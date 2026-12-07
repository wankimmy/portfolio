/**
 * MagicEffects: the few particles and glows of the magic layer, drawn with the fx sprites in public/textures/fx.
 * - One Points object per sprite (snowflake, sparkle, soft glow): three draw calls at most, and a pool is not
 *   drawn at all while it has no live particle.
 * - Small pools, scaled by the quality tier; zero particles under reduced motion.
 * - Short bursts only: every particle lives under 4 s and nothing here emits on its own.
 * - The pools are the budget (.bossku/DESIGN.md, "Effects and budgets"): 248 particles at the most on the high
 *   tier (the limit is 700), never more than 120 on a phone (the pools are cut to fit `budget`), however much
 *   is asked of them, and three draw calls.
 * - Tinted with the palette (blue, its pale tint, the grey tone): the sprites are white, which would vanish on
 *   the white page. Normal blending, never additive (additive light on white is invisible).
 * - The staff orb glow is one sprite.
 * Everything sits on layer 1: the characters (layer 0) are drawn first as die-cut stickers (DieCut.ts), then
 * this layer over them. World units are CSS px (orthographic camera, see CameraController).
 */
import {
  BufferAttribute,
  BufferGeometry,
  NormalBlending,
  Points,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  TextureLoader,
  Vector3,
  type Color,
  type Object3D,
  type Texture,
} from 'three'
import { tokenColor } from './palette.ts'

export type ParticleKind = 'snow' | 'sparkle' | 'glow'

/** The layer the effects are drawn on (the characters are on layer 0). */
export const FX_LAYER = 1

const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aSpin;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  varying float vAlpha;
  varying float vSpin;
  varying vec3 vColor;
  void main() {
    vAlpha = aAlpha;
    vSpin = aSpin;
    vColor = aColor;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio;
  }
`
const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying float vAlpha;
  varying float vSpin;
  varying vec3 vColor;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float c = cos(vSpin), s = sin(vSpin);
    p = mat2(c, -s, s, c) * p + 0.5;
    vec4 tex = texture2D(uMap, p);
    float a = tex.a * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * mix(0.75, 1.0, tex.r), a);
  }
`

class Pool {
  readonly points: Points
  private readonly geom = new BufferGeometry()
  private readonly pos: Float32Array
  private readonly vel: Float32Array
  private readonly life: Float32Array
  private readonly maxLife: Float32Array
  private readonly size: Float32Array
  private readonly baseSize: Float32Array
  private readonly alpha: Float32Array
  private readonly spin: Float32Array
  private readonly spinRate: Float32Array
  private readonly color: Float32Array
  /** how strong each particle is drawn, 0 to 1 (a haze is drawn lighter than a spark) */
  private readonly gain: Float32Array
  private readonly drag: number
  private readonly gravity: number
  private cursor = 0
  readonly capacity: number
  /** particles spawned so far (test hook) */
  spawned = 0
  alive = 0

  constructor(map: Texture, capacity: number, opts: { drag: number; gravity: number }) {
    this.capacity = capacity
    this.drag = opts.drag
    this.gravity = opts.gravity
    this.pos = new Float32Array(capacity * 3)
    this.vel = new Float32Array(capacity * 3)
    this.life = new Float32Array(capacity)
    this.maxLife = new Float32Array(capacity)
    this.size = new Float32Array(capacity)
    this.baseSize = new Float32Array(capacity)
    this.alpha = new Float32Array(capacity)
    this.spin = new Float32Array(capacity)
    this.spinRate = new Float32Array(capacity)
    this.color = new Float32Array(capacity * 3)
    this.gain = new Float32Array(capacity).fill(1)
    this.geom.setAttribute('position', new BufferAttribute(this.pos, 3))
    this.geom.setAttribute('aSize', new BufferAttribute(this.size, 1))
    this.geom.setAttribute('aAlpha', new BufferAttribute(this.alpha, 1))
    this.geom.setAttribute('aSpin', new BufferAttribute(this.spin, 1))
    this.geom.setAttribute('aColor', new BufferAttribute(this.color, 3))
    const material = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uMap: { value: map }, uPixelRatio: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: NormalBlending,
    })
    this.points = new Points(this.geom, material)
    this.points.frustumCulled = false
    this.points.renderOrder = 5
  }

  set pixelRatio(r: number) {
    ;(this.points.material as ShaderMaterial).uniforms.uPixelRatio!.value = r
  }

  spawn(p: Vector3, v: Vector3, life: number, size: number, color: Color, gain = 1): void {
    if (this.capacity === 0) return
    this.spawned++
    const i = this.cursor
    this.cursor = (this.cursor + 1) % this.capacity
    this.pos.set([p.x, p.y, p.z], i * 3)
    this.vel.set([v.x, v.y, v.z], i * 3)
    this.life[i] = life
    this.maxLife[i] = life
    this.baseSize[i] = size
    this.spin[i] = Math.random() * Math.PI * 2
    this.spinRate[i] = (Math.random() - 0.5) * 3
    this.color.set([color.r, color.g, color.b], i * 3)
    this.gain[i] = gain
  }

  update(dt: number): void {
    let alive = 0
    const damp = Math.exp(-this.drag * dt)
    for (let i = 0; i < this.capacity; i++) {
      const l = (this.life[i] ?? 0) - dt
      this.life[i] = l
      if (l <= 0) {
        this.alpha[i] = 0
        this.size[i] = 0
        continue
      }
      alive++
      const k = i * 3
      this.vel[k] = (this.vel[k] ?? 0) * damp
      this.vel[k + 1] = (this.vel[k + 1] ?? 0) * damp - this.gravity * dt
      this.vel[k + 2] = (this.vel[k + 2] ?? 0) * damp
      this.pos[k] = (this.pos[k] ?? 0) + (this.vel[k] ?? 0) * dt
      this.pos[k + 1] = (this.pos[k + 1] ?? 0) + (this.vel[k + 1] ?? 0) * dt
      this.pos[k + 2] = (this.pos[k + 2] ?? 0) + (this.vel[k + 2] ?? 0) * dt
      const t = 1 - l / (this.maxLife[i] ?? 1)
      // fade in fast, out slowly; shrink a little at the end
      this.alpha[i] = Math.min(1, t * 6) * (1 - t) ** 1.2 * 0.95 * (this.gain[i] ?? 1)
      this.size[i] = (this.baseSize[i] ?? 0) * (1 - 0.35 * t)
      this.spin[i] = (this.spin[i] ?? 0) + (this.spinRate[i] ?? 0) * dt
    }
    this.alive = alive
    for (const name of ['position', 'aSize', 'aAlpha', 'aSpin', 'aColor']) (this.geom.getAttribute(name) as BufferAttribute).needsUpdate = true
    this.points.visible = alive > 0
  }

  dispose(): void {
    this.geom.dispose()
    ;(this.points.material as ShaderMaterial).dispose()
  }
}

export class MagicEffects {
  readonly root: Object3D
  private readonly pools: Record<ParticleKind, Pool>
  private readonly textures: Texture[] = []
  readonly orbGlow: Sprite
  private readonly orbMat: SpriteMaterial
  /** particle budget multiplier by quality tier: 1 high, 0.6 medium, 0.35 low (the pools are sized with it) */
  readonly density: number
  /**
   * false under reduced motion: nothing is emitted, but the pools keep their full size, so turning reduced motion
   * off later brings the particles back
   */
  enabled = true
  /** the palette: the one blue, its pale tint (ice), the blue-white of the breath's core, the grey tone */
  private readonly blue: Color
  private readonly pale: Color
  private readonly bright: Color
  private readonly tone: Color
  private readonly tmp = new Vector3()
  private readonly tmpV = new Vector3()

  /** `budget`: the most particles that may be alive at once, all pools together (700 on a desktop, 120 on a phone). */
  constructor(root: Object3D, density: number, enabled = true, budget = 700) {
    this.root = root
    this.density = density
    this.enabled = enabled
    const loader = new TextureLoader()
    const tex = (name: string): Texture => {
      const t = loader.load(`/textures/fx/${name}.png`)
      this.textures.push(t)
      return t
    }
    // sized for the icy breath at its fullest (owner, 2026-12-07: a bigger breath): 48 + 72 + 128 = 248 on the
    // high tier. Where the tier's pools together would pass the budget (a phone), all three shrink to fit it.
    const SIZES = { snow: 48, sparkle: 72, glow: 128 }
    const fit = Math.min(1, budget / Math.max(1, (SIZES.snow + SIZES.sparkle + SIZES.glow) * density))
    const cap = (n: number): number => Math.max(0, Math.floor(n * density * fit))
    this.pools = {
      snow: new Pool(tex('snowflake'), cap(SIZES.snow), { drag: 1.4, gravity: 18 }),
      sparkle: new Pool(tex('sparkle'), cap(SIZES.sparkle), { drag: 2.2, gravity: -10 }),
      // (the frost flame of Frosty's breath is made of these)
      glow: new Pool(tex('soft-glow'), cap(SIZES.glow), { drag: 1.8, gravity: 0 }),
    }
    this.blue = tokenColor('blue')
    this.pale = tokenColor('on-blue-2')
    this.bright = tokenColor('on-blue')
    this.tone = tokenColor('tone')
    for (const p of Object.values(this.pools)) {
      p.points.layers.set(FX_LAYER)
      root.add(p.points)
    }

    this.orbMat = new SpriteMaterial({ map: tex('soft-glow'), color: this.blue.clone(), transparent: true, depthWrite: false, depthTest: false, opacity: 0, blending: NormalBlending })
    this.orbGlow = new Sprite(this.orbMat)
    this.orbGlow.visible = false
    this.orbGlow.renderOrder = 6
    this.orbGlow.layers.set(FX_LAYER)
    root.add(this.orbGlow)
  }

  /** Reads the particle colours from the tokens again (a change of theme). The particles alive keep theirs. */
  retint(): void {
    this.blue.copy(tokenColor('blue'))
    this.pale.copy(tokenColor('on-blue-2'))
    this.bright.copy(tokenColor('on-blue'))
    this.tone.copy(tokenColor('tone'))
    this.orbMat.color.copy(this.blue)
  }

  set pixelRatio(r: number) {
    for (const p of Object.values(this.pools)) p.pixelRatio = r
  }

  setOrb(position: Vector3, size: number, strength: number): void {
    this.orbGlow.position.copy(position)
    this.orbGlow.position.z += 40
    this.orbGlow.scale.setScalar(size * (1 + strength * 0.8))
    this.orbMat.opacity = Math.min(0.85, 0.22 + strength * 0.6)
    this.orbGlow.visible = this.enabled || strength > 0
  }

  hideOrb(): void {
    this.orbGlow.visible = false
  }

  /** A burst of particles at `at` (world px). `spread` is the starting speed in px/s. */
  burst(kind: ParticleKind, at: Vector3, count: number, spread: number, size: number, dir?: Vector3): void {
    const pool = this.pools[kind]
    const n = Math.round(count * this.rate)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const b = (Math.random() - 0.5) * Math.PI
      this.tmpV.set(Math.cos(a) * Math.cos(b), Math.sin(b) * 0.8 + 0.2, Math.sin(a) * Math.cos(b) * 0.4).multiplyScalar(spread * (0.4 + Math.random() * 0.8))
      if (dir) this.tmpV.addScaledVector(dir, spread * (0.8 + Math.random() * 0.6))
      const color = kind === 'snow' ? (Math.random() < 0.6 ? this.pale : this.tone) : Math.random() < 0.7 ? this.blue : this.pale
      pool.spawn(this.tmp.copy(at), this.tmpV, 0.8 + Math.random() * 0.9, size * (0.6 + Math.random() * 0.7), color)
    }
  }

  /** A few particles orbiting `center` this frame (staff charging). `rate` per second. */
  orbit(center: Vector3, radius: number, dt: number, rate: number, size: number): void {
    const pool = this.pools.sparkle
    const n = rate * dt * this.rate
    const whole = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0)
    for (let i = 0; i < whole; i++) {
      const a = Math.random() * Math.PI * 2
      this.tmp.set(center.x + Math.cos(a) * radius, center.y + Math.sin(a) * radius * 0.6, center.z + 30)
      // tangential velocity, slightly inward: they swirl around the orb
      this.tmpV.set(-Math.sin(a) * radius * 2.2 - Math.cos(a) * radius * 0.5, Math.cos(a) * radius * 1.3 - Math.sin(a) * radius * 0.3, 0)
      pool.spawn(this.tmp, this.tmpV, 0.7 + Math.random() * 0.4, size * (0.6 + Math.random() * 0.6), Math.random() < 0.6 ? this.blue : this.pale)
    }
  }

  /** A few slow ice motes near a point, for a moment after Frosty lands (each lives under 4 s). */
  drift(center: Vector3, width: number, dt: number, rate: number, size: number): void {
    const n = rate * dt * this.rate
    if (Math.random() >= n) return
    this.tmp.set(center.x + (Math.random() - 0.5) * width, center.y + Math.random() * width * 0.5, center.z - 60)
    this.tmpV.set((Math.random() - 0.5) * 8, 10 + Math.random() * 10, 0)
    this.pools.snow.spawn(this.tmp, this.tmpV, 2 + Math.random() * 1.5, size * (0.5 + Math.random() * 0.5), this.pale)
  }

  /**
   * Frosty's icy breath, this frame (owner, 2026-12-07): a frost flame from `at` along `dir` (unit length) that
   * carries about `reach` px (twice as far as the first version, and so twice as wide at its end). A bright
   * blue-white core stays near his mouth, inside a soft blue haze that carries about two thirds of the way (the
   * haze is drawn light: on the white page it is what makes the core read as the brighter part); ice sparkles
   * and small snowflakes fly on to the end and fall out of it. Blue and its two pale blue-whites only, never a
   * warm colour. Every particle lives 0.55 s at the most, so the flame is gone at once when the emitting stops.
   */
  flame(at: Vector3, dir: Vector3, dt: number, reach: number): void {
    const count = (perSecond: number): number => {
      const n = perSecond * dt * this.rate
      return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0)
    }
    // along the breath, opening into a cone (flatter across the page than up and down)
    const shoot = (speed: number, wide: number): Vector3 => {
      const v = this.tmpV.copy(dir).multiplyScalar(speed * (0.7 + Math.random() * 0.45))
      v.x += (Math.random() - 0.5) * 0.4 * speed * wide
      v.y += (Math.random() - 0.5) * speed * wide
      v.z += (Math.random() - 0.5) * 0.4 * speed * wide
      return v
    }
    // the haze: soft and light, half in the blue and half in its pale tint
    for (let i = count(140); i > 0; i--) {
      const blue = Math.random() < 0.5
      this.pools.glow.spawn(at, shoot(reach * 2.9, 0.34), 0.3 + Math.random() * 0.2, reach * 0.24 * (0.7 + Math.random() * 0.6), blue ? this.blue : this.pale, blue ? 0.42 : 0.9)
    }
    // the core: small, slow and quick to fade, so it stays in front of his mouth (the first fifth of the breath):
    // blue-white over a little of the blue
    for (let i = count(90); i > 0; i--) {
      const blue = Math.random() < 0.3
      this.pools.glow.spawn(at, shoot(reach * 1.3, 0.22), 0.14 + Math.random() * 0.12, reach * (blue ? 0.13 : 0.1) * (0.7 + Math.random() * 0.6), blue ? this.blue : this.bright, blue ? 0.6 : 1)
    }
    for (let i = count(100); i > 0; i--) {
      this.pools.sparkle.spawn(at, shoot(reach * 4.2, 0.46), 0.33 + Math.random() * 0.22, reach * 0.085 * (0.6 + Math.random() * 0.7), Math.random() < 0.6 ? this.blue : this.pale)
    }
    for (let i = count(36); i > 0; i--) {
      // (blue and its pale blue-white only: no grey in the breath; pure white could not be seen on the white page)
      this.pools.snow.spawn(at, shoot(reach * 3.4, 0.52), 0.38 + Math.random() * 0.17, reach * 0.07 * (0.6 + Math.random() * 0.6), Math.random() < 0.6 ? this.pale : this.blue)
    }
  }

  /** The emission multiplier now: the tier budget, or 0 under reduced motion. */
  private get rate(): number {
    return this.enabled ? this.density : 0
  }

  /** Particles spawned so far, all pools (the test hook reads it). */
  get spawned(): number {
    return this.pools.snow.spawned + this.pools.sparkle.spawned + this.pools.glow.spawned
  }

  /** Particles alive right now, all pools. */
  get alive(): number {
    return this.pools.snow.alive + this.pools.sparkle.alive + this.pools.glow.alive
  }

  /** True while any particle is alive (keeps frames coming). */
  get busy(): boolean {
    return this.alive > 0
  }

  /** True while this layer has anything to draw. */
  get drawn(): boolean {
    return this.alive > 0 || this.orbGlow.visible
  }

  update(dt: number): void {
    for (const p of Object.values(this.pools)) p.update(dt)
  }

  /** Every particle is gone now (the deadline of a tap's answer on a device too slow to play it out). */
  clear(): void {
    for (const p of Object.values(this.pools)) p.update(Infinity)
  }

  dispose(): void {
    for (const p of Object.values(this.pools)) {
      p.points.removeFromParent()
      p.dispose()
    }
    this.orbGlow.removeFromParent()
    this.orbMat.dispose()
    for (const t of this.textures) t.dispose()
  }
}
