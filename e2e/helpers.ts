/** Shared Playwright helpers for the magic layer specs. */
import type { Page } from '@playwright/test'

interface Gpu {
  buffers: number
  textures: number
  madeBuffers: number
}

/**
 * Counts the GPU buffers and textures the page creates and the buffers and textures freed by a three.js dispose() call: geometry.dispose()
 * and texture.dispose() dispatch a 'dispose' event that the renderer answers with deleteBuffer / deleteTexture. Frees
 * from the renderer's own teardown (WebGLRenderer.dispose after a lost context) do not pass through dispatchEvent and
 * are not counted, so the count shows what the page's code released itself. Read it with readFreed().
 */
export async function countGpuFrees(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Del = (this: WebGLRenderingContext, o: unknown) => void
    type Make = (this: WebGLRenderingContext) => unknown
    const w = window as unknown as { __freed: Gpu }
    w.__freed = { buffers: 0, textures: 0, madeBuffers: 0 }
    const byDispose = (): boolean => (new Error().stack ?? '').includes('dispatchEvent')
    for (const ctor of [WebGLRenderingContext, WebGL2RenderingContext]) {
      const proto = ctor.prototype as unknown as { deleteBuffer: Del; deleteTexture: Del; createBuffer: Make }
      const newBuffer = proto.createBuffer
      proto.createBuffer = function (this: WebGLRenderingContext) {
        w.__freed.madeBuffers++
        return newBuffer.call(this)
      }
      const delBuffer = proto.deleteBuffer
      const delTexture = proto.deleteTexture
      proto.deleteBuffer = function (this: WebGLRenderingContext, o: unknown) {
        if (byDispose()) w.__freed.buffers++
        delBuffer.call(this, o)
      }
      proto.deleteTexture = function (this: WebGLRenderingContext, o: unknown) {
        if (byDispose()) w.__freed.textures++
        delTexture.call(this, o)
      }
    }
  })
}

export const readFreed = (page: Page): Promise<Gpu> =>
  page.evaluate(() => ({ ...(window as unknown as { __freed: Gpu }).__freed }))

/** Makes WebGL unavailable before any page script runs (the no-WebGL fallback). */
export async function disableWebGL(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype as unknown as { getContext: (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => unknown }
    const orig = proto.getContext
    proto.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (/webgl/i.test(type)) return null
      return orig.call(this, type, ...rest)
    }
  })
}

/**
 * Whether Edge's accessibility tree exposes a node with this accessible name (not ignored: inert, aria-hidden and
 * aria-modal pruning all make a node ignored). Reads the real tree over CDP.
 */
export async function axExposed(page: Page, name: string): Promise<boolean> {
  const cdp = await page.context().newCDPSession(page)
  const { nodes } = (await cdp.send('Accessibility.getFullAXTree')) as { nodes: { ignored: boolean; name?: { value?: unknown } }[] }
  await cdp.detach()
  return nodes.some((n) => !n.ignored && n.name?.value === name)
}

/**
 * Counts skeleton bone textures: three.js keeps each skinned mesh's bone matrices in an RGBA32F texture
 * (Skeleton.boneTexture), allocated with texStorage2D or texImage2D. Read it with readBones().
 */
export async function countBoneTextures(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Gl = WebGL2RenderingContext
    const w = window as unknown as { __bones: { made: number; freed: number } }
    w.__bones = { made: 0, freed: 0 }
    const RGBA32F = 0x8814
    const bones = new WeakSet<object>()
    const bound = new WeakMap<object, unknown>()
    const proto = WebGL2RenderingContext.prototype as unknown as {
      bindTexture: (this: Gl, target: number, t: unknown) => void
      texStorage2D: (this: Gl, target: number, levels: number, format: number, w: number, h: number) => void
      texImage2D: (this: Gl, ...args: unknown[]) => void
      deleteTexture: (this: Gl, t: unknown) => void
    }
    const bind = proto.bindTexture
    const storage = proto.texStorage2D
    const image = proto.texImage2D
    const del = proto.deleteTexture
    const mark = (gl: Gl, format: unknown): void => {
      const t = bound.get(gl)
      if (format === RGBA32F && t && typeof t === 'object' && !bones.has(t)) {
        bones.add(t)
        w.__bones.made++
      }
    }
    proto.bindTexture = function (this: Gl, target: number, t: unknown) {
      if (target === this.TEXTURE_2D) bound.set(this, t)
      bind.call(this, target, t)
    }
    proto.texStorage2D = function (this: Gl, target: number, levels: number, format: number, width: number, height: number) {
      mark(this, format)
      storage.call(this, target, levels, format, width, height)
    }
    proto.texImage2D = function (this: Gl, ...args: unknown[]) {
      mark(this, args[2])
      image.apply(this, args)
    }
    proto.deleteTexture = function (this: Gl, t: unknown) {
      if (t && typeof t === 'object' && bones.has(t)) {
        bones.delete(t)
        w.__bones.freed++
      }
      del.call(this, t)
    }
  })
}

export const readBones = (page: Page): Promise<{ made: number; freed: number }> =>
  page.evaluate(() => ({ ...(window as unknown as { __bones: { made: number; freed: number } }).__bones }))
