/**
 * The hand-off between the graph's DOM side (GraphView: pointer events, labels, tooltip) and its 3D side
 * (GraphScene, inside the persistent canvas). A plain mutable object, so per-frame data never goes through
 * React state.
 */
import type { CategoryId } from '../knowledge/schema.ts'

export interface ScreenPoint {
  x: number
  y: number
  /** radius on screen, px */
  r: number
  /** camera-space depth, smaller is nearer */
  depth: number
}

export interface PerfStats {
  stableMs: number | null
  drawCalls: number
  triangles: number
  nodes: number
  links: number
}

export interface Bridge {
  viewport: HTMLElement | null
  /** projected positions of the nodes that are drawn and in front of the camera, px from the viewport */
  screen: Map<string, ScreenPoint>
  clusters: Map<CategoryId, ScreenPoint & { count: number }>
  labels: HTMLElement[]
  tooltip: HTMLElement | null
  visible: boolean
  /** a good part of the viewport has been on screen: the node reveal may start */
  revealOk: boolean
  coarse: boolean
  // set by the scene
  invalidate: () => void
  interact: () => void
  dragStart: (id: string) => void
  dragMove: (clientX: number, clientY: number) => void
  dragEnd: () => void
  /** a finger moved `dx` px sideways over the graph: the camera turns about the graph's upright axis */
  turn: (dx: number) => void
  perf: PerfStats
}

export function createBridge(): Bridge {
  const noop = (): void => undefined
  return {
    viewport: null,
    screen: new Map(),
    clusters: new Map(),
    labels: [],
    tooltip: null,
    visible: false,
    revealOk: false,
    coarse: false,
    invalidate: noop,
    interact: noop,
    dragStart: noop,
    dragMove: noop,
    dragEnd: noop,
    turn: noop,
    perf: { stableMs: null, drawCalls: 0, triangles: 0, nodes: 0, links: 0 },
  }
}

export const LABEL_POOL = 90

/** Nearest node (or cluster bubble) under a point, within a forgiving radius (bigger for touch). */
export function pick(bridge: Bridge, x: number, y: number): { kind: 'node'; id: string } | { kind: 'cluster'; id: CategoryId } | null {
  const slack = bridge.coarse ? 22 : 8
  let best: { kind: 'node'; id: string } | { kind: 'cluster'; id: CategoryId } | null = null
  let bestScore = Infinity
  for (const [id, p] of bridge.screen) {
    const d = Math.hypot(p.x - x, p.y - y)
    if (d > Math.max(p.r, 6) + slack) continue
    // prefer the node the point is inside, then the nearer one
    const score = (d <= p.r ? 0 : d) + p.depth * 0.001
    if (score < bestScore) {
      bestScore = score
      best = { kind: 'node', id }
    }
  }
  if (best) return best
  for (const [id, p] of bridge.clusters) {
    if (Math.hypot(p.x - x, p.y - y) <= p.r + slack) return { kind: 'cluster', id }
  }
  return null
}
