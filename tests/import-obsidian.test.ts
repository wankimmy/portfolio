import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { importNotes, slugify, toPlainParagraphs } from '../scripts/import-obsidian.ts'
import { graph } from '../src/knowledge/graph.ts'

let vault = ''

const note = (file: string, body: string): void => {
  const full = join(vault, file)
  mkdirSync(join(full, '..'), { recursive: true })
  writeFileSync(full, body)
}

beforeAll(() => {
  vault = mkdtempSync(join(tmpdir(), 'obsidian-fixture-'))
  note(
    'Public/Queue Design.md',
    `---
public: true
category: backend
type: concept
tags: [Laravel, Queues]
related: ["[[laravel]]", "[[Private Diary]]"]
projects: [binaqi, not-a-project]
---
# Queue design

Jobs should be **idempotent**. See [[Rate Limits|rate limiting]] and [[Private Diary]].

<script>alert('x')</script><img src=x onerror=alert(1)> Keep payloads small. [docs](https://example.com/secret)

![[diagram.png]]
`,
  )
  note(
    'Public/Rate Limits.md',
    `---
public: true
category: devops
summary: Limit by visitor and by site.
---
Body text about [[Queue Design]].
`,
  )
  note('Private Diary.md', `---\npublic: false\ncategory: backend\n---\nSecret thoughts linking [[laravel]].\n`)
  note('No Frontmatter.md', 'Just text [[laravel]].')
  note('Public/Clash.md', `---\npublic: true\ncategory: backend\nid: laravel\n---\nTries to replace a curated node.\n`)
  note('Public/Lonely.md', `---\npublic: true\ncategory: ai\n---\nLinks to nothing public: [[Private Diary]].\n`)
  note('Public/Weird.md', `---\npublic: true\ncategory: astrology\n---\nBad category.\n`)
  note('.obsidian/Hidden.md', `---\npublic: true\ncategory: backend\n---\nIn a hidden folder [[laravel]].\n`)
})

afterAll(() => {
  rmSync(vault, { recursive: true, force: true })
})

describe('import-obsidian', () => {
  it('imports only public notes and drops links to private ones', () => {
    const result = importNotes({ vaultDir: vault, graph })
    expect(result.validation).toEqual({ ok: true, errors: [] })
    expect(result.imported.sort()).toEqual(['queue-design', 'rate-limits'])

    const text = JSON.stringify(result.graph)
    expect(text).not.toMatch(/Secret thoughts|private-diary|Private Diary|Hidden|alert|onerror|example\.com|diagram\.png/)

    const reasons = Object.fromEntries(result.skipped.map((s) => [s.file, s.reason]))
    expect(reasons['Private Diary.md']).toMatch(/not public/)
    expect(reasons['No Frontmatter.md']).toMatch(/not public/)
    expect(reasons['Public/Clash.md']).toMatch(/clashes with a curated node/)
    expect(reasons['Public/Lonely.md']).toMatch(/no links/)
    expect(reasons['Public/Weird.md']).toMatch(/unknown category/)
    expect(reasons['.obsidian/Hidden.md']).toBeUndefined() // hidden folders are never read
    expect(result.droppedLinks).toBeGreaterThan(0)
  })

  it('writes sanitised plain-text nodes with note-grounded edges', () => {
    const { graph: merged } = importNotes({ vaultDir: vault, graph })
    const queue = merged.nodes.find((n) => n.id === 'queue-design')
    expect(queue).toMatchObject({
      label: 'Queue Design',
      category: 'backend',
      type: 'concept',
      contentPath: '/knowledge/queue-design/',
      relatedProjectIds: ['binaqi'],
      sourceReferences: ['obsidian:Public/Queue Design.md'],
    })
    expect(queue?.tags).toEqual(expect.arrayContaining(['obsidian', 'laravel', 'queues']))
    expect(queue?.summary).toBe('Queue design')
    // the link to the private note is removed with its title; the public link keeps its alias
    expect(queue?.details?.join(' ')).toContain('Jobs should be idempotent. See rate limiting and.')
    expect(merged.nodes.find((n) => n.id === 'rate-limits')?.summary).toBe('Limit by visitor and by site.')

    const edges = merged.edges.filter((e) => e.grounding === 'note').map((e) => `${e.source}|${e.target}`)
    expect(edges.sort()).toEqual(['queue-design|laravel', 'queue-design|rate-limits'])
  })

  it('never overwrites curated nodes and replaces its own previous import', () => {
    const first = importNotes({ vaultDir: vault, graph }).graph
    const laravel = graph.nodes.find((n) => n.id === 'laravel')
    expect(first.nodes.find((n) => n.id === 'laravel')).toEqual(laravel)
    const again = importNotes({ vaultDir: vault, graph: first }).graph
    expect(again.nodes).toHaveLength(first.nodes.length)
    expect(again.edges).toHaveLength(first.edges.length)
    expect(first.nodes.slice(0, graph.nodes.length)).toEqual(graph.nodes)
  })

  it('plain-text helpers', () => {
    expect(slugify('Héllo, World!')).toBe('hello-world')
    expect(toPlainParagraphs('<b>bold</b> and `code`\n\n%% hidden %%\n\n- item [[A|alias]]')).toEqual([
      'bold and code',
      'item alias',
    ])
  })
})
