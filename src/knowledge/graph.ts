/** Typed access to graph.json for pages and sections. */
import data from './graph.json' with { type: 'json' }
import { CATEGORIES, type CategoryId, type KnowledgeEdge, type KnowledgeGraph, type KnowledgeNode } from './schema.ts'

export const graph = data as KnowledgeGraph

const byId = new Map(graph.nodes.map((n) => [n.id, n]))

export const getNode = (id: string): KnowledgeNode | undefined => byId.get(id)

export const categoryLabel = (id: CategoryId): string => CATEGORIES.find((c) => c.id === id)?.label ?? id

export interface Neighbour {
  node: KnowledgeNode
  edge: KnowledgeEdge
}

/** Connected nodes, in graph order. Edges are read both ways. */
export function neighbours(id: string): Neighbour[] {
  const out: Neighbour[] = []
  for (const edge of graph.edges) {
    const otherId = edge.source === id ? edge.target : edge.target === id ? edge.source : null
    const node = otherId ? byId.get(otherId) : undefined
    if (node) out.push({ node, edge })
  }
  return out
}

export function nodesByCategory(): { category: (typeof CATEGORIES)[number]; nodes: KnowledgeNode[] }[] {
  return CATEGORIES.map((category) => ({
    category,
    nodes: graph.nodes.filter((n) => n.category === category.id),
  }))
}
