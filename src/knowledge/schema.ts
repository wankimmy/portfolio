/**
 * Typed knowledge graph (MASTER_BRIEF section 15). graph.json holds the data; validate.ts checks it at
 * test time and at build time. Ids are stable: they are the URL slugs of /knowledge/<id>/.
 */

export const CATEGORIES = [
  { id: 'frontend', label: 'Frontend', description: 'Everything people see and touch.' },
  { id: 'backend', label: 'Backend', description: 'Systems, payments and data.' },
  { id: 'ai', label: 'AI & Agents', description: 'Plans, decides and thinks ahead. The agents live here.' },
  { id: 'iot', label: 'IoT', description: 'Movement and control: code that moves real things.' },
  { id: 'devops', label: 'DevOps', description: 'The databases and servers that keep everything stored and running.' },
  { id: 'ventures', label: 'Startups', description: 'The instinct to keep building and shipping.' },
] as const

export type CategoryId = (typeof CATEGORIES)[number]['id']

export const NODE_TYPES = ['technology', 'concept', 'project', 'experience', 'service', 'note'] as const
export type NodeType = (typeof NODE_TYPES)[number]

export const EDGE_TYPES = ['contains', 'uses', 'related-to', 'applied-in', 'depends-on', 'implements', 'explored-through'] as const
export type EdgeType = (typeof EDGE_TYPES)[number]

/**
 * Where an edge's reason comes from.
 * - content: stated in the site content (src/content/*)
 * - repo: checkable in this repository (for example the previous site's package.json or nginx.conf)
 * - graph-data: only the previous graph's "used in" lists say so (owner data, needs owner confirmation)
 * - public-fact: a general technical fact, not a claim about Safwan
 * - note: an imported public Obsidian note says so
 * - ungrounded: carried over from the previous graph with no stated reason (flagged, not invented)
 */
export const GROUNDINGS = ['content', 'repo', 'graph-data', 'public-fact', 'note', 'ungrounded'] as const
export type Grounding = (typeof GROUNDINGS)[number]

export interface KnowledgeNode {
  id: string
  label: string
  type: NodeType
  category: CategoryId
  summary: string
  /** always /knowledge/<id>/ */
  contentPath: string
  /** ids from src/content/projects.ts */
  relatedProjectIds: string[]
  sourceReferences: string[]
  tags: string[]
  /** "used in" list carried over from the previous graph (owner data) */
  usedIn?: string[]
  /** longer plain-text paragraphs, for example from an imported public note */
  details?: string[]
}

export interface KnowledgeEdge {
  source: string
  target: string
  type: EdgeType
  description: string
  grounding: Grounding
}

export interface KnowledgeGraph {
  version: number
  nodes: KnowledgeNode[]
  edges: KnowledgeEdge[]
}

export const NODE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/

export const contentPathFor = (id: string): string => `/knowledge/${id}/`
