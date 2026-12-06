/**
 * AssetLoader: GLTFLoader + MeshoptDecoder, one cached promise per URL (lazy chunk with three.js).
 * - One instance per model: the dragon is loaded once and never cloned or reloaded between sections.
 * - The wizard is requested only for the intro; `release()` drops it and frees its GPU memory afterwards.
 * - Clay materials are kept matte here (roughness 0.62 or more, soft specular), so the characters read as clay,
 *   not plastic, whatever the export settings were (STYLE_GUIDE: roughness 0.65 to 0.85, specular about 0.3).
 */
import type { AnimationClip, Material, Mesh, Object3D, Skeleton, SkinnedMesh, Texture } from 'three'
import { MeshPhysicalMaterial, MeshStandardMaterial } from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

export interface LoadedModel {
  scene: Object3D
  animations: AnimationClip[]
}

let loader: GLTFLoader | null = null
const cache = new Map<string, Promise<LoadedModel>>()

function getLoader(): GLTFLoader {
  if (!loader) {
    loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
  }
  return loader
}

/** Materials whose name says they are not clay keep their authored finish (eyes, eye shine, the orb). */
const GLOSSY = /eye|shine|highlight|orb|glow|ice/i

function matte(material: Material): void {
  if (GLOSSY.test(material.name)) return
  if (material instanceof MeshStandardMaterial) {
    material.roughness = Math.max(material.roughness, 0.62)
    material.metalness = 0
    if (material instanceof MeshPhysicalMaterial) material.specularIntensity = Math.min(material.specularIntensity, 0.45)
  }
}

function prepare(gltf: GLTF): LoadedModel {
  gltf.scene.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    // skinned characters move across the whole screen; their bind-pose bounds would cull them wrongly
    mesh.frustumCulled = false
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    materials.forEach(matte)
  })
  return { scene: gltf.scene, animations: gltf.animations }
}

/** Loads (once) and returns the model. Rejects on a network or parse error: callers fall back. */
export function loadModel(url: string, timeoutMs = 20000): Promise<LoadedModel> {
  let pending = cache.get(url)
  if (!pending) {
    pending = new Promise<LoadedModel>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`timed out loading ${url}`))
      }, timeoutMs)
      getLoader().load(
        url,
        (gltf) => {
          clearTimeout(timer)
          resolve(prepare(gltf))
        },
        undefined,
        (err) => {
          clearTimeout(timer)
          reject(err instanceof Error ? err : new Error(String(err)))
        },
      )
    })
    // a failed load may be retried later (Replay), so it does not stay cached
    pending.catch(() => {
      cache.delete(url)
    })
    cache.set(url, pending)
  }
  return pending
}

/** Frees a model's geometries, materials, textures and skeletons, and forgets it (the wizard after the intro). */
export function release(url: string, model: LoadedModel | null): void {
  cache.delete(url)
  if (model) disposeObject(model.scene)
}

export function disposeObject(root: Object3D): void {
  const textures = new Set<Texture>()
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    mesh.geometry.dispose()
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const m of materials) {
      for (const value of Object.values(m)) if (value && typeof value === 'object' && (value as Texture).isTexture) textures.add(value as Texture)
      m.dispose()
    }
  })
  for (const t of textures) t.dispose()
  disposeSkeletons(root)
}

/**
 * Frees the bone texture of every skeleton under `root`, each once. Geometry and materials are left alone, so it is
 * safe on a SkeletonUtils clone that shares them with the original.
 */
export function disposeSkeletons(root: Object3D): void {
  const skeletons = new Set<Skeleton>()
  root.traverse((o) => {
    const mesh = o as SkinnedMesh
    if (mesh.isSkinnedMesh) skeletons.add(mesh.skeleton)
  })
  for (const s of skeletons) s.dispose()
}
