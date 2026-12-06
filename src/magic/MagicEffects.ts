/**
 * MagicEffects: the few particles and glows of the magic layer, drawn with the fx sprites in public/textures/fx.
 * - One Points object per sprite (snowflake, sparkle, soft glow): three draw calls at most.
 * - Small pools, scaled by the quality tier; zero particles under reduced motion.
 * - Tinted frost blue (the sprites are white, which would vanish on the white page). Normal blending, never
 *   additive (additive light on white is invisible and would read as a flash).
 * - The staff orb glow and the frost portal ring are single meshes; GSAP drives their scale and opacity.
 * World units are CSS px (orthographic camera, see CameraController).
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  TextureLoader,
  Vector3,
  type Object3D,
  type Texture,
} from 'three'

export type ParticleKind = 'snow' | 'sparkle' | 'glow'

const FROST = new Color('#60a5fa')
const MAGIC = new Color('#4275c5')
const ICE = new Color('#91c9f7')
const GOLD = new Color('#e7b96d')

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

  spawn(p: Vector3, v: Vector3, life: number, size: number, color: Color): void {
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
      this.alpha[i] = Math.min(1, t * 6) * (1 - t) ** 1.2 * 0.95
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

const PORTAL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;
  uniform vec3 uDeep;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float a = atan(p.y, p.x);
    // a soft ring with a few swirling frost ribbons; fully transparent in the middle and outside
    float ring = smoothstep(0.55, 0.78, r) * (1.0 - smoothstep(0.82, 1.0, r));
    float ribbons = 0.55 + 0.45 * sin(a * 5.0 - uTime * 3.0 + r * 9.0);
    float inner = (1.0 - smoothstep(0.0, 0.78, r)) * 0.18;
    float alpha = (ring * ribbons + inner) * uOpacity;
    vec3 col = mix(uDeep, uColor, ribbons);
    gl_FragColor = vec4(col, alpha);
  }
`
const PORTAL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`

export class MagicEffects {
  readonly root: Object3D
  private readonly pools: Record<ParticleKind, Pool>
  private readonly textures: Texture[] = []
  readonly portal: Mesh
  private readonly portalMat: ShaderMaterial
  readonly orbGlow: Sprite
  private readonly orbMat: SpriteMaterial
  /** particle budget multiplier by quality tier: 1 high, 0.6 medium, 0.35 low (the pools are sized with it) */
  readonly density: number
  /**
   * false under reduced motion: nothing is emitted, but the pools keep their full size, so turning reduced motion
   * off later brings the particles back
   */
  enabled = true
  private time = 0
  private readonly tmp = new Vector3()
  private readonly tmpV = new Vector3()

  constructor(root: Object3D, density: number, enabled = true) {
    this.root = root
    this.density = density
    this.enabled = enabled
    const loader = new TextureLoader()
    const tex = (name: string): Texture => {
      const t = loader.load(`/textures/fx/${name}.png`)
      this.textures.push(t)
      return t
    }
    const cap = (n: number): number => Math.max(0, Math.round(n * density))
    this.pools = {
      snow: new Pool(tex('snowflake'), cap(48), { drag: 1.4, gravity: 18 }),
      sparkle: new Pool(tex('sparkle'), cap(56), { drag: 2.2, gravity: -10 }),
      glow: new Pool(tex('soft-glow'), cap(24), { drag: 1.8, gravity: 0 }),
    }
    for (const p of Object.values(this.pools)) root.add(p.points)

    this.portalMat = new ShaderMaterial({
      vertexShader: PORTAL_VERT,
      fragmentShader: PORTAL_FRAG,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: FROST.clone() }, uDeep: { value: MAGIC.clone() } },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    })
    this.portal = new Mesh(new PlaneGeometry(1, 1), this.portalMat)
    this.portal.visible = false
    this.portal.renderOrder = 2
    root.add(this.portal)

    this.orbMat = new SpriteMaterial({ map: tex('soft-glow'), color: FROST.clone(), transparent: true, depthWrite: false, opacity: 0, blending: AdditiveBlending })
    // additive only for the orb halo: it sits over the dark-blue robe and staff, not the white page
    this.orbMat.blending = NormalBlending
    this.orbGlow = new Sprite(this.orbMat)
    this.orbGlow.visible = false
    this.orbGlow.renderOrder = 6
    root.add(this.orbGlow)
  }

  set pixelRatio(r: number) {
    for (const p of Object.values(this.pools)) p.pixelRatio = r
  }

  get portalOpacity(): number {
    return this.portalMat.uniforms.uOpacity!.value as number
  }

  set portalOpacity(v: number) {
    this.portalMat.uniforms.uOpacity!.value = v
    this.portal.visible = v > 0.001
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
      const color = kind === 'sparkle' && Math.random() < 0.25 ? GOLD : Math.random() < 0.5 ? FROST : kind === 'snow' ? ICE : MAGIC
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
      pool.spawn(this.tmp, this.tmpV, 0.7 + Math.random() * 0.4, size * (0.6 + Math.random() * 0.6), Math.random() < 0.5 ? FROST : MAGIC)
    }
  }

  /** Slow drifting ice motes near a point (the hero dragon's "minimal floating ice particles"). */
  drift(center: Vector3, width: number, dt: number, rate: number, size: number): void {
    const n = rate * dt * this.rate
    if (Math.random() >= n) return
    this.tmp.set(center.x + (Math.random() - 0.5) * width, center.y + Math.random() * width * 0.5, center.z - 60)
    this.tmpV.set((Math.random() - 0.5) * 8, 10 + Math.random() * 10, 0)
    this.pools.snow.spawn(this.tmp, this.tmpV, 3 + Math.random() * 2, size * (0.5 + Math.random() * 0.5), ICE)
  }

  /** The emission multiplier now: the tier budget, or 0 under reduced motion. */
  private get rate(): number {
    return this.enabled ? this.density : 0
  }

  /** Particles spawned so far, all pools (the test hook reads it). */
  get spawned(): number {
    return this.pools.snow.spawned + this.pools.sparkle.spawned + this.pools.glow.spawned
  }

  /** True while any particle or the portal is visible (keeps frames coming). */
  get busy(): boolean {
    return this.pools.snow.alive + this.pools.sparkle.alive + this.pools.glow.alive > 0 || this.portal.visible
  }

  update(dt: number): void {
    this.time += dt
    this.portalMat.uniforms.uTime!.value = this.time
    for (const p of Object.values(this.pools)) p.update(dt)
  }

  dispose(): void {
    for (const p of Object.values(this.pools)) {
      p.points.removeFromParent()
      p.dispose()
    }
    this.portal.removeFromParent()
    this.portal.geometry.dispose()
    this.portalMat.dispose()
    this.orbGlow.removeFromParent()
    this.orbMat.dispose()
    for (const t of this.textures) t.dispose()
  }
}
