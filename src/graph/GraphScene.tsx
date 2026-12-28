/**
 * The Knowledge Universe in 3D. Runs inside a Drei <View> of the persistent canvas, so it owns a camera and
 * controls but never a canvas or a render loop of its own: it asks for frames (invalidate) only while
 * something moves (camera flight, damping, physics, auto-rotate, reveal), and stops otherwise.
 *
 * - Nodes: soft clay spheres (topics, concepts) and faceted ice crystals (projects, experience); one shared
 *   geometry per shape and 4 shared materials per category (normal and faded, for each shape).
 * - Edges: thin GL lines; three shared materials (resting, highlighted, faded).
 * - Picking, labels and the tooltip are screen-space and DOM (see bridge.ts, GraphView.tsx).
 *
 * Lint: this file is an imperative render loop. It mutates three.js objects, the shared bridge and its own
 * render-time ref from callbacks and useFrame by design (that is how R3F scenes work), which the React
 * Compiler rule react-hooks/immutability cannot model. React state is never mutated.
 */
/* eslint-disable react-hooks/immutability */
import { PerspectiveCamera } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import R3fForceGraph, { type GraphMethods } from 'r3f-forcegraph'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CATEGORIES, type CategoryId } from '../knowledge/schema.ts'
import type { Bridge } from './bridge.ts'
import { framePortrait } from './framing.ts'
import { applyForces, hash01, type LayoutNode } from './forces.ts'
import { labelBudget, placeLabels, type LabelCandidate } from './labels.ts'
import { linkEnds, type GLink, type GNode, type GraphModel } from './model.ts'
import { currentTheme, useTheme } from '../store/theme.ts'
import { GRAPH_PALETTE, type GraphPalette } from './palette.ts'
import { isCategoryVisible } from './store.ts'
import { useGraph } from './state.ts'

const FOV = 40
/** How much of the camera's glide after a drag is left after one frame at 60 frames a second (OrbitControls damping). */
const DAMPING = 0.09
const FLIGHT_MS = 900
const VIEW_DIR = new THREE.Vector3(0.28, 0.32, 1).normalize()
const LABEL_H = 24
const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeOut = (t: number): number => 1 - (1 - t) ** 3

interface Materials {
  clay: Record<CategoryId, [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial]>
  crystal: Record<CategoryId, [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial]>
  bubble: Record<CategoryId, THREE.MeshStandardMaterial>
  edge: THREE.LineBasicMaterial
  edgeOn: THREE.LineBasicMaterial
  edgeOff: THREE.LineBasicMaterial
  ring: THREE.MeshBasicMaterial
  cursor: THREE.MeshBasicMaterial
  sphere: THREE.SphereGeometry
  gem: THREE.OctahedronGeometry
  ringGeo: THREE.RingGeometry
}

const FADED = 0.15
const EDGE_OPACITY = 0.2

/**
 * Paints the shared materials in one theme's colours (src/graph/palette.ts). The materials stay the same objects,
 * so a change of theme at run time recolours every node and edge without building anything again.
 */
function paintMaterials(mats: Materials, palette: GraphPalette): void {
  for (const { id } of CATEGORIES) {
    const color = new THREE.Color(palette.category[id])
    const ice = color.clone().lerp(new THREE.Color('#ffffff'), 0.18)
    for (const m of mats.clay[id]) m.color.copy(color)
    for (const m of mats.crystal[id]) {
      m.color.copy(ice)
      m.emissive.copy(color)
    }
    mats.bubble[id].color.copy(color)
  }
  for (const m of [mats.edge, mats.edgeOff, mats.cursor]) m.color.set(palette.edge)
  for (const m of [mats.edgeOn, mats.ring]) m.color.set(palette.accent)
}

function createMaterials(palette: GraphPalette): Materials {
  const clay = {} as Materials['clay']
  const crystal = {} as Materials['crystal']
  const bubble = {} as Materials['bubble']
  for (const { id } of CATEGORIES) {
    const color = new THREE.Color(palette.category[id])
    const make = (faded: boolean) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, transparent: faded, opacity: faded ? FADED : 1, depthWrite: !faded })
    clay[id] = [make(false), make(true)]
    const ice = color.clone().lerp(new THREE.Color('#ffffff'), 0.18)
    const gem = (faded: boolean) =>
      new THREE.MeshStandardMaterial({
        color: ice,
        roughness: 0.22,
        metalness: 0.08,
        flatShading: true,
        emissive: color,
        emissiveIntensity: 0.12,
        transparent: faded,
        opacity: faded ? FADED : 1,
        depthWrite: !faded,
      })
    crystal[id] = [gem(false), gem(true)]
    bubble[id] = new THREE.MeshStandardMaterial({ color, roughness: 0.9, transparent: true, opacity: 0.55, depthWrite: false })
  }
  const edgeColor = new THREE.Color(palette.edge)
  return {
    clay,
    crystal,
    bubble,
    edge: new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: EDGE_OPACITY, depthWrite: false }),
    edgeOn: new THREE.LineBasicMaterial({ color: new THREE.Color(palette.accent), transparent: true, opacity: 0.85, depthWrite: false }),
    edgeOff: new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: EDGE_OPACITY * FADED, depthWrite: false }),
    ring: new THREE.MeshBasicMaterial({ color: new THREE.Color(palette.accent), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    cursor: new THREE.MeshBasicMaterial({ color: new THREE.Color(palette.edge), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    sphere: new THREE.SphereGeometry(1, 28, 18),
    gem: new THREE.OctahedronGeometry(1, 0),
    ringGeo: new THREE.RingGeometry(1.45, 1.62, 56),
  }
}

/** Canvas 2D text measurement for label boxes (no DOM layout reads per frame). */
function labelWidth(cache: Map<string, number>, text: string): number {
  const hit = cache.get(text)
  if (hit !== undefined) return hit
  const ctx = document.createElement('canvas').getContext('2d')
  let w = text.length * 7
  if (ctx) {
    ctx.font = '500 13px Geist, "Geist Fallback", sans-serif'
    w = ctx.measureText(text).width
  }
  const box = Math.ceil(w) + 30 // padding and the category dot
  cache.set(text, box)
  return box
}

type LinkWithObj = GLink & { __lineObj?: THREE.Line }

export interface GraphSceneProps {
  model: GraphModel
  bridge: Bridge
  reduced: boolean
  onReady: () => void
}

export function GraphScene({ model, bridge, reduced, onReady }: GraphSceneProps) {
  const fg = useRef<GraphMethods | undefined>(undefined)
  const camRef = useRef<THREE.PerspectiveCamera>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const fogRef = useRef<THREE.Fog>(null)
  const cursorRef = useRef<THREE.Mesh>(null)
  const bubbleRefs = useRef(new Map<CategoryId, THREE.Mesh>())
  const invalidate = useThree((s) => s.invalidate)
  const gl = useThree((s) => s.gl)
  const collapsed = useGraph((s) => s.collapsed)
  const [alphaTarget, setAlphaTarget] = useState(0)
  // the theme the scene was built in (a stored "dark" is on <html> before React runs); later changes repaint it
  const [built] = useState(() => GRAPH_PALETTE[currentTheme()])
  const [mats] = useState(() => createMaterials(built))
  const theme = useTheme()
  const palette = GRAPH_PALETTE[theme]
  const paletteRef = useRef(palette)
  const objects = useRef(new Map<string, THREE.Mesh>())

  // everything the frame loop mutates, kept out of React
  const rt = useRef({
    controls: null as OrbitControls | null,
    engine: false,
    digestAt: 0,
    ready: false,
    reveal: reduced ? 1 : 0,
    revealFrom: 0,
    flight: null as null | { t0: number; dur: number; p0: THREE.Vector3; p1: THREE.Vector3; t0v: THREE.Vector3; t1v: THREE.Vector3 },
    overview: { distance: 320, center: new THREE.Vector3(), dir: VIEW_DIR },
    pausedUntil: 0,
    interacted: false,
    drag: null as null | { node: GNode; moved: boolean },
    widths: new Map<string, number>(),
  })

  // pinned at the precomputed layout until the first drag: first paint cannot jump
  const graphData = useMemo(() => {
    if (model.precomputed) for (const n of model.nodes) Object.assign(n, { fx: n.x, fy: n.y, fz: n.z })
    return { nodes: model.nodes, links: model.links }
  }, [model])

  const nodeObject = useMemo(
    () => (raw: object) => {
      const n = raw as GNode
      const mesh = new THREE.Mesh(n.crystal ? mats.gem : mats.sphere, (n.crystal ? mats.crystal : mats.clay)[n.category][0])
      if (n.crystal) mesh.rotation.set(hash01(n.id, 4) * 0.5, hash01(n.id, 5) * Math.PI, hash01(n.id, 6) * 0.4)
      mesh.userData.node = n
      objects.current.set(n.id, mesh)
      return mesh
    },
    [mats],
  )

  // ---- visuals: materials, visibility, highlight -------------------------------------------------------
  const applyVisuals = (): void => {
    const s = useGraph.getState()
    const focus = s.selectedId ?? s.hoveredId
    const related = new Set<string>(focus ? [focus, ...(model.neighbours.get(focus) ?? [])] : [])
    if (s.selectedId && s.hoveredId) related.add(s.hoveredId)
    const fading = s.selectedId !== null
    const hidden = (n: GNode): boolean => !isCategoryVisible(s, n.category) || s.collapsed.includes(n.category)
    for (const n of model.nodes) {
      const mesh = objects.current.get(n.id)
      if (!mesh) continue
      mesh.visible = !hidden(n)
      const faded = fading && !related.has(n.id)
      mesh.material = (n.crystal ? mats.crystal : mats.clay)[n.category][faded ? 1 : 0]
    }
    for (const l of model.links as LinkWithObj[]) {
      const line = l.__lineObj
      if (!line) continue
      const [a, b] = linkEnds(l)
      const na = model.byId.get(a)
      const nb = model.byId.get(b)
      line.visible = !!na && !!nb && !hidden(na) && !hidden(nb)
      const on = focus !== null && (a === focus || b === focus)
      line.material = on ? mats.edgeOn : fading ? mats.edgeOff : mats.edge
    }
  }

  const nodeScale = (n: GNode, t: number): number => {
    const s = useGraph.getState()
    const delay = hash01(n.id, 7) * 0.45
    const grow = reduced ? 1 : easeOut(Math.min(1, Math.max(0, (t - delay) / 0.55)))
    const boost = s.selectedId === n.id ? 1.3 : s.hoveredId === n.id ? 1.16 : 1
    return n.radius * grow * boost
  }

  // ---- camera ------------------------------------------------------------------------------------------
  const fitDistance = (radius: number): number => {
    const cam = camRef.current
    const aspect = cam ? cam.aspect : 1.6
    const half = THREE.MathUtils.degToRad(FOV / 2)
    const horiz = Math.atan(Math.tan(half) * aspect)
    return (radius / Math.sin(Math.min(half, horiz))) * 1.04
  }

  /** The topics that are shown, where they stand now. */
  const cloud = (): THREE.Vector3[] => {
    const s = useGraph.getState()
    return model.nodes.filter((n) => isCategoryVisible(s, n.category)).map((n) => new THREE.Vector3(n.x, n.y, n.z))
  }

  /** Width over height of the stage. Its own box says it (the camera learns it a frame later). */
  const stageAspect = (): number => {
    const box = bridge.viewport?.getBoundingClientRect()
    return box && box.height > 0 ? box.width / box.height : (camRef.current?.aspect ?? 1.6)
  }

  const computeOverview = (): void => {
    const pts = cloud()
    if (pts.length === 0) return
    // A tall stage (a phone held upright): the wide, flat cloud seen from the front is a low band with an empty
    // band above it. It is seen from above instead, from the side where it covers the most of the stage, centred
    // on what it covers, and from far enough that every topic stays on the stage when it is turned (framing.ts).
    const aspect = stageAspect()
    if (aspect < 1) {
      const f = framePortrait(pts.map((p) => [p.x, p.y, p.z] as const), aspect, FOV)
      rt.current.overview = { distance: f.distance, center: new THREE.Vector3(...f.center), dir: new THREE.Vector3(...f.dir) }
      return
    }
    const sphere = new THREE.Sphere().setFromPoints(pts)
    // a bounding sphere over-estimates what a 3D cloud covers on screen: fit a bit tighter
    // (less so while the camera itself is still set for a tall view: unchanged from before the tall-stage framing)
    const tight = (camRef.current?.aspect ?? 1.6) < 1 ? 0.72 : 0.66
    rt.current.overview = { distance: fitDistance(sphere.radius * tight + 6), center: sphere.center, dir: VIEW_DIR }
  }

  const fly = (pos: THREE.Vector3, target: THREE.Vector3, instant = reduced): void => {
    const cam = camRef.current
    const controls = rt.current.controls
    if (!cam || !controls) return
    if (instant) {
      rt.current.flight = null
      cam.position.copy(pos)
      controls.target.copy(target)
      controls.update()
    } else {
      rt.current.flight = { t0: performance.now(), dur: FLIGHT_MS, p0: cam.position.clone(), p1: pos.clone(), t0v: controls.target.clone(), t1v: target.clone() }
    }
    invalidate()
  }

  const currentDir = (): THREE.Vector3 => {
    const cam = camRef.current
    const controls = rt.current.controls
    if (!cam || !controls) return VIEW_DIR.clone()
    const d = cam.position.clone().sub(controls.target)
    return d.lengthSq() > 1e-6 ? d.normalize() : VIEW_DIR.clone()
  }

  const flyOverview = (instant?: boolean): void => {
    computeOverview()
    const { distance, center, dir } = rt.current.overview
    fly(center.clone().add(dir.clone().multiplyScalar(distance)), center, instant)
  }

  /** Frames a node and its neighbours from the current direction (no reset of the view). */
  const frameNode = (id: string, instant?: boolean): void => {
    const node = model.byId.get(id)
    const cam = camRef.current
    if (!node || !cam) return
    const s = useGraph.getState()
    const ids = [id, ...(model.neighbours.get(id) ?? [])].filter((x) => {
      const n = model.byId.get(x)
      return n && isCategoryVisible(s, n.category)
    })
    const pts = ids.map((x) => {
      const n = model.byId.get(x) as GNode
      return new THREE.Vector3(n.x, n.y, n.z)
    })
    const sphere = new THREE.Sphere().setFromPoints(pts)
    // keep the chosen node near the middle: centre between it and its neighbourhood
    const center = sphere.center.clone().lerp(new THREE.Vector3(node.x, node.y, node.z), 0.5)
    const radius = Math.max(sphere.radius + node.radius * 2, 26)
    const distance = Math.min(fitDistance(radius) * 1.08, rt.current.overview.distance)
    const dir = currentDir()
    const target = center.clone()
    // on phones the bottom sheet covers the lower part of the stage: lift the node into the visible part
    if (bridge.coarse && window.innerWidth < 1024) {
      const up = cam.up.clone().applyQuaternion(cam.quaternion).normalize()
      const worldH = 2 * distance * Math.tan(THREE.MathUtils.degToRad(FOV / 2))
      target.addScaledVector(up, -worldH * 0.2)
    }
    fly(target.clone().add(dir.multiplyScalar(distance)), target, instant)
  }

  /**
   * The stage changed shape (a phone turned on its side, a narrow window resized): the camera is fitted to the
   * new shape at once. An open topic keeps its framing from where the camera looks; else the overview.
   */
  const reframe = (): void => {
    const sel = useGraph.getState().selectedId
    if (!sel) {
      flyOverview(true)
      return
    }
    computeOverview()
    frameNode(sel, true)
  }

  const dolly = (factor: number): void => {
    const cam = camRef.current
    const controls = rt.current.controls
    if (!cam || !controls) return
    const offset = cam.position.clone().sub(controls.target)
    const len = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance)
    fly(controls.target.clone().add(offset.setLength(len)), controls.target.clone())
  }

  // ---- controls ------------------------------------------------------------------------------------------
  useEffect(() => {
    const cam = camRef.current
    const el = bridge.viewport
    if (!cam || !el) return
    const r = rt.current
    const controls = new OrbitControls(cam, el)
    controls.enableDamping = true
    controls.dampingFactor = DAMPING
    controls.rotateSpeed = 0.7
    controls.zoomSpeed = 0.8
    controls.minDistance = 22
    controls.autoRotateSpeed = 0.45
    // the wheel is the page's, always (also while a drag is held): the camera zooms from the keyboard only (dolly)
    controls.enableZoom = false
    // a finger moving up or down scrolls the page, two fingers zoom it; sideways it turns the graph (bridge.turn)
    el.style.touchAction = 'pan-y pinch-zoom'
    // the controls write an inline cursor: auto on connect and dispose, which would hide the wand
    el.style.cursor = ''
    r.controls = controls
    const onChange = (): void => {
      invalidate()
    }
    const onStart = (): void => {
      r.flight = null
      bridge.interact()
    }
    controls.addEventListener('change', onChange)
    controls.addEventListener('start', onStart)

    // touch never drives the controls: up and down it belongs to the page (scroll), sideways it turns the graph
    // by bridge.turn (the controls would need touch-action: none, which traps the page)
    const onDownCapture = (e: PointerEvent): void => {
      bridge.interact()
      if (e.pointerType === 'touch') controls.enabled = false
    }
    const onUp = (): void => {
      if (!r.drag) controls.enabled = true
    }
    el.addEventListener('pointerdown', onDownCapture, true)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)

    return () => {
      el.removeEventListener('pointerdown', onDownCapture, true)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      controls.removeEventListener('change', onChange)
      controls.removeEventListener('start', onStart)
      controls.dispose()
      el.style.touchAction = ''
      el.style.cursor = ''
      r.controls = null
    }
    // the viewport element and camera are fixed for the life of the scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- bridge: interaction hooks the DOM side calls ---------------------------------------------------
  useEffect(() => {
    const plane = new THREE.Plane()
    const ray = new THREE.Raycaster()
    const hit = new THREE.Vector3()
    const ndc = new THREE.Vector2()
    bridge.invalidate = invalidate
    bridge.interact = () => {
      rt.current.pausedUntil = performance.now() + 7000
      rt.current.interacted = true
    }
    bridge.dragStart = (id) => {
      const node = model.byId.get(id)
      const cam = camRef.current
      if (!node || !cam) return
      rt.current.drag = { node, moved: false }
      if (rt.current.controls) rt.current.controls.enabled = false
      const normal = cam.getWorldDirection(new THREE.Vector3()).negate()
      plane.setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(node.x, node.y, node.z))
    }
    bridge.dragMove = (cx, cy) => {
      const drag = rt.current.drag
      const cam = camRef.current
      const el = bridge.viewport
      if (!drag || !cam || !el) return
      const r = el.getBoundingClientRect()
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(ndc, cam)
      if (!ray.ray.intersectPlane(plane, hit)) return
      if (!drag.moved) {
        drag.moved = true
        // the first drag frees the precomputed layout so neighbours can follow
        for (const n of model.nodes) if (n !== drag.node) Object.assign(n, { fx: undefined, fy: undefined, fz: undefined })
        setAlphaTarget(0.22)
      }
      Object.assign(drag.node, { fx: hit.x, fy: hit.y, fz: hit.z })
      fg.current?.resetCountdown()
      rt.current.engine = true
      invalidate()
    }
    bridge.turn = (dx) => {
      const cam = camRef.current
      const controls = rt.current.controls
      const el = bridge.viewport
      if (!cam || !controls || !el || dx === 0) return
      rt.current.flight = null
      // the angle a mouse drag of the same length turns it (OrbitControls: a full turn per viewport height)
      const angle = ((-2 * Math.PI * dx) / Math.max(1, el.clientHeight)) * controls.rotateSpeed
      cam.position.sub(controls.target).applyAxisAngle(cam.up, angle).add(controls.target)
      controls.update()
      invalidate()
    }
    bridge.dragEnd = () => {
      const drag = rt.current.drag
      rt.current.drag = null
      if (rt.current.controls) rt.current.controls.enabled = true
      if (!drag) return
      if (drag.moved) {
        Object.assign(drag.node, { fx: undefined, fy: undefined, fz: undefined })
        setAlphaTarget(0)
        fg.current?.resetCountdown()
        rt.current.engine = true
        invalidate()
      }
    }
  }, [bridge, model, invalidate])

  // ---- forces --------------------------------------------------------------------------------------------
  useEffect(() => {
    const api = fg.current
    if (!api) return
    applyForces(
      {
        force: (name, f) => (f === undefined ? api.d3Force(name) : api.d3Force(name, f as never)),
      },
      model.nodes.length,
      (n: LayoutNode) => n.category,
    )
  }, [model])

  // ---- store: highlight and camera commands -----------------------------------------------------------
  useEffect(() => {
    return useGraph.subscribe((s, prev) => {
      if (
        s.selectedId !== prev.selectedId ||
        s.hoveredId !== prev.hoveredId ||
        s.filter !== prev.filter ||
        s.collapsed !== prev.collapsed ||
        s.cursorId !== prev.cursorId ||
        s.autoRotate !== prev.autoRotate
      ) {
        applyVisuals()
        invalidate()
      }
      if (s.command.seq !== prev.command.seq && rt.current.ready) {
        bridge.interact()
        if (s.command.kind === 'reset') flyOverview()
        else if (s.command.kind === 'zoomIn') dolly(0.72)
        else if (s.command.kind === 'zoomOut') dolly(1.38)
        else if (s.selectedId) frameNode(s.selectedId)
      }
      if (s.filter !== prev.filter && !s.selectedId && rt.current.ready) flyOverview()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model])

  // a change of theme at run time: the same materials, fog and labels in the other palette, and one new frame
  useEffect(() => {
    paletteRef.current = palette
    paintMaterials(mats, palette)
    fogRef.current?.color.set(palette.ground)
    // every label takes its dot's colour again on the next frame
    for (const el of bridge.labels) delete el.dataset.node
    invalidate()
  }, [palette, mats, bridge, invalidate])

  useEffect(() => () => {
    for (const group of [mats.clay, mats.crystal]) for (const pair of Object.values(group)) for (const m of pair) m.dispose()
    for (const m of Object.values(mats.bubble)) m.dispose()
    for (const m of [mats.edge, mats.edgeOn, mats.edgeOff, mats.ring, mats.cursor]) m.dispose()
    mats.sphere.dispose()
    mats.gem.dispose()
    mats.ringGeo.dispose()
  }, [mats])

  const onFinishUpdate = (): void => {
    rt.current.engine = true
    rt.current.digestAt = performance.now()
    bridge.perf.stableMs = null
    bridge.perf.nodes = model.nodes.length
    bridge.perf.links = model.links.length
    applyVisuals()
    invalidate()
  }

  const onEngineStop = (): void => {
    rt.current.engine = false
    if (bridge.perf.stableMs === null) bridge.perf.stableMs = performance.now() - rt.current.digestAt
    // a synthetic or unlaid-out graph settles at runtime: frame it once it has, unless the visitor moved
    if (!model.precomputed && !rt.current.interacted && !useGraph.getState().selectedId) flyOverview()
    invalidate()
  }

  const placeAndWriteLabels = (s: ReturnType<typeof useGraph.getState>, w: number, h: number): void => {
    const r = rt.current
    const pool = bridge.labels
    if (pool.length === 0) return
    const focus = s.selectedId ?? s.hoveredId
    const focusSet = new Set(focus ? model.neighbours.get(focus) ?? [] : [])
    const small = w < 640
    const cam = camRef.current
    const controls = r.controls
    const ratio = cam && controls ? cam.position.distanceTo(controls.target) / r.overview.distance : 1
    const cands: LabelCandidate[] = []
    const texts = new Map<string, string>()
    for (const [id, p] of bridge.screen) {
      const n = model.byId.get(id)
      if (!n) continue
      texts.set(id, n.label)
      const isFocus = id === s.selectedId || id === s.hoveredId || id === s.cursorId
      const near = focusSet.has(id)
      if (s.selectedId && !isFocus && !near) continue // faded nodes carry no label
      cands.push({
        id,
        x: p.x,
        y: p.y,
        w: labelWidth(r.widths, n.label),
        h: LABEL_H,
        r: p.r,
        pinned: isFocus || near,
        priority: (id === s.selectedId ? 1e6 : id === s.cursorId ? 9e5 : id === s.hoveredId ? 8e5 : near ? 5e5 : 0) + (n.crystal ? 1000 : 0) + n.degree * 10 + n.radius,
      })
    }
    for (const [c, p] of bridge.clusters) {
      const label = `${CATEGORIES.find((x) => x.id === c)?.label ?? c} · ${String(p.count)}`
      texts.set(`cluster:${c}`, label)
      cands.push({ id: `cluster:${c}`, x: p.x, y: p.y, w: labelWidth(r.widths, label), h: LABEL_H, r: p.r, pinned: true, priority: 2e6 })
    }
    const placed = r.reveal < 0.6 ? [] : placeLabels(cands, w, h, labelBudget(ratio, cands.length, small)).slice(0, pool.length)
    placed.forEach((p, i) => {
      const el = pool[i]
      if (!el) return
      const isCluster = p.id.startsWith('cluster:')
      const cat = (isCluster ? p.id.slice(8) : model.byId.get(p.id)?.category) as CategoryId | undefined
      if (el.dataset.node !== p.id) {
        el.dataset.node = p.id
        el.setAttribute('data-testid', `graph-label-${p.id}`)
        const text = el.querySelector('[data-text]')
        if (text) text.textContent = texts.get(p.id) ?? ''
        if (cat) el.style.setProperty('--dot', paletteRef.current.category[cat])
      }
      el.dataset.state = p.id === s.selectedId ? 'selected' : p.id === s.hoveredId || p.id === s.cursorId ? 'hover' : 'rest'
      const sp = isCluster ? bridge.clusters.get(cat as CategoryId) : bridge.screen.get(p.id)
      if (sp) {
        el.dataset.sx = String(Math.round(sp.x))
        el.dataset.sy = String(Math.round(sp.y))
      }
      el.style.transform = `translate(${String(Math.round(p.left))}px, ${String(Math.round(p.top))}px)`
      el.style.visibility = 'visible'
    })
    for (let i = placed.length; i < pool.length; i++) {
      const el = pool[i]
      if (el && el.style.visibility !== 'hidden') {
        el.style.visibility = 'hidden'
        el.dataset.node = ''
        el.removeAttribute('data-testid')
      }
    }
  }


  // ---- frame ---------------------------------------------------------------------------------------------
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame((state, delta) => {
    const r = rt.current
    const cam = camRef.current
    const controls = r.controls
    const el = bridge.viewport
    if (!cam || !controls || !el) return
    const now = performance.now()
    const s = useGraph.getState()

    bridge.perf.drawCalls = gl.info.render.calls
    bridge.perf.triangles = gl.info.render.triangles

    if (r.engine) fg.current?.tickFrame()

    if (!r.ready && objects.current.size > 0 && model.nodes.every((n) => n.x !== undefined)) {
      r.ready = true
      computeOverview()
      const sel = s.selectedId
      flyOverview(true)
      if (sel) frameNode(sel, true)
      onReady()
    }

    // reveal once the stage is on screen
    if (bridge.revealOk && r.reveal < 1) {
      if (r.revealFrom === 0) r.revealFrom = now
      r.reveal = Math.min(1, (now - r.revealFrom) / 1300)
    }
    const edgeK = easeOut(Math.min(1, Math.max(0, (r.reveal - 0.35) / 0.65)))
    mats.edge.opacity = EDGE_OPACITY * edgeK
    mats.edgeOn.opacity = 0.85 * edgeK
    mats.edgeOff.opacity = EDGE_OPACITY * FADED * edgeK

    // camera flight
    if (r.flight) {
      const t = Math.min(1, (now - r.flight.t0) / r.flight.dur)
      const e = easeInOut(t)
      cam.position.lerpVectors(r.flight.p0, r.flight.p1, e)
      controls.target.lerpVectors(r.flight.t0v, r.flight.t1v, e)
      if (t >= 1) r.flight = null
    }
    controls.maxDistance = r.overview.distance * 2.4
    const rotate = s.autoRotate && !reduced && !s.selectedId && !s.hoveredId && !r.drag && r.flight === null && now > r.pausedUntil && bridge.visible && !document.hidden && r.reveal >= 1
    controls.autoRotate = rotate
    // the glide after a drag is eased by the clock, not by the frame: it is as short at 8 frames a second as at 60
    // (per frame it took about 15 s there, and the canvas kept drawing all the while)
    controls.dampingFactor = 1 - (1 - DAMPING) ** (delta * 60)
    const moved = controls.update(delta)
    // depth: what is farther from the camera sinks softly into the page's white (never fully: the far side of
    // the whole graph keeps well over half its colour)
    const fog = fogRef.current
    if (fog) {
      const d = cam.position.distanceTo(controls.target)
      fog.near = Math.max(1, d - r.overview.distance * 0.1)
      fog.far = d + r.overview.distance * 1.6
    }

    // node scale (reveal, hover, selection)
    for (const n of model.nodes) {
      const mesh = objects.current.get(n.id)
      if (!mesh) continue
      // nodes that end up right in front of the lens (after a fly-in) shrink away instead of filling the view
      const near = cam.position.distanceTo(mesh.position)
      const k = nodeScale(n, r.reveal) * (near < 44 ? Math.max(0, (near - 16) / 28) : 1)
      if (n.crystal) mesh.scale.set(k * 0.78, k * 1.32, k * 0.78)
      else mesh.scale.setScalar(k)
    }

    // selection ring and keyboard cursor ring
    const ring = ringRef.current
    const sel = s.selectedId ? model.byId.get(s.selectedId) : undefined
    if (ring) {
      ring.visible = !!sel && r.reveal >= 1 && (objects.current.get(sel.id)?.visible ?? false)
      if (sel) {
        ring.position.set(sel.x, sel.y, sel.z)
        ring.quaternion.copy(cam.quaternion)
        ring.scale.setScalar(sel.radius * 1.3 * 1.08)
      }
    }
    const cursor = cursorRef.current
    const cur = s.cursorId && s.cursorId !== s.selectedId ? model.byId.get(s.cursorId) : undefined
    if (cursor) {
      cursor.visible = !!cur && (objects.current.get(cur.id)?.visible ?? false)
      if (cur) {
        cursor.position.set(cur.x, cur.y, cur.z)
        cursor.quaternion.copy(cam.quaternion)
        cursor.scale.setScalar(cur.radius * 1.12)
      }
    }

    // cluster bubbles at their members' centroid
    bridge.clusters.clear()
    const rect = el.getBoundingClientRect()
    const w = rect.width
    const h = rect.height
    if (w === 0 || h === 0) return
    if (Math.abs(cam.aspect - w / h) > 1e-3) {
      const was = cam.aspect
      cam.aspect = w / h
      cam.updateProjectionMatrix()
      // A stage that is, or was, taller than wide is fitted by its width, so its new shape needs a new fit.
      // Between two wide shapes the fit is by the height and holds as it is (the desktop panel opening beside
      // the graph only takes width, and must not cut the flight to the chosen topic short).
      if (r.ready && Math.min(was, cam.aspect) < 1) reframe()
    }
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    const toScreen = (x: number, y: number, z: number, radius: number) => {
      v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse)
      const depth = -v.z
      if (depth <= cam.near) return null
      v.set(x, y, z).project(cam)
      return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, r: (radius * h) / (2 * depth * tanHalf), depth }
    }
    for (const c of s.collapsed) {
      const members = model.nodes.filter((n) => n.category === c)
      const mesh = bubbleRefs.current.get(c)
      if (!mesh || members.length === 0 || !isCategoryVisible(s, c)) continue
      let x = 0
      let y = 0
      let z = 0
      for (const m of members) {
        x += m.x
        y += m.y
        z += m.z
      }
      x /= members.length
      y /= members.length
      z /= members.length
      const radius = 5 + Math.sqrt(members.length) * 2.2
      mesh.position.set(x, y, z)
      mesh.scale.setScalar(radius * (reduced ? 1 : easeOut(r.reveal)))
      const p = toScreen(x, y, z, radius)
      if (p) bridge.clusters.set(c, { ...p, count: members.length })
    }

    // project nodes for picking and labels
    bridge.screen.clear()
    for (const n of model.nodes) {
      const mesh = objects.current.get(n.id)
      if (!mesh?.visible || r.reveal < 0.2) continue
      const p = toScreen(n.x, n.y, n.z, n.radius)
      if (p && p.x > -20 && p.x < w + 20 && p.y > -20 && p.y < h + 20) bridge.screen.set(n.id, p)
    }

    placeAndWriteLabels(s, w, h)

    // tooltip
    const tip = bridge.tooltip
    if (tip) {
      const hp = s.hoveredId && !bridge.coarse ? bridge.screen.get(s.hoveredId) : undefined
      if (hp && s.hoveredId !== s.selectedId) {
        tip.style.visibility = 'visible'
        tip.style.transform = `translate(${String(Math.round(hp.x))}px, ${String(Math.round(hp.y - hp.r - 10))}px) translate(-50%, -100%)`
      } else tip.style.visibility = 'hidden'
    }

    if (r.flight || moved || r.engine || rotate || (bridge.revealOk && r.reveal < 1) || (bridge.visible && !r.ready)) invalidate()
    void state
  })

  return (
    <>
      <PerspectiveCamera ref={camRef} makeDefault fov={FOV} near={1} far={6000} position={[90, 100, 320]} />
      {/* the fog is the page's ground: far nodes fade into it (a change of theme sets its colour, above) */}
      <fog ref={fogRef} attach="fog" args={[built.ground, 300, 900]} />
      <hemisphereLight args={['#ffffff', '#dcdfe6', 1.9]} />
      <directionalLight position={[120, 180, 140]} intensity={1.5} />
      <directionalLight position={[-160, -60, -120]} intensity={0.35} color="#f5f6f8" />
      <R3fForceGraph
        ref={fg}
        graphData={graphData}
        nodeThreeObject={nodeObject}
        linkMaterial={mats.edge}
        linkWidth={0}
        warmupTicks={0}
        cooldownTicks={model.precomputed ? 80 : 420}
        // the drawn layout is settled already: after a node drag the physics stops well inside 5 s of the
        // release by the clock, however few frames the device draws (the tick count alone is no limit then)
        cooldownTime={model.precomputed ? 4000 : 30000}
        d3AlphaTarget={alphaTarget}
        onFinishUpdate={onFinishUpdate}
        onEngineStop={onEngineStop}
      />
      <mesh ref={ringRef} geometry={mats.ringGeo} material={mats.ring} visible={false} renderOrder={20} />
      <mesh ref={cursorRef} geometry={mats.ringGeo} material={mats.cursor} visible={false} renderOrder={20} />
      {collapsed.map((c) => (
        <mesh
          key={c}
          ref={(m) => {
            if (m) bubbleRefs.current.set(c, m)
            else bubbleRefs.current.delete(c)
          }}
          geometry={mats.sphere}
          material={mats.bubble[c]}
        />
      ))}
    </>
  )
}
