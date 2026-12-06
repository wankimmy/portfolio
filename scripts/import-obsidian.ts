/**
 * Merge approved public Obsidian notes into src/knowledge/graph.json.
 *
 *   node scripts/import-obsidian.ts --vault <folder> [--graph src/knowledge/graph.json] [--dry-run]
 *
 * Rules (docs/revamp/knowledge-publishing.md):
 * - Allowlist only: a note is imported only when its frontmatter says `public: true`. Everything else,
 *   including notes it links to, stays out. Links to non-public notes are dropped, never written.
 * - Content is reduced to plain text: HTML, scripts, embeds, images and link URLs are removed.
 * - Re-running replaces the previous import (nodes from obsidian:*, edges with grounding "note").
 * - Curated nodes are never overwritten; a clashing id skips the note.
 * - The merged graph must pass validateGraph before anything is written.
 */
import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse as parseYaml } from 'yaml'
import { projects } from '../src/content/projects.ts'
import {
  CATEGORIES,
  NODE_ID_PATTERN,
  NODE_TYPES,
  contentPathFor,
  type CategoryId,
  type KnowledgeEdge,
  type KnowledgeGraph,
  type KnowledgeNode,
  type NodeType,
} from '../src/knowledge/schema.ts'
import { validateGraph, type ValidationResult } from '../src/knowledge/validate.ts'

export const SOURCE_PREFIX = 'obsidian:'
const MAX_PARAGRAPHS = 8
const MAX_PARAGRAPH_CHARS = 1200
const MAX_SUMMARY_CHARS = 280

interface ParsedNote {
  file: string
  id: string
  label: string
  category: CategoryId
  type: NodeType
  tags: string[]
  summary: string
  details: string[]
  /** link targets as written: [[Target]], related: entries */
  wikiLinks: string[]
  related: string[]
  projectIds: string[]
}

export interface Skipped {
  file: string
  reason: string
}

export interface ImportResult {
  graph: KnowledgeGraph
  imported: string[]
  skipped: Skipped[]
  droppedLinks: number
  validation: ValidationResult
}

export const slugify = (value: string): string =>
  value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)

/**
 * Markdown/HTML to plain text paragraphs. The output is text only; the site escapes it again on render.
 * A wiki link keeps its text only when `isPublicTarget` says the target is public (a public note or a graph
 * node). A link to anything else keeps only its alias, if it has one, so a private note's title never leaks.
 */
export function toPlainParagraphs(markdown: string, isPublicTarget: (target: string) => boolean = () => true): string[] {
  const text = markdown
    .replace(/<(script|style|iframe|object|embed)[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/%%[\s\S]*?%%/g, ' ') // Obsidian comments
    .replace(/```[\s\S]*?```/g, ' ') // code blocks
    .replace(/<[^>]*>/g, ' ')
    .replace(/!\[\[[^\]]*\]\]/g, ' ') // embeds
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ') // images
    .replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_m, target: string, alias?: string) =>
      isPublicTarget(target.trim()) ? (alias ?? target) : (alias ?? ''),
    )
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // keep link text, drop the URL
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/`([^`]*)`/g, '$1')

  return text
    .split(/\r?\n\s*\r?\n/)
    .map((block) =>
      block
        .split(/\r?\n/)
        .map((line) => line.replace(/^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)/, ''))
        .join(' ')
        .replace(/[*_~=]{1,3}/g, '')
        .replace(/\s+/g, ' ')
        .replace(/\s+([.,;:!?])/g, '$1')
        .trim(),
    )
    .filter((p) => p.length > 0)
    .slice(0, MAX_PARAGRAPHS)
    .map((p) => (p.length > MAX_PARAGRAPH_CHARS ? `${p.slice(0, MAX_PARAGRAPH_CHARS - 1)}…` : p))
}

const asStrings = (value: unknown): string[] =>
  (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []).filter((v): v is string => typeof v === 'string')

const stripBrackets = (value: string): string => value.replace(/^\[\[|\]\]$/g, '').split('|')[0]?.split('#')[0]?.trim() ?? ''

function splitFrontmatter(raw: string): { data: Record<string, unknown>; body: string } | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw)
  if (!match) return null
  const data: unknown = parseYaml(match[1] ?? '', { maxAliasCount: 20 })
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  return { data: data as Record<string, unknown>, body: match[2] ?? '' }
}

function listMarkdown(dir: string, root = dir): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue // .obsidian, .trash, hidden files
    const full = join(dir, entry.name)
    if (lstatSync(full).isSymbolicLink()) continue // never follow a link out of the vault
    if (entry.isDirectory()) out.push(...listMarkdown(full, root))
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) out.push(full)
  }
  return out.sort()
}

/** Names a wiki link may use for a public note: file name, title and id, lower case. */
function publicNames(files: readonly string[]): Set<string> {
  const names = new Set<string>()
  for (const file of files) {
    const parsed = splitFrontmatter(readFileSync(file, 'utf8'))
    if (!parsed || parsed.data.public !== true) continue
    names.add(basename(file, '.md').toLowerCase())
    for (const key of ['title', 'id'] as const) {
      const value = parsed.data[key]
      if (typeof value === 'string') names.add(value.trim().toLowerCase())
    }
  }
  return names
}

function parseNote(
  file: string,
  vaultDir: string,
  projectIds: readonly string[],
  isPublicTarget: (target: string) => boolean,
): ParsedNote | Skipped {
  const rel = relative(vaultDir, file).split(sep).join('/')
  const parsed = splitFrontmatter(readFileSync(file, 'utf8'))
  if (!parsed || parsed.data.public !== true) return { file: rel, reason: 'not public (needs public: true)' }
  const { data, body } = parsed

  const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : basename(file, '.md')
  const id = typeof data.id === 'string' ? data.id : slugify(title)
  if (!NODE_ID_PATTERN.test(id)) return { file: rel, reason: `invalid id "${id}"` }

  const category = data.category
  if (!CATEGORIES.some((c) => c.id === category)) return { file: rel, reason: `unknown category "${String(category)}"` }
  const type = NODE_TYPES.find((t) => t === data.type) ?? 'note'

  const paragraphs = toPlainParagraphs(body, isPublicTarget)
  const summarySource = typeof data.summary === 'string' ? toPlainParagraphs(data.summary, isPublicTarget)[0] : paragraphs[0]
  if (!summarySource) return { file: rel, reason: 'no summary and no body text' }
  const summary = summarySource.length > MAX_SUMMARY_CHARS ? `${summarySource.slice(0, MAX_SUMMARY_CHARS - 1)}…` : summarySource
  const details = typeof data.summary === 'string' ? paragraphs : paragraphs.slice(1)

  const wikiLinks = [...body.replace(/```[\s\S]*?```/g, '').matchAll(/(?<!!)\[\[([^\]]+)\]\]/g)].map((m) => stripBrackets(m[1] ?? ''))

  return {
    file: rel,
    id,
    label: title,
    category: category as CategoryId,
    type,
    tags: [...new Set(asStrings(data.tags).map(slugify).filter(Boolean))],
    summary,
    details,
    wikiLinks: wikiLinks.filter(Boolean),
    related: asStrings(data.related).map(stripBrackets).filter(Boolean),
    projectIds: asStrings(data.projects).filter((p) => projectIds.includes(p)),
  }
}

const isImported = (node: KnowledgeNode): boolean => node.sourceReferences.some((s) => s.startsWith(SOURCE_PREFIX))
const pairKey = (a: string, b: string): string => [a, b].sort().join('|')

export function importNotes(options: {
  vaultDir: string
  graph: KnowledgeGraph
  projectIds?: readonly string[]
}): ImportResult {
  const vaultDir = resolve(options.vaultDir)
  const projectIds = options.projectIds ?? projects.map((p) => p.id)

  // start from the curated graph: drop everything a previous import added
  const curatedNodes = options.graph.nodes.filter((n) => !isImported(n))
  const curatedIds = new Set(curatedNodes.map((n) => n.id))
  const curatedEdges = options.graph.edges.filter((e) => e.grounding !== 'note' && curatedIds.has(e.source) && curatedIds.has(e.target))

  const skipped: Skipped[] = []
  let notes: ParsedNote[] = []
  const files = listMarkdown(vaultDir)
  const known = publicNames(files)
  for (const n of curatedNodes) {
    known.add(n.id)
    known.add(n.label.toLowerCase())
  }
  const isPublicTarget = (target: string): boolean => known.has(target.toLowerCase()) || known.has(slugify(target))
  for (const file of files) {
    const result = parseNote(file, vaultDir, projectIds, isPublicTarget)
    if ('reason' in result) skipped.push(result)
    else if (curatedIds.has(result.id)) skipped.push({ file: result.file, reason: `id "${result.id}" clashes with a curated node` })
    else if (notes.some((n) => n.id === result.id)) skipped.push({ file: result.file, reason: `duplicate id "${result.id}"` })
    else notes.push(result)
  }

  let droppedLinks = 0
  let edges: KnowledgeEdge[] = []
  // a note whose links all fail to resolve would be an orphan: drop it and resolve again until stable
  for (;;) {
    const lookup = new Map<string, { id: string; label: string }>()
    for (const n of curatedNodes) {
      lookup.set(n.id.toLowerCase(), n)
      lookup.set(n.label.toLowerCase(), n)
    }
    for (const n of notes) {
      lookup.set(n.id.toLowerCase(), n)
      lookup.set(n.label.toLowerCase(), n)
      lookup.set(basename(n.file, '.md').toLowerCase(), n)
    }

    const seen = new Set(curatedEdges.map((e) => pairKey(e.source, e.target)))
    edges = []
    droppedLinks = 0
    for (const note of notes) {
      const links = [
        ...note.related.map((t) => ({ target: t, how: 'lists' as const })),
        ...note.wikiLinks.map((t) => ({ target: t, how: 'links' as const })),
      ]
      for (const link of links) {
        const target = lookup.get(link.target.toLowerCase()) ?? lookup.get(slugify(link.target))
        if (!target || target.id === note.id) {
          droppedLinks += 1
          continue
        }
        const key = pairKey(note.id, target.id)
        if (seen.has(key)) continue
        seen.add(key)
        edges.push({
          source: note.id,
          target: target.id,
          type: 'related-to',
          grounding: 'note',
          description:
            link.how === 'lists'
              ? `The public note "${note.label}" lists ${target.label} as related.`
              : `The public note "${note.label}" links to ${target.label}.`,
        })
      }
    }

    const connected = new Set(edges.flatMap((e) => [e.source, e.target]))
    const orphans = notes.filter((n) => !connected.has(n.id))
    if (orphans.length === 0) break
    for (const o of orphans) skipped.push({ file: o.file, reason: 'no links to another public note or graph node' })
    notes = notes.filter((n) => connected.has(n.id))
  }

  const importedNodes: KnowledgeNode[] = notes.map((n) => ({
    id: n.id,
    label: n.label,
    type: n.type,
    category: n.category,
    summary: n.summary,
    contentPath: contentPathFor(n.id),
    relatedProjectIds: n.projectIds,
    sourceReferences: [`${SOURCE_PREFIX}${n.file}`],
    tags: [...new Set(['obsidian', n.category, ...n.tags])],
    ...(n.details.length ? { details: n.details } : {}),
  }))

  const graph: KnowledgeGraph = {
    version: options.graph.version,
    nodes: [...curatedNodes, ...importedNodes],
    edges: [...curatedEdges, ...edges],
  }
  return {
    graph,
    imported: importedNodes.map((n) => n.id),
    skipped,
    droppedLinks,
    validation: validateGraph(graph, { projectIds }),
  }
}

function main(argv: string[]): number {
  const arg = (name: string): string | undefined => {
    const i = argv.indexOf(name)
    return i >= 0 ? argv[i + 1] : undefined
  }
  const vault = arg('--vault')
  if (!vault) {
    console.error('Usage: node scripts/import-obsidian.ts --vault <folder> [--graph src/knowledge/graph.json] [--dry-run]')
    return 2
  }
  const graphPath = resolve(arg('--graph') ?? 'src/knowledge/graph.json')
  const graph = JSON.parse(readFileSync(graphPath, 'utf8')) as KnowledgeGraph
  const result = importNotes({ vaultDir: vault, graph })

  console.log(`imported ${String(result.imported.length)} public notes: ${result.imported.join(', ') || '(none)'}`)
  console.log(`skipped ${String(result.skipped.length)} files, dropped ${String(result.droppedLinks)} links to non-public or unknown notes`)
  for (const s of result.skipped) console.log(`  skip ${s.file}: ${s.reason}`)
  if (!result.validation.ok) {
    console.error(`graph would be invalid, nothing written:\n${result.validation.errors.join('\n')}`)
    return 1
  }
  if (argv.includes('--dry-run')) {
    console.log('dry run: nothing written')
    return 0
  }
  writeFileSync(graphPath, `${JSON.stringify(result.graph, null, 2)}\n`)
  console.log(`wrote ${graphPath}`)
  return 0
}

// `import.meta.main` only exists from Node 24.2 on; compare the real entry path instead, so the CLI works
// on every Node 24 the engines field allows.
const entry = process.argv[1]
if (entry && import.meta.url === pathToFileURL(entry).href) process.exitCode = main(process.argv.slice(2))
