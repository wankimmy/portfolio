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

/**
 * Wording that marks an edge as having no stated reason. The validator rejects any edge whose grounding is
 * "ungrounded" or whose description uses this wording (owner decision, 2026-12-06).
 */
export const UNGROUNDED_WORDING = /not stated anywhere|no stated reason|no reason (is )?(given|stated)|no source/i

/**
 * Edges the owner removed on 2026-12-06 (24 ungrounded, 5 that conflict with the page facts).
 * The validator rejects them in either direction, so they cannot come back through an edit or an import.
 */
export const REMOVED_EDGES: readonly (readonly [string, string])[] = [
  ['react', 'typescript'],
  ['figma', 'tailwind'],
  ['figma', 'vue'],
  ['wordpress', 'javascript'],
  ['python', 'llm'],
  ['fpx', 'rest'],
  ['architecture', 'laravel'],
  ['architecture', 'rest'],
  ['react', 'nodejs'],
  ['aicoach', 'llm'],
  ['aicoach', 'agentic'],
  ['arduino', 'sensors'],
  ['iotdash', 'vue'],
  ['redis', 'mysql'],
  ['mongodb', 'nodejs'],
  ['sqlite', 'python'],
  ['git', 'docker'],
  ['security', 'laravel'],
  ['security', 'cloudflare'],
  ['festivent', 'payments'],
  ['putraai', 'architecture'],
  ['scoping', 'marketplace'],
  ['festivent', 'leadership'],
  ['bosskuai', 'leadership'],
  ['bosskuai', 'php'],
  ['bosskuai', 'vue'],
  ['bosskuai', 'typescript'],
  ['bosskuai', 'docker'],
  ['binaqi', 'aicoach'],
]

/**
 * Nodes left with no edges after the 2026-12-06 removal. They stay visible (list, graph, own page) and are
 * reported to the owner instead of being hidden. The validator still rejects any other orphan, and rejects
 * an entry here once the node has an edge again (so the list cannot go stale).
 */
export const KNOWN_ORPHANS: readonly string[] = ['figma', 'aicoach', 'mongodb', 'sqlite']

export const contentPathFor = (id: string): string => `/knowledge/${id}/`

/**
 * Groundings whose edge description may be shown to visitors. "graph-data" edges are kept (owner decision,
 * 2026-12-06) but their description only records where the link came from (the earlier graph), so pages and
 * the graph panel show the link without a sentence.
 */
export const SHOWN_GROUNDINGS: readonly Grounding[] = ['content', 'repo', 'public-fact', 'note']

/** The edge sentence a visitor may read, or null when the edge is shown as a plain link. */
export const publicEdgeNote = (edge: Pick<KnowledgeEdge, 'description' | 'grounding'>): string | null =>
  SHOWN_GROUNDINGS.includes(edge.grounding) ? edge.description : null

/** Filler that must never reach a visitor (summaries, shown edge sentences, prerendered pages). */
export const FILLER_WORDING = /previous graph|carried over|not stated in the site content|not stated anywhere/i

/**
 * Project links (relatedProjectIds, and usedIn entries that name a project) must be backed by the project as
 * the site shows it (review finding 6, 2026-12-06). A link is backed when:
 * 1. the project's tech[] names the node: same label or id, compared lowercase without spaces or punctuation
 *    ("Claude Code" = claudecode, "PostgreSQL" = PostgreSQL), or through PROJECT_TECH_ALIASES; or
 * 2. the node is the project itself (a project node whose label is the project name); or
 * 3. PROJECT_LINK_EVIDENCE quotes the project's description or category verbatim.
 *
 * The alias map is strict on purpose: a framework does not imply its language or base library here
 * (no Laravel -> PHP, no Nuxt -> Vue), because the coordinator's review removed php-festivent and vue-binaqi
 * as unbacked. Add an alias only when a project card names the same thing in other words.
 */
export const PROJECT_TECH_ALIASES: Readonly<Record<string, readonly string[]>> = {
  Fiuu: ['payments'], // the "Fintech / Fiuu" node: My Fresh Storage pays through Fiuu
}

export interface ProjectLinkEvidence {
  node: string
  project: string
  /** must appear verbatim in the project's description or category (checked by the validator) */
  quote: string
}

export const PROJECT_LINK_EVIDENCE: readonly ProjectLinkEvidence[] = [
  { node: 'marketplace', project: 'festivent', quote: 'Event marketplace' },
  { node: 'agentic', project: 'bossku-superpowers', quote: 'Skills tell your AI coding agent what to do' },
  { node: 'prompting', project: 'bossku-superpowers', quote: 'Skills tell your AI coding agent what to do' },
  { node: 'rag', project: 'bossku-superpowers', quote: 'remembers your rules' },
]

/** The subset of a project the validator needs (src/content/projects.ts). */
export interface ProjectFacts {
  id: string
  name: string
  category: string
  description: string
  tech: readonly string[]
}
