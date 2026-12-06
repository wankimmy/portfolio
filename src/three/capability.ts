/** Whether this visit should load the WebGL canvas at all. Main chunk, no three.js. */

interface NetworkInformationLike {
  saveData?: boolean
}

export function savesData(): boolean {
  const nav = navigator as Navigator & { connection?: NetworkInformationLike }
  if (nav.connection?.saveData) return true
  return window.matchMedia('(prefers-reduced-data: reduce)').matches
}

export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

export const canUse3D = (): boolean => !savesData() && hasWebGL()
