/**
 * A soft contact shadow: a dark, blurred ellipse under a character's feet, facing the camera (the characters
 * are tilted toward the orthographic camera, so a floor plane would be seen edge-on). Cheap, soft and the same
 * on every tier; no shadow maps.
 */
import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'

function texture(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 32
  const ctx = c.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(64, 16, 0, 64, 16, 64)
    g.addColorStop(0, 'rgba(23,35,61,0.30)')
    g.addColorStop(0.45, 'rgba(23,35,61,0.13)')
    g.addColorStop(1, 'rgba(23,35,61,0)')
    ctx.fillStyle = g
    ctx.setTransform(1, 0, 0, 0.25, 0, 12)
    ctx.fillRect(0, -64, 128, 128)
  }
  return new CanvasTexture(c)
}

/** A shadow `width` x `height` model metres, slightly behind the feet so the front paws overlap it. */
export function createContactShadow(width: number, height: number): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const material = new MeshBasicMaterial({ map: texture(), transparent: true, depthWrite: false, opacity: 1 })
  const mesh = new Mesh(new PlaneGeometry(width, height), material)
  mesh.position.set(0, 0.01, -0.06)
  mesh.renderOrder = -1
  return mesh
}

export function disposeContactShadow(mesh: Mesh<PlaneGeometry, MeshBasicMaterial>): void {
  mesh.removeFromParent()
  mesh.geometry.dispose()
  mesh.material.map?.dispose()
  mesh.material.dispose()
}
