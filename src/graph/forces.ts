/**
 * Layout forces, shared by the build-time layout (scripts/build-graph-layout.ts writes
 * src/knowledge/graph.layout.json) and the runtime engine (drag, synthetic sets). Because both use the same
 * forces, the precomputed layout is already at rest when the page starts: first paint does not jump.
 *
 * Shape: each category has an anchor on a gently tilted ring, so clusters stay apart with clear space between
 * them; links inside a category are short and firm, links across categories long and loose.
 */
import { forceX, forceY, forceZ, type Force, type LinkForce, type ManyBodyForce, type SimLink, type SimNode } from 'd3-force-3d'
import { CATEGORIES, type CategoryId } from '../knowledge/schema.ts'

export interface LayoutNode extends SimNode {
  id: string
  category: CategoryId
}
export type LayoutLink = SimLink<LayoutNode>

/** Category anchor positions, scaled up gently with the node count. */
export function categoryAnchors(nodeCount: number): Record<CategoryId, [number, number, number]> {
  const radius = 118 * Math.max(1, Math.cbrt(nodeCount / 60))
  const out = {} as Record<CategoryId, [number, number, number]>
  CATEGORIES.forEach((c, i) => {
    const a = (i / CATEGORIES.length) * Math.PI * 2
    out[c.id] = [Math.cos(a) * radius, (i % 2 ? 1 : -1) * radius * 0.26, Math.sin(a) * radius]
  })
  return out
}

/** Small deterministic hash, for seeded start positions. */
export function hash01(text: string, salt = 0): number {
  let h = 2166136261 ^ salt
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return ((h >>> 0) % 100000) / 100000
}

/** A seeded start position near the node's category anchor. */
export function seededPosition(id: string, category: CategoryId, anchors: Record<CategoryId, [number, number, number]>): [number, number, number] {
  const [ax, ay, az] = anchors[category]
  const r = 18
  return [ax + (hash01(id, 1) - 0.5) * r, ay + (hash01(id, 2) - 0.5) * r, az + (hash01(id, 3) - 0.5) * r]
}

interface ForceAccess {
  force: (name: string, force?: Force<LayoutNode> | null) => unknown
}

/**
 * Configures the link, charge and anchor forces on a d3-force-3d simulation (or on r3f-forcegraph's
 * d3Force accessor, which has the same shape).
 */
export function applyForces(sim: ForceAccess, nodeCount: number, categoryOf: (n: LayoutNode) => CategoryId): void {
  const anchors = categoryAnchors(nodeCount)
  const sameCategory = (l: LayoutLink): boolean =>
    typeof l.source === 'object' && typeof l.target === 'object' && l.source.category === l.target.category
  const link = sim.force('link') as LinkForce<LayoutNode, LayoutLink> | undefined
  link?.distance((l) => (sameCategory(l) ? 26 : 80)).strength((l) => (sameCategory(l) ? 0.5 : 0.025))
  const charge = sim.force('charge') as ManyBodyForce<LayoutNode> | undefined
  charge?.strength(-70).distanceMax(110)
  const anchor = (axis: 0 | 1 | 2) => (n: LayoutNode) => anchors[categoryOf(n)][axis]
  sim.force('anchorX', forceX<LayoutNode>(anchor(0)).strength(0.15))
  sim.force('anchorY', forceY<LayoutNode>(anchor(1)).strength(0.15))
  sim.force('anchorZ', forceZ<LayoutNode>(anchor(2)).strength(0.15))
}
