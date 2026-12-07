/**
 * Graph validator. Runs in Vitest (tests/graph.test.ts) and at build time (vite.config.ts buildStart),
 * and again in scripts/import-obsidian.ts before anything is written.
 */
import {
  CATEGORIES,
  EDGE_TYPES,
  FILLER_WORDING,
  GROUNDINGS,
  NODE_ID_PATTERN,
  KNOWN_ORPHANS,
  NODE_TYPES,
  PROJECT_LINK_EVIDENCE,
  PROJECT_TECH_ALIASES,
  REMOVED_EDGES,
  UNGROUNDED_WORDING,
  contentPathFor,
  publicEdgeNote,
  type KnowledgeGraph,
  type KnowledgeNode,
  type ProjectFacts,
} from './schema.ts'

const pairKey = (a: string, b: string): string => [a, b].sort().join('|')
const REMOVED = new Set(REMOVED_EDGES.map(([a, b]) => pairKey(a, b)))

export interface ValidationResult {
  ok: boolean
  errors: string[]
}

export interface ValidateOptions {
  /** known project ids; when given, relatedProjectIds must be in it */
  projectIds?: readonly string[]
  /** nodes allowed to have no edges (default KNOWN_ORPHANS from schema.ts) */
  allowedOrphans?: readonly string[]
  /**
   * the projects as the site shows them; when given, every relatedProjectIds entry and every usedIn entry
   * that names a project must be backed by that project (schema.ts, PROJECT_TECH_ALIASES)
   */
  projects?: readonly ProjectFacts[]
}

const norm = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Why a node may link to a project, or null when nothing on the project's card backs it. */
export function projectBacking(node: Pick<KnowledgeNode, 'id' | 'label' | 'type'>, project: ProjectFacts): string | null {
  for (const tech of project.tech) {
    if (norm(tech) === norm(node.label) || norm(tech) === norm(node.id)) return `tech "${tech}"`
    if (PROJECT_TECH_ALIASES[tech]?.includes(node.id)) return `tech "${tech}" (alias)`
  }
  if (node.type === 'project' && norm(node.label) === norm(project.name)) return 'the project itself'
  const quoted = PROJECT_LINK_EVIDENCE.find(
    (e) => e.node === node.id && e.project === project.id && (project.description.includes(e.quote) || project.category.includes(e.quote)),
  )
  return quoted ? `quote "${quoted.quote}"` : null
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
    if (typeof node.summary === 'string' && FILLER_WORDING.test(node.summary)) errors.push(`${at}: filler wording in summary`)
    if (options.projects) {
      const projects = options.projects
      if (Array.isArray(node.relatedProjectIds)) {
        for (const pid of node.relatedProjectIds) {
          const project = projects.find((p) => p.id === pid)
          if (project && !projectBacking(node, project)) errors.push(`${at}: project link "${pid}" is not backed by that project's stack or text`)
        }
      }
      for (const name of node.usedIn ?? []) {
        const project = projects.find((p) => norm(p.name) === norm(name))
        if (project && !projectBacking(node, project)) errors.push(`${at}: usedIn "${name}" is not backed by that project's stack or text`)
      }
    }
  }
  for (const e of PROJECT_LINK_EVIDENCE) {
    const project = options.projects?.find((p) => p.id === e.project)
    if (options.projects && (!project || !(project.description.includes(e.quote) || project.category.includes(e.quote)))) {
      errors.push(`PROJECT_LINK_EVIDENCE ${e.node} -> ${e.project}: quote not found on the project card`)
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
    const note = publicEdgeNote(edge)
    if (note !== null && FILLER_WORDING.test(note)) errors.push(`${at}: filler wording in a shown description`)
    // owner decision 2026-12-06: an edge needs a stated reason
    if (edge.grounding === 'ungrounded' || (typeof edge.description === 'string' && UNGROUNDED_WORDING.test(edge.description))) {
      errors.push(`${at}: ungrounded edge (no stated reason)`)
    }
    // relationships are shown both ways, so a -> b and b -> a are the same pair
    const key = pairKey(edge.source, edge.target)
    if (REMOVED.has(key)) errors.push(`${at}: removed by the owner on 2026-12-06`)
    if (pairs.has(key)) errors.push(`${at}: duplicate relationship`)
    pairs.add(key)
    degree.set(edge.source, (degree.get(edge.source) ?? 0) + 1)
    degree.set(edge.target, (degree.get(edge.target) ?? 0) + 1)
  }

  const allowedOrphans = options.allowedOrphans ?? KNOWN_ORPHANS
  for (const id of ids) {
    if (!degree.has(id) && !allowedOrphans.includes(id)) errors.push(`node "${id}": orphan (no edges)`)
    if (degree.has(id) && allowedOrphans.includes(id)) errors.push(`node "${id}": listed in KNOWN_ORPHANS but has edges now`)
  }

  return { ok: errors.length === 0, errors }
}
