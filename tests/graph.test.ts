import { describe, expect, it } from 'vitest'
import { projects } from '../src/content/projects.ts'
import { graph, neighbours, nodesByCategory } from '../src/knowledge/graph.ts'
import { CATEGORIES, type KnowledgeGraph, type KnowledgeNode } from '../src/knowledge/schema.ts'
import { validateGraph } from '../src/knowledge/validate.ts'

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
  })

  it('migrates all 60 legacy nodes and 124 unique relationships', () => {
    // the legacy data had 125 edge rows; hostinger-nginx appeared twice and is kept once
    expect(graph.nodes).toHaveLength(60)
    expect(graph.edges).toHaveLength(124)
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

  it('marks ungrounded edges instead of inventing a reason', () => {
    const ungrounded = graph.edges.filter((e) => e.grounding === 'ungrounded')
    expect(ungrounded.length).toBeGreaterThan(0)
    for (const e of ungrounded) expect(e.description).toMatch(/no reason|not stated|does not say|no source/i)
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

  it('orphan nodes', () => {
    const g = tiny()
    g.nodes.push(node('lonely'))
    expect(errorsOf(g)).toContain('node "lonely": orphan (no edges)')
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
})
