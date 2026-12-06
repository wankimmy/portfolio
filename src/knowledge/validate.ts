/**
 * Graph validator. Runs in Vitest (tests/graph.test.ts) and at build time (vite.config.ts buildStart),
 * and again in scripts/import-obsidian.ts before anything is written.
 */
import {
  CATEGORIES,
  EDGE_TYPES,
  GROUNDINGS,
  NODE_ID_PATTERN,
  NODE_TYPES,
  contentPathFor,
  type KnowledgeGraph,
} from './schema.ts'

export interface ValidationResult {
  ok: boolean
  errors: string[]
}

export interface ValidateOptions {
  /** known project ids; when given, relatedProjectIds must be in it */
  projectIds?: readonly string[]
}

const has = (list: readonly string[], value: unknown): boolean => typeof value === 'string' && list.includes(value)
const blank = (value: unknown): boolean => typeof value !== 'string' || value.trim() === ''

export function validateGraph(graph: KnowledgeGraph, options: ValidateOptions = {}): ValidationResult {
  const errors: string[] = []
  const categoryIds = CATEGORIES.map((c) => c.id)
  const ids = new Set<string>()

  if (!Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    return { ok: false, errors: ['graph must have nodes and edges arrays'] }
  }

  for (const [i, node] of graph.nodes.entries()) {
    const at = `node[${i}] "${node.id}"`
    if (typeof node.id !== 'string' || !NODE_ID_PATTERN.test(node.id)) errors.push(`${at}: invalid id`)
    if (ids.has(node.id)) errors.push(`${at}: duplicate id`)
    ids.add(node.id)
    if (blank(node.label)) errors.push(`${at}: missing label`)
    if (blank(node.summary)) errors.push(`${at}: missing summary`)
    if (!has(categoryIds, node.category)) errors.push(`${at}: unknown category "${String(node.category)}"`)
    if (!has(NODE_TYPES, node.type)) errors.push(`${at}: unknown type "${String(node.type)}"`)
    if (node.contentPath !== contentPathFor(node.id)) errors.push(`${at}: contentPath must be ${contentPathFor(node.id)}`)
    for (const field of ['relatedProjectIds', 'sourceReferences', 'tags'] as const) {
      if (!Array.isArray(node[field])) errors.push(`${at}: ${field} must be an array`)
    }
    if (options.projectIds && Array.isArray(node.relatedProjectIds)) {
      for (const pid of node.relatedProjectIds) {
        if (!options.projectIds.includes(pid)) errors.push(`${at}: unknown project id "${pid}"`)
      }
    }
  }

  const pairs = new Set<string>()
  const degree = new Map<string, number>()
  for (const [i, edge] of graph.edges.entries()) {
    const at = `edge[${i}] ${edge.source} -> ${edge.target}`
    if (!ids.has(edge.source)) errors.push(`${at}: unknown source "${edge.source}"`)
    if (!ids.has(edge.target)) errors.push(`${at}: unknown target "${edge.target}"`)
    if (edge.source === edge.target) errors.push(`${at}: self-loop`)
    if (!has(EDGE_TYPES, edge.type)) errors.push(`${at}: unknown type "${String(edge.type)}"`)
    if (!has(GROUNDINGS, edge.grounding)) errors.push(`${at}: unknown grounding "${String(edge.grounding)}"`)
    if (blank(edge.description)) errors.push(`${at}: missing description`)
    // relationships are shown both ways, so a -> b and b -> a are the same pair
    const key = [edge.source, edge.target].sort().join('|')
    if (pairs.has(key)) errors.push(`${at}: duplicate relationship`)
    pairs.add(key)
    degree.set(edge.source, (degree.get(edge.source) ?? 0) + 1)
    degree.set(edge.target, (degree.get(edge.target) ?? 0) + 1)
  }

  for (const id of ids) {
    if (!degree.has(id)) errors.push(`node "${id}": orphan (no edges)`)
  }

  return { ok: errors.length === 0, errors }
}
