/**
 * DEV ONLY: synthetic graphs for performance tests (100, 500, 1,000 nodes). Never shipped: the only importer
 * is GraphView behind `import.meta.env.MODE === 'perf'`, which production builds remove (checked by
 * tests/graph-ui.test.ts on dist/). No fictional node ever reaches graph.json.
 *
 * Shape follows the real graph: six categories, roughly 1.6 edges per node, mostly inside a category,
 * about 8% projects drawn as crystals.
 */
import { CATEGORIES, type CategoryId, type NodeType } from '../src/knowledge/schema.ts'

export interface SyntheticGraph {
  nodes: { id: string; label: string; category: CategoryId; type: NodeType }[]
  edges: { source: string; target: string }[]
}

export function syntheticGraph(count: number, seed = 7): SyntheticGraph {
  let s = seed
  const rand = (): number => (s = (s * 48271) % 2147483647) / 2147483647
  const nodes: SyntheticGraph['nodes'] = []
  for (let i = 0; i < count; i++) {
    const category = (CATEGORIES[i % CATEGORIES.length] ?? CATEGORIES[0]).id
    nodes.push({ id: `s${String(i)}`, label: `Synthetic ${String(i)}`, category, type: rand() < 0.08 ? 'project' : 'technology' })
  }
  const edges: SyntheticGraph['edges'] = []
  const seen = new Set<string>()
  const add = (a: number, b: number): void => {
    if (a === b) return
    const key = a < b ? `${String(a)}|${String(b)}` : `${String(b)}|${String(a)}`
    if (seen.has(key)) return
    seen.add(key)
    edges.push({ source: `s${String(a)}`, target: `s${String(b)}` })
  }
  const per = CATEGORIES.length
  for (let i = per; i < count; i++) {
    // one link to an earlier node of the same category (keeps everything connected), sometimes a second
    add(i, i - per * (1 + Math.floor(rand() * Math.min(6, Math.floor(i / per)))))
    if (rand() < 0.45) add(i, Math.floor(rand() * i))
    if (rand() < 0.15) add(i, i - per * (1 + Math.floor(rand() * Math.max(1, Math.floor(i / per) - 1))))
  }
  return { nodes, edges }
}
