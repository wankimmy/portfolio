/**
 * Fuse.js search over the graph: name, category, tags and summary. Loaded on demand (the first time the
 * search box is used), so Fuse never sits in the main chunk.
 */
import Fuse from 'fuse.js'
import { CATEGORIES, type KnowledgeNode } from '../knowledge/schema.ts'

interface Doc {
  id: string
  label: string
  category: string
  tags: string[]
  summary: string
}

export interface GraphSearch {
  search: (query: string, limit?: number) => KnowledgeNode[]
}

export function createSearch(nodes: readonly KnowledgeNode[]): GraphSearch {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const docs: Doc[] = nodes.map((n) => ({
    id: n.id,
    label: n.label,
    category: CATEGORIES.find((c) => c.id === n.category)?.label ?? n.category,
    tags: n.tags,
    summary: n.summary,
  }))
  const fuse = new Fuse(docs, {
    keys: [
      { name: 'label', weight: 0.55 },
      { name: 'category', weight: 0.2 },
      { name: 'tags', weight: 0.15 },
      { name: 'summary', weight: 0.1 },
    ],
    threshold: 0.34,
    ignoreLocation: true,
    minMatchCharLength: 2,
  })
  return {
    search(query, limit = 8) {
      const q = query.trim()
      if (q.length < 2) return []
      return fuse
        .search(q, { limit })
        .map((r) => byId.get(r.item.id))
        .filter((n): n is KnowledgeNode => n !== undefined)
    },
  }
}
