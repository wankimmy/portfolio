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
import { HERO_STACK, LOGO_HEX, LOGOS } from '../src/content/logos.ts'
import { carePlan, plans } from '../src/content/pricing.ts'
import { projects } from '../src/content/projects.ts'
import { services } from '../src/content/services.ts'
import { sections } from '../src/content/sections.ts'
import { SKILL_ONLY, SKILL_TOPIC, skillGroups } from '../src/content/skills.ts'
import { ICONS, TOPIC_MARK } from '../src/content/topicMarks.ts'
import { graph } from '../src/knowledge/graph.ts'

/** Text as a reader gets it from the server HTML. */
const decodeEntities = (t: string): string => t.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')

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
/**
 * Visible text: tags removed, whitespace collapsed. A highlighted word (an inline tag inside a sentence, such as
 * the About headline's sticker words) is followed by its punctuation with no space, as a reader sees it.
 */
const homeText = decode(
  homeHtml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/(?:span|b|i|em|strong)>(?=[.,;:!?])/g, '')
    .replace(/<[^>]+>/g, ' '),
).replace(/\s+/g, ' ')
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

  it('names the current employer only as Confidential, and never its sector (owner, 2026-12-10)', () => {
    const current = experience.filter((j) => j.current)
    expect(current).toHaveLength(1)
    expect(current[0]?.company).toBe('Confidential')
    expect(current[0]?.note).toBeUndefined()
    expectOnPage('Confidential')
    expect(homeText, 'the sector of the current employer').not.toMatch(/property/i)
    expect(homeAttrText).not.toMatch(/property/i)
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
        for (const fact of [carePlan.copy, carePlan.cta, 'RM 500']) expectOnPage(fact)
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

describe('marks: brand logos, line icons and monograms (owner, 2026-12-07)', () => {
  const provenance = readFileSync('art/manifest/provenance.md', 'utf8')

  it('every logo has a brand colour, and each one is recorded with its source in the provenance file', () => {
    expect(Object.keys(LOGO_HEX).sort()).toEqual(Object.keys(LOGOS).sort())
    for (const [id, hex] of Object.entries(LOGO_HEX)) {
      expect(hex, id).toMatch(/^#[0-9A-F]{6}$/)
      // a row of the table: | key | `slug` | version | `#HEX` | ... (a colour changed in the code alone fails here)
      expect(provenance, `${id} ${hex} in art/manifest/provenance.md`).toMatch(new RegExp(`^\\| ${id} \\| \`[a-z0-9]+\` \\| (15\\.22\\.0|12\\.4\\.0) \\| \`${hex}\` \\|`, 'm'))
    }
  })

  it('the hero stack: twelve tools, each a real skill, each drawn with its brand colour in the server HTML', () => {
    expect(HERO_STACK).toHaveLength(12)
    const skills = skillGroups.flatMap((g) => g.items)
    for (const item of HERO_STACK) {
      expect(skills, item.text).toContain(item.text)
      expect(homeHtml, item.logo).toContain(`fill="${LOGO_HEX[item.logo]}"`)
    }
    expect(HERO_STACK.filter((w) => w.keep).map((w) => w.text), 'the two that stay on phones').toEqual(['Docker', 'React'])
  })

  it('every knowledge topic has exactly one mark: a brand for a tool, a line icon for a concept, a monogram for his own products', () => {
    expect(Object.keys(TOPIC_MARK).sort()).toEqual(graph.nodes.map((n) => n.id).sort())
    const own = ['festivent', 'bosskuai', 'binaqi', 'putraai']
    // coordinator, 2026-12-07: Codex is a tool but carries a generic line icon (not its maker's trademark), and
    // Fintech / Fiuu (not one of his products) a card icon, not a monogram
    expect(TOPIC_MARK.codex).toEqual({ kind: 'icon', icon: 'code' })
    expect(TOPIC_MARK.payments).toEqual({ kind: 'icon', icon: 'creditCard' })
    expect(Object.keys(LOGOS), 'no mark that nothing uses').not.toContain('openai')
    for (const node of graph.nodes) {
      const mark = TOPIC_MARK[node.id]
      if (!mark) throw new Error(`no mark for ${node.id}`)
      if (own.includes(node.id)) expect(mark.kind, node.id).toBe('monogram')
      else if (node.type === 'technology' && node.id !== 'codex') expect(mark.kind, node.id).toBe('brand')
      else expect(mark.kind, node.id).toBe('icon')
      if (mark.kind === 'brand') expect(Object.keys(LOGOS), node.id).toContain(mark.logo)
      if (mark.kind === 'icon') expect(Object.keys(ICONS), node.id).toContain(mark.icon)
      if (mark.kind === 'monogram') expect(mark.text, node.id).toMatch(/^[A-Z][a-z]$/)
    }
    // every drawn path is plain path data (no markup can ride in on a copied icon)
    for (const d of [...Object.values(LOGOS), ...Object.values(ICONS)]) expect(d).toMatch(/^[MmLlHhVvCcSsQqTtAaZz0-9 ,.+-]+$/)
  })

  it('every topic tile on the home page links to its page and carries its name and a mark', () => {
    for (const node of graph.nodes) {
      const tile = new RegExp(`<a class="[^"]*topic-tile[^"]*" href="/knowledge/${node.id}/" data-graph-node="${node.id}">(.*?)</a>`).exec(homeHtml)
      expect(tile, node.id).not.toBeNull()
      const inner = tile?.[1] ?? ''
      expect(inner, `${node.id}: a mark`).toMatch(/^<span class="topic-mark" data-topic-mark="(brand|icon|monogram)">.*aria-hidden="true".*<\/span>/)
      // the text of the tile is the topic's name alone
      expect(decodeEntities(inner.replace(/<[^>]+>/g, '')), node.id).toBe(node.label)
    }
  })
})

describe('skills merged into the Knowledge topic tiles (owner, 2026-12-07)', () => {
  const skills = skillGroups.flatMap((g) => g.items)
  /** every tile of the server HTML: a topic's link, or a skill's span */
  const linkNames = graph.nodes.map((n) => n.label)
  const plain = [...homeHtml.matchAll(/<li><span class="[^"]*topic-tile[^"]*" data-skill="([^"]*)">(.*?)<\/span><\/li>/g)].map((m) => ({
    skill: decodeEntities(m[1] ?? ''),
    name: decodeEntities((m[2] ?? '').replace(/<[^>]+>/g, '')),
    html: m[0],
  }))

  it('there is no Skills section: no heading, no nav entry, and the chapters stay consecutive', () => {
    expect(homeHtml).not.toContain('id="tech-title"')
    expect(homeText).not.toContain('Tools I use day to day.')
    expect(sections.map((s) => s.id)).not.toContain('tech')
    // (owner, 2026-12-07: there is no section menu at all; the chapter labels carry these plain words)
    expect(sections.filter((s) => s.chapter).map((s) => s.short ?? s.label)).toEqual(['About', 'Languages', 'Experience', 'Knowledge', 'Projects', 'Services', 'Pricing', 'Certifications', 'Contact'])
    expect(homeHtml, 'no navigation landmark in the page').not.toMatch(/<nav[\s>]/)
    expect(homeHtml).not.toContain('mobile-menu')
    for (const s of sections) expect(homeHtml.match(new RegExp(` id="${s.id}"`, 'g')) ?? [], `#${s.id} is kept for deep links`).toHaveLength(1)
    expect(sections.flatMap((s) => (s.chapter ? [s.chapter.numeral] : []))).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'])
    // both anchors stay: the one the owner named and the previous site's
    expect(homeHtml.match(/ id="skills"/g) ?? []).toHaveLength(1)
    expect(homeHtml.match(/ id="tech"/g) ?? []).toHaveLength(1)
    expect(homeHtml).not.toContain('data-stage="tech"')
  })

  it('every skill is on the page exactly once: as the topic it names, or as its own tile', () => {
    expect(skills).toHaveLength(31)
    const only = SKILL_ONLY.map((s) => s.item)
    expect(only).toEqual(['Next.js', 'Expo', 'WebSocket', 'NoSQL', 'Linux', 'AI chatbots'])
    expect(SKILL_ONLY.map((s) => s.category)).toEqual(['frontend', 'frontend', 'backend', 'devops', 'devops', 'ai'])
    // each skill is one or the other, never both and never neither
    for (const item of skills) expect(Number(item in SKILL_TOPIC) + Number(only.includes(item)), item).toBe(1)
    expect(Object.keys(SKILL_TOPIC).length + only.length).toBe(skills.length)
    for (const [item, id] of Object.entries(SKILL_TOPIC)) {
      const node = graph.nodes.find((n) => n.id === id)
      expect(node, `${item} names the topic ${id}`).toBeDefined()
      // the same name, but for Hostinger (the topic is "Hostinger / VPS")
      expect(node?.label, item).toBe(item === 'Hostinger' ? 'Hostinger / VPS' : item)
    }
    expect(new Set(Object.values(SKILL_TOPIC)).size, 'no topic stands for two skills').toBe(Object.keys(SKILL_TOPIC).length)
    const names = [...linkNames, ...plain.map((p) => p.name)]
    expect(names).toHaveLength(graph.nodes.length + 6)
    for (const item of skills) {
      const id = SKILL_TOPIC[item]
      const label = id ? graph.nodes.find((n) => n.id === id)?.label : item
      expect(names.filter((n) => n === label), `${item} shown once`).toHaveLength(1)
    }
  })

  it('the six without a topic page are tiles that are not links: a span, a mark, the name, nothing to focus', () => {
    expect(plain.map((p) => p.skill)).toEqual(expect.arrayContaining(SKILL_ONLY.map((s) => s.item)))
    expect(plain).toHaveLength(6)
    for (const extra of SKILL_ONLY) {
      const tile = plain.find((p) => p.skill === extra.item)
      expect(tile?.name, extra.item).toBe(extra.item)
      expect(tile?.html, `${extra.item}: no link, no tab stop, no handler role`).not.toMatch(/href=|tabindex=|role=|<a\b|<button\b/)
      expect(tile?.html, `${extra.item}: a mark`).toMatch(new RegExp(`<span class="topic-mark" data-topic-mark="${extra.mark.kind}">.*aria-hidden="true"`))
      if (extra.mark.kind === 'brand') expect(tile?.html, extra.item).toContain(`fill="${LOGO_HEX[extra.mark.logo]}"`)
      if (extra.mark.kind === 'icon') expect(Object.keys(ICONS), extra.item).toContain(extra.mark.icon)
      // no page and no graph node was made for it
      expect(graph.nodes.some((n) => n.label === extra.item), `${extra.item} is not a topic`).toBe(false)
    }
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

describe('served under the site CSP', () => {
  // nginx.conf sends style-src 'self': a style attribute in the server HTML is blocked, and React does not set
  // it again on hydration. Positions and sizes belong in src/styles.css (the hero's floating words did this once).
  it('has no inline style attributes or style elements in the server HTML', () => {
    const pages = [homeHtml, renderToString(<App route={{ kind: 'knowledge', id: 'laravel' }} />), renderToString(<App route={{ kind: 'not-found' }} />)]
    for (const html of pages) {
      expect(html.match(/\sstyle="[^"]*"/g) ?? []).toEqual([])
      expect(html).not.toMatch(/<style[\s>]/)
    }
  })
})
