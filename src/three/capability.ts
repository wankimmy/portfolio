/** Whether this visit should load the WebGL canvas at all. Main chunk, no three.js. */

interface NetworkInformationLike {
  saveData?: boolean
}

export function savesData(): boolean {
  const nav = navigator as Navigator & { connection?: NetworkInformationLike }
  if (nav.connection?.saveData) return true
  return window.matchMedia('(prefers-reduced-data: reduce)').matches
}

let webgl: boolean | null = null

/** Probed once a page (the probe makes a context): the answer does not change while the page is open. */
export function hasWebGL(): boolean {
  if (webgl !== null) return webgl
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    webgl = gl !== null
  } catch {
    webgl = false
  }
  return webgl
}

export const canUse3D = (): boolean => !savesData() && hasWebGL()
