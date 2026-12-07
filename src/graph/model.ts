/**
 * The data the 3D graph renders: nodes with a size and a seeded or precomputed position, links, and the
 * neighbour lists the keyboard and highlight logic use. No three.js here.
 */
import type { CategoryId, NodeType } from '../knowledge/schema.ts'
import { categoryAnchors, seededPosition } from './forces.ts'

export interface ModelInput {
  nodes: readonly { id: string; label: string; category: CategoryId; type: NodeType }[]
  edges: readonly { source: string; target: string }[]
}

export interface GNode {
  id: string
  label: string
  category: CategoryId
  type: NodeType
  degree: number
  /** world radius of the node body */
  radius: number
  crystal: boolean
  x: number
  y: number
  z: number
  fx?: number
  fy?: number
  fz?: number
}

export interface GLink {
  source: string | GNode
  target: string | GNode
}

export interface GraphModel {
  nodes: GNode[]
  links: GLink[]
  byId: Map<string, GNode>
  neighbours: Map<string, string[]>
  /** true when every node had a precomputed position */
  precomputed: boolean
}

export const isCrystal = (type: NodeType): boolean => type === 'project' || type === 'experience'

export function buildModel(input: ModelInput, layout?: Record<string, readonly [number, number, number]>): GraphModel {
  const neighbours = new Map<string, string[]>(input.nodes.map((n) => [n.id, []]))
  for (const e of input.edges) {
    neighbours.get(e.source)?.push(e.target)
    neighbours.get(e.target)?.push(e.source)
  }
  const anchors = categoryAnchors(input.nodes.length)
  let precomputed = layout !== undefined
  const nodes: GNode[] = input.nodes.map((n) => {
    const degree = neighbours.get(n.id)?.length ?? 0
    const crystal = isCrystal(n.type)
    const fixed = layout?.[n.id]
    if (!fixed) precomputed = false
    const [x, y, z] = fixed ?? seededPosition(n.id, n.category, anchors)
    return { id: n.id, label: n.label, category: n.category, type: n.type, degree, crystal, radius: (crystal ? 4.6 : 3) + Math.sqrt(degree) * 0.6, x, y, z }
  })
  return {
    nodes,
    links: input.edges.map((e) => ({ source: e.source, target: e.target })),
    byId: new Map(nodes.map((n) => [n.id, n])),
    neighbours,
    precomputed,
  }
}

export const linkEnds = (l: GLink): [string, string] => [
  typeof l.source === 'string' ? l.source : l.source.id,
  typeof l.target === 'string' ? l.target : l.target.id,
]
