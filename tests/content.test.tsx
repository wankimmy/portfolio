/**
 * Content invariants. The expected facts are read from docs/revamp/audit/content-inventory.md (the Phase 1
 * audit of the live site), not from src/content, so a fact changed in the content module fails here.
 */
import { readFileSync } from 'node:fs'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { App } from '../src/App.tsx'
import { certificates } from '../src/content/certificates.ts'
import { experience } from '../src/content/experience.ts'
import { carePlan, plans } from '../src/content/pricing.ts'
import { projects } from '../src/content/projects.ts'
import { services } from '../src/content/services.ts'
import { skillGroups } from '../src/content/skills.ts'
import { graph } from '../src/knowledge/graph.ts'

const inventory = readFileSync('docs/revamp/audit/content-inventory.md', 'utf8').replace(/\r\n/g, '\n')

/** The part of the inventory between two "## " headings that start with the given numbers. */
const section = (n: number): string => {
  const start = inventory.indexOf(`\n## ${String(n)}.`)
  const end = inventory.indexOf('\n## ', start + 4)
  return inventory.slice(start, end)
}

const ticks = (text: string): string[] => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? '')

const decode = (html: string): string =>
  html
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

const homeHtml = renderToString(<App route={{ kind: 'home' }} />)
/** Visible text: tags removed, whitespace collapsed. */
const homeText = decode(homeHtml.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ')
/** Text a screen reader or crawler also gets from attributes. */
const homeAttrText = [...homeHtml.matchAll(/(?:aria-label|alt|title)="([^"]*)"/g)].map((m) => decode(m[1] ?? '')).join(' ')

const expectOnPage = (fact: string): void => {
  expect(homeText.includes(fact), `missing on the page: ${fact}`).toBe(true)
}

describe('every audited fact is on the page, verbatim', () => {
  const jobs = section(5)
    .split('\n### ')
    .slice(1)
    .map((block) => {
      const header = ticks(block.split('\n')[0] ?? '')
      return {
        period: header[0] ?? '',
        title: header[1] ?? '',
        company: header[2] ?? '',
        note: header[3]?.replace(/^note /, ''),
        summary: /Summary: `([^`]+)`/.exec(block)?.[1] ?? '',
        duties: [...block.matchAll(/^\d+\. `([^`]+)`$/gm)].map((m) => m[1] ?? ''),
      }
    })

  it('finds 7 jobs and 23 duties in the inventory', () => {
    expect(jobs).toHaveLength(7)
    expect(jobs.reduce((n, j) => n + j.duties.length, 0)).toBe(23)
  })

  it.each(jobs.map((j) => [j.title, j] as const))('job: %s', (_title, job) => {
    const match = experience.find((e) => e.title === job.title && e.period === job.period)
    expect(match, job.title).toBeDefined()
    expect(match?.company).toBe(job.company)
    expect(match?.summary).toBe(job.summary)
    expect(match?.duties).toEqual(job.duties)
    for (const fact of [job.period, job.title, job.company, job.summary, ...job.duties]) expectOnPage(fact)
  })

  it('names the current employer only as Confidential (property company)', () => {
    const current = experience.filter((j) => j.current)
    expect(current).toHaveLength(1)
    expect(current[0]?.company).toBe('Confidential')
    expect(current[0]?.note).toBe('Property company')
    expectOnPage('Confidential')
    // the current role is open by default, so every duty is readable without a click
    expect(homeHtml).toMatch(/<details[^>]*open=""[^>]*>[\s\S]*?Software Tech Lead/)
  })

  const projectBlocks = section(6).split('\n### ').slice(1)
  it.each(projectBlocks.map((b) => [b.split('\n')[0]?.replace(/^6\.\d+ /, '') ?? '', b] as const))(
    'project: %s',
    (name, block) => {
      const p = projects.find((x) => x.name === name)
      expect(p, name).toBeDefined()
      const kind = /Kind `([^`]+)`, category `([^`]+)`/.exec(block)
      expect(p?.kind).toBe(kind?.[1])
      expect(p?.category).toBe(kind?.[2])
      expect(p?.description).toBe(/Description: `([^`]+)`/.exec(block)?.[1])
      expect(p?.tech.join(' / ')).toBe(/Tech: `([^`]+)`/.exec(block)?.[1])
      expect(p?.alt).toBe(/alt `([^`]+)`/.exec(block)?.[1])
      expect(p?.image).toBe(/Image `([^`]+)`/.exec(block)?.[1])
      if (block.includes('link same with `https://`')) expect(p?.href).toBe(`https://${p?.url ?? ''}`)
      else expect(block).toContain(`link \`${p?.href ?? ''}\``)
      expect(block).toContain(`URL shown \`${p?.url ?? ''}\``)
      for (const fact of [p?.name ?? '', p?.description ?? '', p?.category ?? '']) expectOnPage(fact)
    },
  )

  it('lists 6 projects', () => {
    expect(projectBlocks).toHaveLength(6)
    expect(projects).toHaveLength(6)
  })

  it('every service, verbatim', () => {
    const rows = section(8)
      .split('\n')
      .filter((l) => /^\| `[A-Za-z]+` \|/.test(l))
    expect(rows).toHaveLength(6)
    for (const row of rows) {
      const cells = row.split('|').map((c) => c.trim())
      const [tag, title, description] = [cells[1]?.replace(/`/g, ''), cells[2], cells[3]?.replace(/`/g, '')]
      const points = ticks(cells[4] ?? '')
      const s = services.find((x) => x.title === title)
      expect(s, title).toBeDefined()
      expect(s?.tag).toBe(tag)
      expect(s?.description).toBe(description)
      expect(s?.points).toEqual(points)
      for (const fact of [title ?? '', description ?? '', ...points]) expectOnPage(fact)
    }
  })

  it('every plan and the care plan, verbatim, with prices', () => {
    const rows = section(9)
      .split('\n')
      .filter((l) => /^\| (Starter|Business|Custom|Care)/.test(l))
    expect(rows).toHaveLength(4)
    for (const row of rows) {
      const cells = row.split('|').map((c) => c.trim())
      const name = cells[1]?.replace(/ \(badge.*$/, '')
      const tagline = cells[2]?.replace(/`/g, '')
      const price = Number(/RM ([\d,]+)/.exec(cells[3] ?? '')?.[1]?.replace(/,/g, ''))
      const cta = cells[4]?.replace(/`/g, '')
      const features = ticks(cells[5] ?? '')
      if (name === 'Care Plan') {
        expect(carePlan).toMatchObject({ copy: tagline, price, cta })
        for (const fact of [carePlan.copy, carePlan.cta, 'RM 200']) expectOnPage(fact)
        continue
      }
      const plan = plans.find((p) => p.name === name)
      expect(plan, name).toBeDefined()
      expect(plan).toMatchObject({ tagline, price, cta, features })
      for (const fact of [name ?? '', tagline ?? '', cta ?? '', ...features]) expectOnPage(fact)
      expectOnPage(`RM ${price.toLocaleString('en-US')}`)
    }
    expectOnPage('Most popular')
  })

  it('every certificate with its PDF', () => {
    const rows = section(10)
      .split('\n')
      .filter((l) => /^\| 20\d\d \|/.test(l))
    expect(rows).toHaveLength(4)
    for (const row of rows) {
      const cells = row.split('|').map((c) => c.trim())
      const cert = certificates.find((c) => c.name === cells[2])
      expect(cert, cells[2]).toBeDefined()
      expect(cert).toMatchObject({ year: cells[1], issuer: cells[3], file: ticks(cells[4] ?? '')[0] })
      expect(homeHtml).toContain(`href="${cert?.file ?? ''}"`)
      for (const fact of [cert?.name ?? '', cert?.issuer ?? '']) expectOnPage(fact)
    }
  })

  it('all 31 skills in their 3 groups', () => {
    const rows = section(4)
      .split('\n')
      .filter((l) => /^\| `(Languages|Data|AI)/.test(l))
    expect(rows).toHaveLength(3)
    for (const row of rows) {
      const cells = row.split('|').map((c) => c.trim())
      const group = skillGroups.find((g) => g.label === cells[1]?.replace(/`/g, ''))
      expect(group?.items.join(', ')).toBe(cells[2])
      for (const item of group?.items ?? []) expectOnPage(item)
    }
  })

  it('about, education and languages', () => {
    // the "Exact text" column of the About table: sentences only (labels like "Status" are RPG voice and retired)
    const sentences = section(2)
      .split('\n')
      .filter((l) => l.startsWith('| '))
      .flatMap((l) => ticks(l.split('|')[2] ?? ''))
      .filter((t) => t.includes(' ') && t.endsWith('.') && !/Level|Class/.test(t))
    expect(sentences.length).toBe(7)
    for (const fact of sentences) expectOnPage(fact)
    for (const fact of [
      'Bachelor in Computer Engineering',
      'Management and Science University',
      'Diploma in Computer Engineering',
      'University of Kuala Lumpur MIIT',
      'Mandarin',
      'Bahasa Melayu',
    ])
      expectOnPage(fact)
  })

  it('every knowledge node is listed on the home page', () => {
    for (const n of graph.nodes) expect(homeHtml).toContain(`href="${n.contentPath}"`)
  })
})

describe('voice', () => {
  // Binaqi's own product copy ("finish small quests with XP") is a fact about Binaqi, not site voice.
  const allowed = ['finish small quests with XP']
  const scrub = (text: string): string => allowed.reduce((t, a) => t.split(a).join(''), text)

  it('has no RPG terms in rendered strings', () => {
    const rpg = /\b(quests?|levels?|lv|party|loot|bestiary|trophies|abilities|realms?|play time|save data|pause menu|summon\w*|xp|weapons? forged|class:)\b/i
    for (const text of [scrub(homeText), scrub(homeAttrText)]) expect(text).not.toMatch(rpg)
  })

  it('uses no en or em dashes in visible text', () => {
    expect(homeText).not.toMatch(new RegExp('[\\u2013\\u2014]'))
  })

  it('renders no self-rated proficiency numbers', () => {
    // the graph summary states its real edge count ("95 connections"): a count, not a score
    expect(homeText).not.toMatch(/\b(95|92|93|88|97)\b(?! connections)/)
    expect(homeHtml).not.toMatch(/role="progressbar"|<progress|<meter/)
  })
})
