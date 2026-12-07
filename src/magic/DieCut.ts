/**
 * DieCut: draws the 3D characters as die-cut stickers, the same look as their still renders (.cut in
 * src/styles.css): a 2px ink edge all round and the hard ink shadow 5px below.
 *
 * How: the characters are rendered into an offscreen target, then one quad copies that picture to the canvas and
 * grows its alpha by the edge width (a ring of taps) for the ink edge, and once more, shifted down, for the
 * shadow. One extra draw call. The quad is scissored to the characters' boxes, so the taps run only there.
 * This is the one screen-space pass of the magic layer (no bloom, no blur). Phones and the low tier do not run it
 * (no post-processing there, .bossku/DESIGN.md "Effects and budgets"): they get inkRim() below instead.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  UnsignedByteType,
  WebGLRenderTarget,
  type Camera,
  type MeshStandardMaterial,
  type Object3D,
  type WebGLRenderer,
} from 'three'
import type { ScreenBox } from '../store/magic.ts'

/** CSS px: the edge all round, and how far below the hard shadow sits (the .cut filter's numbers). */
const EDGE = 2
const DROP = 5
/** room around a character's box for the edge, the shadow and anything its box misses (staff tip, wing tips) */
const MARGIN = 28

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`
const FRAG = /* glsl */ `
  uniform sampler2D tMap;
  uniform vec2 uPx;
  uniform vec3 uInk;
  varying vec2 vUv;
  const int TAPS = 12;
  void main() {
    vec4 c = texture2D(tMap, vUv);
    vec2 up = vec2(0.0, ${DROP.toFixed(1)}) * uPx;
    float edge = c.a;
    float drop = texture2D(tMap, vUv + up).a;
    for (int i = 0; i < TAPS; i++) {
      float a = 6.2831853 * float(i) / float(TAPS);
      vec2 o = vec2(cos(a), sin(a)) * ${EDGE.toFixed(1)} * uPx;
      edge = max(edge, texture2D(tMap, vUv + o).a);
      drop = max(drop, texture2D(tMap, vUv + up + o).a);
    }
    float alpha = max(edge, drop);
    if (alpha < 0.004) discard;
    // the target holds premultiplied colour: back to straight colour, then ink wherever the character is not
    vec3 rgb = c.a > 0.0 ? c.rgb / c.a : vec3(0.0);
    gl_FragColor = vec4(mix(uInk, rgb, c.a), alpha);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= gl_FragColor.a;
  }
`

export class DieCut {
  /** the offscreen picture of the characters (the rig compiles their shaders against it) */
  readonly target: WebGLRenderTarget
  private readonly material: ShaderMaterial
  private readonly quad: Mesh
  private readonly scene = new Scene()
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly clear = new Color()
  private width = 0
  private height = 0
  private ratio = 0

  /** `ink` is the palette's ink (src/styles.css --color-ink); `samples` is the target's MSAA. */
  constructor(ink: string, samples: number) {
    // 8 bits with the sRGB transfer: the precision sits where the eye needs it, and every device supports it
    this.target = new WebGLRenderTarget(1, 1, {
      samples,
      type: UnsignedByteType,
      colorSpace: SRGBColorSpace,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: false,
      depthBuffer: true,
      stencilBuffer: false,
    })
    this.material = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { tMap: { value: this.target.texture }, uPx: { value: [1, 1] }, uInk: { value: new Color(ink) } },
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
    // one triangle that covers the screen
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.quad = new Mesh(geometry, this.material)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  /**
   * Draws layer 0 of `scene` (the characters) as stickers. `boxes` are the characters' screen boxes in CSS px;
   * with none on screen nothing is drawn. Returns the draw calls it used.
   */
  render(gl: WebGLRenderer, scene: Scene, camera: Camera, boxes: ScreenBox[], width: number, height: number): number {
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const b of boxes) {
      if (b.w <= 0 || b.h <= 0) continue
      x0 = Math.min(x0, b.x - MARGIN)
      y0 = Math.min(y0, b.y - MARGIN)
      x1 = Math.max(x1, b.x + b.w + MARGIN)
      y1 = Math.max(y1, b.y + b.h + MARGIN)
    }
    x0 = Math.max(0, Math.floor(x0))
    y0 = Math.max(0, Math.floor(y0))
    x1 = Math.min(width, Math.ceil(x1))
    y1 = Math.min(height, Math.ceil(y1))
    if (!(x1 > x0 && y1 > y0)) return 0

    const ratio = gl.getPixelRatio()
    if (width !== this.width || height !== this.height || ratio !== this.ratio) {
      this.width = width
      this.height = height
      this.ratio = ratio
      this.target.setSize(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)))
      ;(this.material.uniforms.uPx!.value as number[]) = [1 / width, 1 / height]
    }

    let calls = 0
    const alpha = gl.getClearAlpha()
    gl.getClearColor(this.clear)
    camera.layers.set(0)
    gl.setRenderTarget(this.target)
    gl.setClearColor(0x000000, 0)
    gl.clear(true, true, false)
    gl.render(scene, camera)
    calls += gl.info.render.calls
    gl.setRenderTarget(null)
    gl.setClearColor(this.clear, alpha)
    gl.setViewport(0, 0, width, height)
    gl.setScissor(x0, height - y1, x1 - x0, y1 - y0)
    gl.setScissorTest(true)
    gl.render(this.scene, this.camera)
    calls += gl.info.render.calls
    gl.setScissorTest(false)
    return calls
  }

  /** The edge and shadow colour (a change of theme). */
  setInk(ink: string): void {
    ;(this.material.uniforms.uInk!.value as Color).set(ink)
  }

  dispose(): void {
    this.target.dispose()
    this.material.dispose()
    this.quad.geometry.dispose()
  }
}

/** How far a surface has turned from the viewer (0 facing, 1 edge on) where the ink starts, and where it is full. */
const RIM = [0.62, 0.72] as const
/** 0 or 1, shared by every material inkRim() has touched: a rig that runs the die-cut pass turns the rim off. */
const rimOn = { value: 0 }
/** The rim's colour, shared the same way: one set() recolours every character (a change of theme). */
const rimInk = new Color()
export const setRimInk = (ink: string): void => {
  rimInk.set(ink)
}
export const setInkRim = (on: boolean): void => {
  rimOn.value = on ? 1 : 0
}

/**
 * The ink edge without a screen pass, for phones and the low tier: where a character's surface turns away from
 * the viewer (its silhouette) its own shader draws it in ink. No extra draw call and no render target. The edge
 * is thinner on small parts and the hard shadow under the sticker is left out; white clay still reads on white.
 */
export function inkRim(root: Object3D, ink: string): void {
  rimInk.set(ink)
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const material = m as MeshStandardMaterial
      if (!material.isMeshStandardMaterial || material.userData.inkRim) continue
      material.userData.inkRim = true
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uInk = { value: rimInk }
        shader.uniforms.uInkRim = rimOn
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uInk;\nuniform float uInkRim;')
          .replace(
            '#include <opaque_fragment>',
            `#include <opaque_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uInk, uInkRim * smoothstep(${RIM[0].toFixed(2)}, ${RIM[1].toFixed(2)}, 1.0 - saturate(dot(normal, geometryViewDir))));`,
          )
      }
      material.customProgramCacheKey = () => 'ink-rim'
      material.needsUpdate = true
    }
  })
}
