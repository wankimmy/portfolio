import { describe, expect, it } from 'vitest'
import { projects } from '../src/content/projects.ts'
import { graph, neighbours, nodesByCategory } from '../src/knowledge/graph.ts'
import { CATEGORIES, FILLER_WORDING, KNOWN_ORPHANS, PROJECT_LINK_EVIDENCE, REMOVED_EDGES, publicEdgeNote, type KnowledgeGraph, type KnowledgeNode } from '../src/knowledge/schema.ts'
import { projectBacking, validateGraph } from '../src/knowledge/validate.ts'

const projectIds = projects.map((p) => p.id)
const clone = (): KnowledgeGraph => structuredClone(graph)

const node = (id: string, extra: Partial<KnowledgeNode> = {}): KnowledgeNode => ({
  id,
  label: id,
  type: 'technology',
  category: 'backend',
  summary: 'A test node.',
  contentPath: `/knowledge/${id}/`,
  relatedProjectIds: [],
  sourceReferences: [],
  tags: [],
  ...extra,
})

const tiny = (): KnowledgeGraph => ({
  version: 1,
  nodes: [node('a'), node('b'), node('c')],
  edges: [
    { source: 'a', target: 'b', type: 'related-to', grounding: 'content', description: 'a and b.' },
    { source: 'b', target: 'c', type: 'related-to', grounding: 'content', description: 'b and c.' },
  ],
})

const errorsOf = (g: KnowledgeGraph): string[] => validateGraph(g, { projectIds }).errors

describe('knowledge graph data', () => {
  it('passes the validator', () => {
    expect(validateGraph(graph, { projectIds })).toEqual({ ok: true, errors: [] })
    expect(validateGraph(graph, { projectIds, projects })).toEqual({ ok: true, errors: [] })
  })

  it('every project link and project named in usedIn is backed by that project on the site (review finding 6)', () => {
    for (const n of graph.nodes) {
      for (const pid of n.relatedProjectIds) {
        const p = projects.find((x) => x.id === pid)
        expect(p && projectBacking(n, p), `${n.id} -> ${pid}`).toBeTruthy()
      }
    }
    // the 14 pairs the review flagged, and the five contradiction claims, are gone
    const gone: [string, string][] = [
      ['vue', 'binaqi'], ['vue', 'festivent'], ['vue', 'bossku-superpowers'], ['react', 'putra-ai'], ['typescript', 'binaqi'],
      ['typescript', 'bossku-superpowers'], ['tailwind', 'binaqi'], ['php', 'festivent'], ['php', 'bossku-superpowers'],
      ['nodejs', 'bossku-superpowers'], ['rest', 'festivent'], ['rest', 'putra-ai'], ['docker', 'bossku-superpowers'],
      ['postgres', 'bossku-superpowers'], ['aicoach', 'binaqi'],
    ]
    for (const [id, pid] of gone) expect(graph.nodes.find((n) => n.id === id)?.relatedProjectIds, `${id} -> ${pid}`).not.toContain(pid)
  })

  it('shows no filler: summaries and every sentence a visitor can read (review finding 4)', () => {
    for (const n of graph.nodes) expect(n.summary, n.id).not.toMatch(FILLER_WORDING)
    for (const e of graph.edges) {
      const note = publicEdgeNote(e)
      if (note !== null) expect(note, `${e.source}-${e.target}`).not.toMatch(FILLER_WORDING)
    }
    // graph-data edges stay as links, without their provenance sentence
    const graphData = graph.edges.filter((e) => e.grounding === 'graph-data')
    expect(graphData.length).toBeGreaterThan(0)
    for (const e of graphData) expect(publicEdgeNote(e)).toBeNull()
  })

  it('keeps all 60 legacy nodes and the 95 relationships left after the owner removed 29', () => {
    // legacy: 125 edge rows, 124 unique (hostinger-nginx appeared twice); owner removed 29 on 2026-12-06
    expect(graph.nodes).toHaveLength(60)
    expect(graph.edges).toHaveLength(95)
    expect(REMOVED_EDGES).toHaveLength(29)
  })

  it('contains none of the 29 removed edges, in either direction', () => {
    const present = new Set(graph.edges.map((e) => [e.source, e.target].sort().join('|')))
    for (const [a, b] of REMOVED_EDGES) expect(present.has([a, b].sort().join('|')), `${a}-${b}`).toBe(false)
  })

  it('reports exactly the four nodes the removal left without edges', () => {
    const linked = new Set(graph.edges.flatMap((e) => [e.source, e.target]))
    const orphans = graph.nodes.filter((n) => !linked.has(n.id)).map((n) => n.id).sort()
    expect(orphans).toEqual([...KNOWN_ORPHANS].sort())
    expect(orphans).toEqual(['aicoach', 'figma', 'mongodb', 'sqlite'])
  })

  it('puts every node in a known category and lists every category', () => {
    const groups = nodesByCategory()
    expect(groups.map((g) => g.category.id)).toEqual(CATEGORIES.map((c) => c.id))
    expect(groups.reduce((sum, g) => sum + g.nodes.length, 0)).toBe(60)
  })

  it('gives every edge a plain description and no "Lv" framing anywhere', () => {
    const text = JSON.stringify(graph)
    expect(text).not.toMatch(/\bLv\b|mastery|level \d/i)
    for (const e of graph.edges) expect(e.description.length).toBeGreaterThan(10)
  })

  it('has no ungrounded edges left', () => {
    expect(graph.edges.filter((e) => e.grounding === 'ungrounded')).toEqual([])
    for (const e of graph.edges) expect(e.description).not.toMatch(/not stated anywhere/i)
  })

  it('drops the conflicting "used in" claims behind the removed edges', () => {
    for (const id of ['php', 'vue', 'typescript', 'docker']) {
      const n = graph.nodes.find((x) => x.id === id)
      expect(n?.relatedProjectIds, id).not.toContain('bossku-superpowers')
      expect(n?.usedIn ?? [], id).not.toContain('Bossku Superpowers')
    }
    const coach = graph.nodes.find((x) => x.id === 'aicoach')
    expect(coach?.relatedProjectIds).not.toContain('binaqi')
    expect(coach?.summary).not.toMatch(/Binaqi/)
  })

  it('returns neighbours both ways', () => {
    const laravel = neighbours('laravel').map((n) => n.node.id)
    expect(laravel).toContain('php')
    expect(neighbours('php').map((n) => n.node.id)).toContain('laravel')
  })
})

describe('graph validator rejects bad data', () => {
  it('accepts the minimal valid graph', () => {
    expect(errorsOf(tiny())).toEqual([])
  })

  it('unknown edge source and target', () => {
    const g = tiny()
    g.edges.push({ source: 'a', target: 'ghost', type: 'related-to', grounding: 'content', description: 'x.' })
    g.edges.push({ source: 'nobody', target: 'c', type: 'related-to', grounding: 'content', description: 'x.' })
    const errors = errorsOf(g)
    expect(errors.some((e) => e.includes('unknown target "ghost"'))).toBe(true)
    expect(errors.some((e) => e.includes('unknown source "nobody"'))).toBe(true)
  })

  it('duplicate node ids', () => {
    const g = tiny()
    g.nodes.push(node('a'))
    expect(errorsOf(g).some((e) => e.includes('duplicate id'))).toBe(true)
  })

  it('duplicate relationships, in either direction', () => {
    const g = tiny()
    g.edges.push({ source: 'b', target: 'a', type: 'uses', grounding: 'content', description: 'again.' })
    expect(errorsOf(g).some((e) => e.includes('duplicate relationship'))).toBe(true)
  })

  it('self-loops', () => {
    const g = tiny()
    g.edges.push({ source: 'c', target: 'c', type: 'related-to', grounding: 'content', description: 'loop.' })
    expect(errorsOf(g).some((e) => e.includes('self-loop'))).toBe(true)
  })

  it('orphan nodes, unless explicitly allowed; a stale allowance is an error too', () => {
    const g = tiny()
    g.nodes.push(node('lonely'))
    expect(errorsOf(g)).toContain('node "lonely": orphan (no edges)')
    expect(validateGraph(g, { projectIds, allowedOrphans: ['lonely'] }).errors).toEqual([])
    expect(validateGraph(tiny(), { projectIds, allowedOrphans: ['a'] }).errors).toContain('node "a": listed in KNOWN_ORPHANS but has edges now')
  })

  it('ungrounded edges: by grounding or by wording', () => {
    const g = tiny()
    g.nodes.push(node('d'), node('e'))
    g.edges.push({ source: 'c', target: 'd', type: 'related-to', grounding: 'ungrounded', description: 'Carried over.' })
    g.edges.push({ source: 'd', target: 'e', type: 'related-to', grounding: 'content', description: 'The reason is not stated anywhere in the site content.' })
    const errors = errorsOf(g).filter((e) => e.includes('ungrounded edge'))
    expect(errors).toHaveLength(2)
  })

  it('every one of the 29 removed edges is rejected if it comes back, either direction', () => {
    for (const [i, [a, b]] of REMOVED_EDGES.entries()) {
      const g = clone()
      const edge = { source: i % 2 ? b : a, target: i % 2 ? a : b, type: 'related-to' as const, grounding: 'content' as const, description: 'Restored by mistake.' }
      g.edges.push(edge)
      expect(errorsOf(g).some((e) => e.includes('removed by the owner')), `${a}-${b}`).toBe(true)
    }
  })

  it('unknown categories, types and groundings', () => {
    const g = clone()
    ;(g.nodes[0] as unknown as { category: string }).category = 'astrology'
    ;(g.nodes[1] as unknown as { type: string }).type = 'spell'
    ;(g.edges[0] as unknown as { grounding: string }).grounding = 'vibes'
    const errors = errorsOf(g)
    expect(errors.some((e) => e.includes('unknown category "astrology"'))).toBe(true)
    expect(errors.some((e) => e.includes('unknown type "spell"'))).toBe(true)
    expect(errors.some((e) => e.includes('unknown grounding "vibes"'))).toBe(true)
  })

  it('bad ids, wrong content paths, empty descriptions and unknown projects', () => {
    const g = tiny()
    g.nodes.push(node('Bad Id', { contentPath: '/knowledge/Bad Id/' }))
    g.edges.push({ source: 'Bad Id', target: 'a', type: 'related-to', grounding: 'content', description: ' ' })
    g.nodes[0] = node('a', { contentPath: '/wrong/', relatedProjectIds: ['not-a-project'] })
    const errors = errorsOf(g)
    expect(errors.some((e) => e.includes('invalid id'))).toBe(true)
    expect(errors.some((e) => e.includes('contentPath must be /knowledge/a/'))).toBe(true)
    expect(errors.some((e) => e.includes('missing description'))).toBe(true)
    expect(errors.some((e) => e.includes('unknown project id "not-a-project"'))).toBe(true)
  })

  it('project links and usedIn entries the project card does not back', () => {
    const g = tiny()
    g.nodes[0] = node('a', { label: 'PHP', relatedProjectIds: ['festivent'] }) // Festivent lists Laravel, not PHP: strict
    g.nodes[1] = node('b', { label: 'MySQL', relatedProjectIds: ['festivent'], usedIn: ['Binaqi'] }) // Binaqi has no MySQL
    g.nodes[2] = node('c', { label: 'Fintech / Fiuu', relatedProjectIds: ['my-fresh-storage'] })
    g.nodes[2].id = 'payments'
    g.nodes[2].contentPath = '/knowledge/payments/'
    g.edges[1] = { ...g.edges[1], target: 'payments' } as KnowledgeGraph['edges'][number]
    const errors = validateGraph(g, { projectIds, projects }).errors
    expect(errors).toContain(`node[0] "a": project link "festivent" is not backed by that project's stack or text`)
    expect(errors).toContain(`node[1] "b": usedIn "Binaqi" is not backed by that project's stack or text`)
    expect(errors.filter((e) => e.includes('"b": project link'))).toEqual([]) // MySQL is in Festivent's stack
    expect(errors.filter((e) => e.includes('"payments"'))).toEqual([]) // Fiuu alias
  })

  it('filler wording in a summary or a shown edge sentence', () => {
    const g = tiny()
    g.nodes[0] = node('a', { summary: 'Carried over from the previous graph.' })
    g.edges[0] = { ...g.edges[0], grounding: 'content', description: 'The previous graph lists a and b.' } as KnowledgeGraph['edges'][number]
    g.edges[1] = { ...g.edges[1], grounding: 'graph-data', description: 'The previous graph lists b and c.' } as KnowledgeGraph['edges'][number]
    const errors = errorsOf(g)
    expect(errors).toContain('node[0] "a": filler wording in summary')
    expect(errors).toContain('edge[0] a -> b: filler wording in a shown description')
    expect(errors.some((e) => e.startsWith('edge[1]'))).toBe(false) // graph-data sentences are never shown
  })

  it('every PROJECT_LINK_EVIDENCE quote is on its project card', () => {
    for (const e of PROJECT_LINK_EVIDENCE) {
      const p = projects.find((x) => x.id === e.project)
      expect(p && (p.description.includes(e.quote) || p.category.includes(e.quote)), `${e.node} -> ${e.project}`).toBe(true)
    }
  })
})
