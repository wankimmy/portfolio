/**
 * Precomputes the Knowledge Universe layout into src/knowledge/graph.layout.json, so the graph's first
 * paint is already at rest (no jump). Uses the same forces as the runtime engine (src/graph/forces.ts) and
 * a seeded random source, so the output is the same on every run.
 *
 * Run after editing graph.json:  npm run graph:layout
 * tests/graph-ui.test.ts fails when the layout is missing a node or lists one that no longer exists.
 */
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { forceCenter, forceLink, forceManyBody, forceSimulation, type Force } from 'd3-force-3d'
import { applyForces, categoryAnchors, seededPosition, type LayoutLink, type LayoutNode } from '../src/graph/forces.ts'
import data from '../src/knowledge/graph.json' with { type: 'json' }
import type { KnowledgeGraph } from '../src/knowledge/schema.ts'

const graph = data as KnowledgeGraph
const root = resolve(import.meta.dirname, '..')

/** Park-Miller LCG: deterministic randomness for d3's jiggle. */
function lcg(seed: number): () => number {
  let s = seed
  return () => (s = (s * 48271) % 2147483647) / 2147483647
}

const anchors = categoryAnchors(graph.nodes.length)
const nodes: LayoutNode[] = graph.nodes.map((n) => {
  const [x, y, z] = seededPosition(n.id, n.category, anchors)
  return { id: n.id, category: n.category, x, y, z }
})
const links: LayoutLink[] = graph.edges.map((e) => ({ source: e.source, target: e.target }))

// same defaults as three-forcegraph: link, charge, center
const sim = forceSimulation<LayoutNode>(nodes, 3)
  .randomSource(lcg(20261206))
  .force('link', forceLink<LayoutNode, LayoutLink>(links).id((d) => d.id) as Force<LayoutNode>)
  .force('charge', forceManyBody<LayoutNode>() as Force<LayoutNode>)
  .force('center', forceCenter<LayoutNode>())
  .stop()
applyForces({ force: (name, f) => (f === undefined ? sim.force(name) : sim.force(name, f)) }, nodes.length, (n) => n.category)
sim.tick(900)

const round = (v: number | undefined): number => Math.round((v ?? 0) * 100) / 100
const positions = Object.fromEntries(nodes.map((n) => [n.id, [round(n.x), round(n.y), round(n.z)]]))
const out = join(root, 'src/knowledge/graph.layout.json')
writeFileSync(out, `${JSON.stringify({ version: 1, nodes: nodes.length, edges: links.length, positions })}\n`)
console.log(`layout: ${String(nodes.length)} nodes, ${String(links.length)} edges -> src/knowledge/graph.layout.json`)
