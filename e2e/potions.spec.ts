/**
 * Skills merged into the Knowledge topic tiles, and the potion pop-out (owner, 2026-12-07).
 *
 * The separate Skills section is gone: under the graph, the six topic groups hold every topic tile and every
 * skill of src/content/skills.ts (25 are topics already, six are tiles that are not links). Each group has a
 * potion; when a group not seen yet scrolls into view its cork pops and its tiles fly out of the bottle mouth to
 * their places (src/motion/potions.ts). The tiles are in the server HTML in their final places: the burst only
 * moves them. Reduced motion, Save-Data and no JavaScript: no burst.
 */
import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test'
import { sections } from '../src/content/sections.ts'
import { SKILL_ONLY, SKILL_TOPIC, skillGroups } from '../src/content/skills.ts'
import { CATEGORY_COLOR } from '../src/graph/palette.ts'
import { graph } from '../src/knowledge/graph.ts'
import { CATEGORIES } from '../src/knowledge/schema.ts'
import { test } from './helpers.ts'

const WIDTHS = [1440, 1024, 768, 390] as const
const heightOf = (width: number): number => (width === 390 ? 844 : width === 768 ? 1024 : width === 1024 ? 768 : 900)
const options = (width: number): BrowserContextOptions => ({
  viewport: { width, height: heightOf(width) },
  ...(width < 1024 ? { isMobile: true, hasTouch: true } : {}),
})

interface Box {
  name: string
  x: number
  y: number
  w: number
  h: number
}
interface TileState extends Box {
  group: string
  transform: string
  opacity: number
}

/** Every tile: its name, its drawn box in page coordinates, its transform and opacity, and its group's potion state. */
const tiles = (page: Page): Promise<TileState[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('#skills .topic-tile')].map((el) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      return {
        name: (el.textContent ?? '').trim(),
        x: r.left + window.scrollX,
        y: r.top + window.scrollY,
        w: r.width,
        h: r.height,
        group: el.closest('[data-potion-group]')?.getAttribute('data-potion') ?? '',
        transform: cs.transform,
        opacity: Number(cs.opacity),
      }
    }),
  )

const potionStates = (page: Page): Promise<string[]> =>
  page.evaluate(() => [...document.querySelectorAll('#skills [data-potion-group]')].map((el) => el.getAttribute('data-potion') ?? ''))

const waitForMotion = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => document.documentElement.classList.contains('lenis'), undefined, { timeout: 10_000 })

/** Brings the top of the tiles to 150 px under the top of the window, at once. */
const enterTiles = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const el = document.getElementById('skills')
    if (!el) throw new Error('no #skills')
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 150, behavior: 'instant' })
  })

/** The tiles' boxes as the layout has them: the same page under reduced motion, where nothing ever moves them. */
async function layoutBoxes(browser: Browser, width: number): Promise<Box[]> {
  const context = await browser.newContext({ ...options(width), reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  await enterTiles(page)
  await page.waitForTimeout(300)
  const boxes = (await tiles(page)).map(({ name, x, y, w, h }) => ({ name, x, y, w, h }))
  await context.close()
  return boxes
}

const identity = (t: string): boolean => t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)'

test.describe('the Skills section is merged into the Knowledge topic tiles', () => {
  test('Knowledge is its title, the graph, then the tiles: no Skills section, no Skills heading, chapters I to IX', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await expect(page.locator('#tech-title')).toHaveCount(0)
    await expect(page.locator('section#tech')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Tools I use day to day.' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /^skills$/i })).toHaveCount(0)
    expect(sections.map((s) => s.id)).not.toContain('tech')
    // the order inside Knowledge: heading, graph stage, tiles
    const order = await page.evaluate(() => {
      const section = document.getElementById('star-map')
      const parts = [section?.querySelector('h2'), section?.querySelector('[data-graph-stage]'), section?.querySelector('#skills')]
      if (parts.some((p) => !p)) return 'a part is missing'
      const [h, g, t] = parts as Element[]
      const after = (a: Element | undefined, b: Element | undefined): boolean => Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
      return after(h, g) && after(g, t) ? 'heading, graph, tiles' : 'out of order'
    })
    expect(order).toBe('heading, graph, tiles')
    await expect(page.locator('#skills section[id^="group-"] h3')).toHaveText(CATEGORIES.map((c) => c.label))
    // the chapters stay consecutive, and Knowledge is now the fourth
    expect(await page.locator('[data-chapter] b').allTextContents()).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'])
    await expect(page.locator('#star-map [data-chapter]')).toHaveText(/IV\s*The Star Chart\s*Knowledge/)
    // no stage box is left for the section that is gone
    await expect(page.locator('[data-stage="tech"]')).toHaveCount(0)
  })

  // With motion on, the browser's own jump to a hash was a smooth scroll (html { scroll-behavior: smooth }), and
  // the smooth-scroll layer starting ended it part of the way down the page: a deep link to anything far down
  // never arrived. That CSS rule is gone (src/styles.css): the first jump is at once, before the layer starts.
  for (const width of [1440, 390] as const) {
    for (const hash of ['#skills', '#tech'] as const) {
      for (const motion of ['motion on', 'reduced motion'] as const) {
        test(`/${hash} lands at the tiles at ${String(width)}px, ${motion}`, async ({ browser }) => {
          const context = await browser.newContext({ ...options(width), ...(motion === 'reduced motion' ? { reducedMotion: 'reduce' as const } : {}) })
          const page = await context.newPage()
          await page.goto(`/${hash}`)
          await page.evaluate(() => document.fonts.ready)
          const where = (): Promise<string> =>
            page.evaluate(() => {
              const top = document.getElementById('skills')?.getBoundingClientRect().top
              const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
              return top === undefined ? 'no #skills' : top >= header - 2 && top <= window.innerHeight * 0.4 ? 'at the tiles' : `tiles top ${String(Math.round(top))}, header ${String(Math.round(header))}`
            })
          await expect.poll(where, { timeout: 10_000 }).toBe('at the tiles')
          // and it stays there: nothing pulls the page away once it has arrived
          await page.waitForTimeout(2600)
          expect(await where()).toBe('at the tiles')
          if (motion === 'motion on') {
            // whatever was seen on the way in is open and at rest
            const seen = (await tiles(page)).filter((t) => t.group !== 'corked')
            expect(seen.length).toBeGreaterThan(0)
            expect(seen.filter((t) => t.group !== 'open' || t.opacity !== 1 || !identity(t.transform)).map((t) => `${t.name} ${t.group}`)).toEqual([])
          }
          await context.close()
        })
      }
    }
  }

  test('a deep link is not pulled back to its target once the visitor has scrolled away', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    // the motion layer waits (its chunk is held) while the visitor turns the wheel
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(/\/assets\/sections-[^/]*\.js$/, async (route) => {
      await gate
      await route.continue()
    })
    await page.goto('/#skills')
    await page.mouse.move(700, 500)
    await page.mouse.wheel(0, -200)
    await page.waitForTimeout(1500)
    const before = await page.evaluate(() => Math.round(window.scrollY))
    release()
    await waitForMotion(page)
    await page.waitForTimeout(2500)
    const after = await page.evaluate(() => Math.round(window.scrollY))
    expect(Math.abs(after - before), `the page stayed where the visitor left it (${String(before)} -> ${String(after)})`).toBeLessThanOrEqual(4)
  })

  // Owner, 2026-12-07: no section menu. This replaces 'the nav and the phone menu have no Skills link'.
  test('no link to a Skills section anywhere on the page, at 1440 and 390 (and there is no section menu to hold one)', async ({ browser }) => {
    for (const width of [1440, 390]) {
      const context = await browser.newContext(options(width))
      const page = await context.newPage()
      await page.goto('/')
      await expect(page.locator('a[href$="#tech"], a[href$="#skills"]'), String(width)).toHaveCount(0)
      await expect(page.getByRole('navigation'), String(width)).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Menu' }), String(width)).toHaveCount(0)
      await context.close()
    }
  })

  // This replaces 'the nav at 1024px still fits on one line, clear of the seal and the button'.
  test('the header at 1024px: the seal, the two toggles and the button, clear of each other', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    const m = await page.evaluate(() => {
      const parts = [...document.querySelectorAll('.hd-logo, .hd .snd, .hd .thm, .hd-cta')].filter((el) => el.getClientRects().length > 0).map((el) => el.getBoundingClientRect())
      let overlap = 0
      for (let i = 0; i < parts.length; i++)
        for (let j = i + 1; j < parts.length; j++) {
          const a = parts[i]
          const b = parts[j]
          if (a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) overlap++
        }
      return { overlap, parts: parts.length, links: document.querySelectorAll('.hd a').length, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth }
    })
    expect(m.parts).toBe(4)
    expect(m.links, 'the seal and the button are the only links').toBe(2)
    expect(m.overlap, 'no two parts of the header overlap').toBe(0)
    expect(m.sideways).toBeLessThanOrEqual(0)
  })

  test('every skill is there once: 25 as the topic it names, six as tiles that are not links and take no focus', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    const seen = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('#skills .topic-tile')].map((el) => {
        el.focus()
        return {
          name: (el.textContent ?? '').trim(),
          tag: el.tagName,
          href: el.getAttribute('href'),
          node: el.getAttribute('data-graph-node'),
          tabindex: el.getAttribute('tabindex'),
          tabIndex: el.tabIndex,
          takesFocus: document.activeElement === el,
          group: el.closest('section[id^="group-"]')?.id ?? '',
          cursor: getComputedStyle(el).cursor,
          mark: el.querySelector('[data-topic-mark] svg')?.getAttribute('aria-hidden') ?? '',
          height: el.getBoundingClientRect().height,
        }
      }),
    )
    const skills = skillGroups.flatMap((g) => g.items)
    expect(skills).toHaveLength(31)
    expect(seen).toHaveLength(graph.nodes.length + SKILL_ONLY.length)
    for (const item of skills) {
      const topic = SKILL_TOPIC[item]
      const label = topic ? (graph.nodes.find((n) => n.id === topic)?.label ?? `no topic ${topic}`) : item
      expect(seen.filter((t) => t.name === label), `${item} is one tile ("${label}")`).toHaveLength(1)
    }
    expect(SKILL_ONLY.map((s) => s.item)).toEqual(['Next.js', 'Expo', 'WebSocket', 'NoSQL', 'Linux', 'AI chatbots'])
    for (const extra of SKILL_ONLY) {
      const t = seen.find((x) => x.name === extra.item)
      if (!t) throw new Error(`no tile for ${extra.item}`)
      expect(t.tag, `${extra.item} is a span`).toBe('SPAN')
      expect(t.href, `${extra.item} has no href`).toBeNull()
      expect(t.node).toBeNull()
      expect(t.tabindex, `${extra.item} has no tabindex`).toBeNull()
      expect(t.tabIndex).toBe(-1)
      expect(t.takesFocus, `${extra.item} takes no focus`).toBe(false)
      expect(t.cursor, `${extra.item}: no link cursor`).not.toBe('pointer')
      expect(t.group, `${extra.item} in its group`).toBe(`group-${extra.category}`)
      expect(t.mark, `${extra.item} has a mark, hidden from assistive technology`).toBe('true')
      expect(t.height, `${extra.item}: the same height as a topic tile`).toBeGreaterThanOrEqual(44)
    }
    // the links, and only the links, are what Tab can reach in the tiles, in the order of the page; before each
    // group's tiles comes its potion, a button since round 5 (owner, 2026-12-07: a click on a potion replays it)
    const stops = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('#skills *')]
        .filter((el) => el.tabIndex >= 0)
        .map((el) => el.getAttribute('data-graph-node') ?? (el.matches('button[data-potion-shake]') ? `potion of ${el.closest('section')?.id ?? ''}` : el.tagName)),
    )
    expect(stops).toEqual(CATEGORIES.flatMap((c) => [`potion of group-${c.id}`, ...graph.nodes.filter((n) => n.category === c.id).map((n) => n.id)]))
    // a tile that is not a link does not answer the pointer: hovering changes nothing
    const plain = page.locator('#skills span.topic-tile', { hasText: 'Next.js' })
    await plain.scrollIntoViewIfNeeded()
    await page.waitForTimeout(2600)
    const look = (): Promise<string> => plain.evaluate((el) => `${getComputedStyle(el).backgroundColor}|${getComputedStyle(el).color}|${getComputedStyle(el).transform}`)
    const before = await look()
    await plain.hover()
    await page.waitForTimeout(400)
    expect(await look()).toBe(before)
    expect(before).toBe('rgb(255, 255, 255)|rgb(20, 22, 27)|none')
  })

  test('Tab walks the links of a group in order and passes the tiles that are not links', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    const frontend = graph.nodes.filter((n) => n.category === 'frontend').map((n) => n.id)
    const backend = graph.nodes.filter((n) => n.category === 'backend').map((n) => n.id)
    await page.locator(`#skills a[data-graph-node="${frontend[0] ?? ''}"]`).focus()
    const walked: string[] = []
    // (one stop more than before round 5: the next group's potion is a button now, and stands before its tiles)
    for (let i = 0; i < frontend.length + 1; i++) {
      await page.keyboard.press('Tab')
      walked.push(
        await page.evaluate(() => {
          const el = document.activeElement
          return el?.getAttribute('data-graph-node') ?? (el?.matches('button[data-potion-shake]') ? (el.getAttribute('aria-label') ?? '') : `not a topic link: ${el?.tagName ?? ''}`)
        }),
      )
    }
    expect(walked).toEqual([...frontend.slice(1), 'Shake the Backend potion', backend[0]])
  })
})

test.describe('the potions', () => {
  test('server HTML: six potions, decoration only, the liquid in the group colour, tiles in place, no style attribute', async ({ request }) => {
    const html = await (await request.get('/')).text()
    const start = html.indexOf('id="skills"')
    const end = html.indexOf('id="projects"')
    expect(start).toBeGreaterThan(0)
    const part = html.slice(start, end)
    expect(part.match(/<svg[^>]*class="[^"]*\bpotion\b[^"]*"/g) ?? []).toHaveLength(6)
    expect(part, 'no inline style (CSP)').not.toMatch(/\sstyle="/)
    for (const c of CATEGORIES) expect(part, `${c.id} liquid`).toMatch(new RegExp(`data-potion-liquid=""[^>]*fill="${CATEGORY_COLOR[c.id]}"|fill="${CATEGORY_COLOR[c.id]}"[^>]*data-potion-liquid=""`))
    for (const node of graph.nodes) expect(part).toContain(`href="${node.contentPath}"`)
    // served corked: no state is set before the motion layer runs
    expect(part).not.toMatch(/data-potion="(corked|bursting|open)"/)
  })

  test('without JavaScript: corked potions, every tile shown in its place', async ({ browser }) => {
    const context = await browser.newContext({ ...options(1440), javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto('/')
    await page.locator('#skills').scrollIntoViewIfNeeded()
    const all = await tiles(page)
    expect(all).toHaveLength(graph.nodes.length + SKILL_ONLY.length)
    expect(all.filter((t) => t.opacity < 1 || !identity(t.transform)).map((t) => t.name)).toEqual([])
    expect(await page.locator('#skills svg.potion').count()).toBe(6)
    expect(await page.locator('#skills svg.potion').evaluateAll((els) => els.map((el) => `${el.getAttribute('aria-hidden') ?? ''}|${getComputedStyle(el.querySelector('[data-potion-cork]') ?? el).opacity}`))).toEqual(Array.from({ length: 6 }, () => 'true|1'))
    await context.close()
  })

  test('the art: a sticker with a 2 px ink outline, a cork, and the group name as its label in the serif', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    await enterTiles(page)
    const art = await page.locator('#skills [data-potion-group]').evaluateAll((groups) =>
      groups.map((g) => {
        const svg = g.querySelector('svg.potion')
        const glass = svg?.querySelector('[data-potion-glass]')
        const label = g.querySelector('h3')
        const box = svg?.getBoundingClientRect()
        const glassBox = glass?.getBoundingClientRect()
        const cs = glass ? getComputedStyle(glass) : null
        return {
          hidden: svg?.getAttribute('aria-hidden'),
          focusable: svg?.getAttribute('focusable'),
          stroke: cs?.stroke,
          // the outline as drawn on screen: the stroke does not scale with the picture
          outline: cs ? `${cs.strokeWidth}|${cs.vectorEffect}` : '',
          shadow: Boolean(svg?.querySelector('[data-potion-shadow]')),
          cork: Boolean(svg?.querySelector('[data-potion-cork]')),
          stars: svg?.querySelectorAll('[data-potion-puff]').length ?? 0,
          width: Math.round(box?.width ?? 0),
          glass: Math.round(glassBox?.width ?? 0),
          serif: label ? getComputedStyle(label).fontFamily : '',
          text: (g.querySelector('svg.potion')?.textContent ?? '').trim(),
        }
      }),
    )
    expect(art).toHaveLength(6)
    for (const a of art) {
      expect(a.hidden).toBe('true')
      expect(a.focusable).toBe('false')
      expect(a.stroke, 'ink outline').toBe('rgb(20, 22, 27)')
      expect(a.outline).toBe('2px|non-scaling-stroke')
      expect(a.shadow, 'a hard ink shadow shape').toBe(true)
      expect(a.cork).toBe(true)
      expect(a.stars).toBeGreaterThanOrEqual(4)
      expect(a.width).toBeGreaterThanOrEqual(48)
      expect(a.glass).toBeGreaterThan(20)
      expect(a.serif).toContain('Young Serif')
      expect(a.text, 'no text inside the picture').toBe('')
    }
  })

  for (const width of WIDTHS) {
    const phone = width < 768
    test(`the burst at ${String(width)}px: tiles fly out once and end exactly in their layout boxes, nothing shifts, still within 5 s`, async ({ browser }) => {
      test.setTimeout(90_000)
      const want = await layoutBoxes(browser, width)
      const context = await browser.newContext(options(width))
      const page = await context.newPage()
      await page.goto('/?debug=magic')
      await page.evaluate(() => document.fonts.ready)
      await waitForMotion(page)
      // not seen yet: every group waits corked, its tiles hidden where they will stand
      expect(await potionStates(page)).toEqual(Array.from({ length: 6 }, () => 'corked'))
      const waiting = await tiles(page)
      expect(waiting.filter((t) => t.opacity !== 0).map((t) => t.name), 'hidden until their potion opens').toEqual([])
      expect(waiting.filter((t) => !identity(t.transform)).map((t) => t.name), 'not moved while they wait').toEqual([])
      const hrefs = (): Promise<(string | null)[]> => page.locator('#skills a').evaluateAll((els) => els.map((el) => el.getAttribute('href')))
      const links = await hrefs()
      // watch: each group's states with their times, layout shifts in the tiles, sideways scroll on every frame
      await page.evaluate(() => {
        const w = window as unknown as { __potion: { log: { id: string; state: string; t: number }[]; shift: number; sideways: number; moved: number } }
        w.__potion = { log: [], shift: 0, sideways: 0, moved: 0 }
        const root = document.getElementById('skills')
        if (!root) throw new Error('no #skills')
        new MutationObserver((records) => {
          for (const r of records) {
            const el = r.target as Element
            w.__potion.log.push({ id: el.closest('section')?.id ?? '', state: el.getAttribute('data-potion') ?? '', t: performance.now() })
          }
        }).observe(root, { attributes: true, attributeFilter: ['data-potion'], subtree: true })
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean; sources?: { node: Node | null }[] }[]) {
            if (!e.hadRecentInput && (e.sources ?? []).some((s) => s.node && root.contains(s.node))) w.__potion.shift += e.value
          }
        }).observe({ type: 'layout-shift', buffered: false })
        const tick = (): void => {
          w.__potion.sideways = Math.max(w.__potion.sideways, document.documentElement.scrollWidth - document.documentElement.clientWidth)
          for (const el of root.querySelectorAll('.topic-tile')) {
            const t = getComputedStyle(el).transform
            if (t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)') {
              w.__potion.moved++
              break
            }
          }
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
      await enterTiles(page)
      const entered = Date.now()
      // 5 s after the tiles came into view: everything that was seen is open and still
      await page.waitForTimeout(5000 - (Date.now() - entered))
      const after = await tiles(page)
      const seenGroups = after.filter((t) => t.group !== 'corked')
      expect(seenGroups.length, 'groups came into view').toBeGreaterThan(0)
      expect(seenGroups.filter((t) => t.group !== 'open').map((t) => `${t.name}: ${t.group}`), 'no burst still running').toEqual([])
      expect(seenGroups.filter((t) => t.opacity !== 1 || !identity(t.transform)).map((t) => `${t.name} ${t.transform} ${String(t.opacity)}`), 'every tile shown and at rest').toEqual([])
      const still = await tiles(page)
      await page.waitForTimeout(400)
      expect(await tiles(page), 'nothing moves any more').toEqual(still)
      const watch = await page.evaluate(() => (window as unknown as { __potion: { log: { id: string; state: string; t: number }[]; shift: number; sideways: number; moved: number } }).__potion)
      expect(watch.moved, 'frames on which a tile was in flight').toBeGreaterThan(10)
      expect(watch.shift, 'layout shift in the tiles (CLS)').toBe(0)
      expect(watch.sideways, 'sideways scroll during the burst').toBeLessThanOrEqual(0)
      // each group: corked, bursting, open, once; and its burst within the limit
      const limit = phone ? 1500 : 2500
      const groups = [...new Set(watch.log.map((l) => l.id))]
      expect(groups.length).toBeGreaterThan(0)
      for (const id of groups) {
        const mine = watch.log.filter((l) => l.id === id)
        expect(mine.map((l) => l.state), id).toEqual(['bursting', 'open'])
        const took = (mine[1]?.t ?? 0) - (mine[0]?.t ?? 0)
        expect(took, `${id} burst for ${String(Math.round(took))} ms`).toBeLessThanOrEqual(limit)
        expect(took, `${id}: a real burst`).toBeGreaterThan(400)
      }
      // the rest of the groups, one screen at a time, then every tile against the layout
      for (let i = 0; i < 12 && (await potionStates(page)).some((s) => s !== 'open'); i++) {
        await page.evaluate(() => {
          window.scrollBy({ top: window.innerHeight * 0.6, behavior: 'instant' })
        })
        await page.waitForTimeout(phone ? 1700 : 2700)
      }
      expect(await potionStates(page)).toEqual(Array.from({ length: 6 }, () => 'open'))
      const done = await tiles(page)
      expect(done).toHaveLength(want.length)
      for (const [i, box] of want.entries()) {
        const t = done[i]
        if (!t) throw new Error('a tile is missing')
        expect(t.name).toBe(box.name)
        for (const key of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(t[key] - box[key]), `${box.name} ${key}: ${String(t[key])} against ${String(box[key])}`).toBeLessThanOrEqual(1)
        expect(t.opacity, box.name).toBe(1)
        expect(identity(t.transform), `${box.name} at rest`).toBe(true)
      }
      const total = await page.evaluate(() => (window as unknown as { __potion: { log: { id: string; state: string }[]; shift: number; sideways: number } }).__potion)
      expect(total.shift, 'layout shift over the whole section').toBe(0)
      expect(total.sideways).toBeLessThanOrEqual(0)
      expect(total.log.filter((l) => l.state === 'bursting').map((l) => l.id).sort(), 'six bursts, one a group').toEqual(CATEGORIES.map((c) => `group-${c.id}`).sort())
      expect(await hrefs(), 'the links are the same links').toEqual(links)
      // once a page load: away and back, nothing bursts again
      await page.evaluate(() => {
        window.scrollTo({ top: 0, behavior: 'instant' })
      })
      await page.waitForTimeout(600)
      await enterTiles(page)
      await page.waitForTimeout(1200)
      const again = await page.evaluate(() => (window as unknown as { __potion: { log: { state: string }[] } }).__potion.log.filter((l) => l.state === 'bursting').length)
      expect(again, 'no second burst').toBe(6)
      // and the canvas asks for no frame once he has settled (nothing of the burst keeps it drawing)
      const frames = async (): Promise<number> => {
        const read = (): Promise<number> => page.evaluate(() => (window as unknown as { __magic?: { frames: number } }).__magic?.frames ?? -1)
        const a = await read()
        await page.waitForTimeout(500)
        return (await read()) - a
      }
      await expect.poll(frames, { timeout: 12_000, message: 'no canvas frame once the page is still' }).toBe(0)
      await context.close()
    })
  }

  test('a tile reached by keyboard before its potion opened is shown at once', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await waitForMotion(page)
    expect(await potionStates(page)).toEqual(Array.from({ length: 6 }, () => 'corked'))
    const link = page.locator('#skills a[data-graph-node="festivent"]')
    await link.focus()
    await expect(link).toBeFocused()
    // its own group opens without a burst: the focused tile is never an invisible one
    const state = await link.evaluate((el) => ({ opacity: getComputedStyle(el).opacity, transform: getComputedStyle(el).transform, group: el.closest('[data-potion-group]')?.getAttribute('data-potion') }))
    expect(state).toEqual({ opacity: '1', transform: 'none', group: 'open' })
  })

  test('tiles already on screen when the motion layer starts are never hidden; their potions just open', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    // the motion layer waits (its chunk is held) until the tiles are on screen
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(/\/assets\/sections-[^/]*\.js$/, async (route) => {
      await gate
      await route.continue()
    })
    await page.addInitScript(() => {
      const w = window as unknown as { __hidden: number }
      w.__hidden = 0
      const tick = (): void => {
        for (const el of document.querySelectorAll('#skills .topic-tile')) {
          const r = el.getBoundingClientRect()
          if (r.bottom > 0 && r.top < window.innerHeight && Number(getComputedStyle(el).opacity) < 1) w.__hidden++
        }
        requestAnimationFrame(tick)
      }
      document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(tick))
    })
    await page.goto('/')
    await enterTiles(page)
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => document.documentElement.classList.contains('lenis')), 'the motion layer has not started yet').toBe(false)
    release()
    await waitForMotion(page)
    await page.waitForTimeout(2500)
    expect(await page.evaluate(() => (window as unknown as { __hidden: number }).__hidden), 'frames on which a tile on screen was hidden').toBe(0)
    const states = await potionStates(page)
    expect(states.slice(0, 3), 'the first row was on screen: open').toEqual(['open', 'open', 'open'])
  })

  for (const mode of ['reduced motion', 'Save-Data'] as const) {
    test(`${mode}: no burst, the potions stay corked and every tile is in its place`, async ({ browser }) => {
      const context = await browser.newContext({ ...options(1440), ...(mode === 'reduced motion' ? { reducedMotion: 'reduce' as const } : {}) })
      const page = await context.newPage()
      if (mode === 'Save-Data') {
        await page.addInitScript(() => {
          Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true })
        })
      }
      await page.goto('/')
      if (mode === 'Save-Data') await waitForMotion(page)
      else await page.waitForTimeout(2500)
      await page.evaluate(() => {
        const w = window as unknown as { __bad: string[] }
        w.__bad = []
        const tick = (): void => {
          for (const el of document.querySelectorAll('#skills .topic-tile')) {
            const cs = getComputedStyle(el)
            if (cs.opacity !== '1' || (cs.transform !== 'none' && cs.transform !== 'matrix(1, 0, 0, 1, 0, 0)')) w.__bad.push((el.textContent ?? '').trim())
          }
          if (document.querySelector('#skills [data-potion]')) w.__bad.push('a potion state was set')
          requestAnimationFrame(tick)
        }
        tick()
      })
      await enterTiles(page)
      await page.waitForTimeout(1500)
      await page.evaluate(() => {
        window.scrollBy({ top: window.innerHeight * 0.7, behavior: 'instant' })
      })
      await page.waitForTimeout(1500)
      expect(await page.evaluate(() => [...new Set((window as unknown as { __bad: string[] }).__bad)])).toEqual([])
      const corks = await page.locator('#skills [data-potion-cork]').evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity))
      expect(corks).toEqual(Array.from({ length: 6 }, () => '1'))
      const stars = await page.locator('#skills [data-potion-puff]').evaluateAll((els) => els.filter((el) => el.checkVisibility({ opacityProperty: true })).length)
      expect(stars, 'no star shows').toBe(0)
      await context.close()
    })
  }
})

/**
 * Round 5, part A (GPT-6.2 Sol re-review, 2026-12-07): focus during a burst, the background and exit guard, one
 * 5 s budget for the automatic bursts of a page load, and nothing inline left behind.
 */
test.describe('round 5: the bursts end when they should and leave nothing behind', () => {
  interface Log {
    id: string
    state: string
    t: number
  }
  /** Records every potion state change with its time (window.__log). */
  const watchStates = (page: Page): Promise<void> =>
    page.evaluate(() => {
      const w = window as unknown as { __log: { id: string; state: string; t: number }[] }
      w.__log = []
      const root = document.getElementById('skills')
      if (!root) throw new Error('no #skills')
      new MutationObserver((records) => {
        for (const r of records) {
          const el = r.target as Element
          if (el.hasAttribute('data-potion-group')) w.__log.push({ id: el.id, state: el.getAttribute('data-potion') ?? '', t: performance.now() })
        }
      }).observe(root, { attributes: true, attributeFilter: ['data-potion'], subtree: true })
    })
  const readLog = (page: Page): Promise<Log[]> => page.evaluate(() => (window as unknown as { __log: Log[] }).__log)
  /** A group is bursting and one of its tiles is off its place. */
  const midBurst = (page: Page, id = 'group-frontend'): Promise<unknown> =>
    page.waitForFunction(
      (group) => {
        const g = document.getElementById(group)
        const tile = g?.querySelector('.topic-tile')
        return g?.getAttribute('data-potion') === 'bursting' && tile !== null && tile !== undefined && getComputedStyle(tile).transform !== 'none'
      },
      id,
      { timeout: 5000, polling: 'raf' },
    )
  /** What is left inline in the tiles and the potions: style attributes, and what GSAP writes on SVG parts. */
  const inlineLeft = (page: Page, scope = '#skills [data-potion-group]'): Promise<string[]> =>
    page.evaluate((selector) => {
      const out: string[] = []
      for (const group of document.querySelectorAll(selector)) {
        for (const el of [group, ...group.querySelectorAll('*')]) {
          const name = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}.${(el.getAttribute('class') ?? '').split(' ')[0] ?? ''}`
          if (el.hasAttribute('style')) out.push(`${name} style="${el.getAttribute('style') ?? ''}"`)
          if (el.hasAttribute('data-svg-origin')) out.push(`${name} data-svg-origin`)
          if (el.closest('svg.potion') && el.hasAttribute('transform')) out.push(`${name} transform="${el.getAttribute('transform') ?? ''}"`)
        }
      }
      return out
    }, scope)
  const start = async (browser: Browser, width: number): Promise<Page> => {
    const context = await browser.newContext(options(width))
    const page = await context.newPage()
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    await waitForMotion(page)
    expect(await potionStates(page)).toEqual(Array.from({ length: 6 }, () => 'corked'))
    await watchStates(page)
    return page
  }

  test('A1. Tab onto a tile while its potion is bursting: the burst ends at once, the tile stands in its layout box with its focus ring', async ({ browser }) => {
    const want = await layoutBoxes(browser, 1440)
    const page = await start(browser, 1440)
    await enterTiles(page)
    await midBurst(page)
    // keyboard focus, as a visitor gets it: from the last stop before the group, Tab until a tile has it
    await page.evaluate(() => {
      const group = document.getElementById('group-frontend')
      if (!group) throw new Error('no group')
      const stops = [...document.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')].filter(
        (el) => el.checkVisibility({ visibilityProperty: true }) && !el.closest('[inert]') && Boolean(el.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING) && !group.contains(el),
      )
      stops[stops.length - 1]?.focus({ preventScroll: true })
    })
    let got = { tile: false, name: '', group: '', opacity: '', transform: '', x: 0, y: 0, w: 0, h: 0, ring: '', seen: false, style: null as string | null, others: [] as string[] }
    for (let i = 0; i < 3 && !got.tile; i++) {
      await page.keyboard.press('Tab')
      got = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement
        const cs = getComputedStyle(el)
        const r = el.getBoundingClientRect()
        const group = el.closest('[data-potion-group]')
        return {
          tile: el.classList.contains('topic-tile'),
          name: (el.textContent ?? '').trim(),
          group: group?.getAttribute('data-potion') ?? '',
          opacity: cs.opacity,
          transform: cs.transform,
          x: r.left + window.scrollX,
          y: r.top + window.scrollY,
          w: r.width,
          h: r.height,
          ring: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`,
          seen: el.matches(':focus-visible'),
          style: el.getAttribute('style'),
          others: [...(group?.querySelectorAll('.topic-tile') ?? [])].filter((t) => getComputedStyle(t).opacity !== '1' || getComputedStyle(t).transform !== 'none').map((t) => (t.textContent ?? '').trim()),
        }
      })
    }
    expect(got.tile, 'Tab reached a tile').toBe(true)
    const box = want.find((b) => b.name === got.name)
    if (!box) throw new Error(`no layout box for ${got.name}`)
    expect(got.group, 'its group is open: the burst was ended').toBe('open')
    expect({ opacity: got.opacity, transform: got.transform, style: got.style }, 'shown, at rest, nothing inline').toEqual({ opacity: '1', transform: 'none', style: null })
    for (const key of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(got[key] - box[key]), `${got.name} ${key}: ${String(got[key])} against ${String(box[key])}`).toBeLessThanOrEqual(1)
    expect(got.seen, ':focus-visible').toBe(true)
    expect(got.ring, 'the focus ring: 2 px, the blue').toBe('solid 2px rgb(38, 65, 158)')
    expect(got.others, 'every tile of the group snapped to its place').toEqual([])
    await page.context().close()
  })

  test('A2. the tab goes to the background in the middle of a burst: every burst ends at once, and a group that comes into view meanwhile opens without one', async ({ browser }) => {
    const page = await start(browser, 1440)
    await enterTiles(page)
    await midBurst(page)
    const hide = (hidden: boolean): Promise<void> =>
      page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') })
        document.dispatchEvent(new Event('visibilitychange'))
      }, hidden)
    await hide(true)
    const states = await potionStates(page)
    expect(states.filter((s) => s === 'bursting'), 'no burst runs in a hidden tab').toEqual([])
    const seen = (await tiles(page)).filter((t) => t.group === 'open')
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.filter((t) => t.opacity !== 1 || !identity(t.transform)).map((t) => t.name), 'their tiles stand in place').toEqual([])
    // the rest of the groups come into view while the tab is hidden: open, never bursting
    const before = (await readLog(page)).length
    for (let i = 0; i < 6 && (await potionStates(page)).some((s) => s === 'corked'); i++) {
      await page.evaluate(() => {
        window.scrollBy({ top: window.innerHeight * 0.6, behavior: 'instant' })
      })
      await page.waitForTimeout(300)
    }
    expect(await potionStates(page)).toEqual(Array.from({ length: 6 }, () => 'open'))
    expect((await readLog(page)).slice(before).filter((l) => l.state === 'bursting').map((l) => l.id), 'bursts started in the hidden tab').toEqual([])
    expect((await tiles(page)).filter((t) => t.opacity !== 1 || !identity(t.transform)).map((t) => t.name)).toEqual([])
    await page.context().close()
  })

  test('A2. the tiles leave the view in the middle of a burst: it ends at once', async ({ browser }) => {
    const page = await start(browser, 1440)
    await enterTiles(page)
    await midBurst(page)
    const left = await page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: 'instant' })
      return performance.now()
    })
    await page.waitForTimeout(300)
    const log = await readLog(page)
    expect((await potionStates(page)).filter((s) => s === 'bursting'), 'no burst runs out of view').toEqual([])
    const started = log.filter((l) => l.state === 'bursting').map((l) => l.id)
    expect(started.length).toBeGreaterThan(0)
    for (const id of started) {
      const end = log.find((l) => l.id === id && l.state === 'open')
      expect(end, `${id} was ended`).toBeDefined()
      expect((end?.t ?? 0) - left, `${id} ended within 250 ms of leaving the view`).toBeLessThan(250)
    }
    expect((await tiles(page)).filter((t) => t.group === 'open' && (t.opacity !== 1 || !identity(t.transform))).map((t) => t.name)).toEqual([])
    await page.context().close()
  })

  for (const width of WIDTHS) {
    test(`A2. one budget at ${String(width)}px: the automatic bursts of a page load move for 5 s at most, all six groups together`, async ({ browser }) => {
      test.setTimeout(90_000)
      const page = await start(browser, width)
      await enterTiles(page)
      for (let i = 0; i < 14 && (await potionStates(page)).some((s) => s !== 'open'); i++) {
        await page.waitForTimeout(width < 768 ? 1700 : 2700)
        await page.evaluate(() => {
          window.scrollBy({ top: window.innerHeight * 0.6, behavior: 'instant' })
        })
      }
      await page.waitForTimeout(2700)
      expect(await potionStates(page)).toEqual(Array.from({ length: 6 }, () => 'open'))
      const log = await readLog(page)
      // the time during which at least one group was bursting
      const spans = CATEGORIES.map((c) => {
        const mine = log.filter((l) => l.id === `group-${c.id}`)
        const from = mine.find((l) => l.state === 'bursting')
        const to = mine.find((l) => l.state === 'open')
        return from && to ? { from: from.t, to: to.t } : null
      }).filter((s) => s !== null)
      spans.sort((a, b) => a.from - b.from)
      let moving = 0
      let until = -Infinity
      for (const s of spans) {
        moving += Math.max(0, s.to - Math.max(s.from, until))
        until = Math.max(until, s.to)
      }
      expect(spans.length, 'every group still gets its burst').toBe(6)
      expect(moving, `the bursts moved for ${String(Math.round(moving))} ms in all`).toBeLessThanOrEqual(5000)
      await page.context().close()
    })
  }

  test('A2. the layer is taken down in the middle of a burst (the window crosses a breakpoint): nothing is left running or inline', async ({ browser }) => {
    const page = await start(browser, 1440)
    await enterTiles(page)
    await midBurst(page)
    await page.setViewportSize({ width: 700, height: 900 })
    await page.waitForTimeout(400)
    const seen = (await tiles(page)).filter((t) => t.group === 'open')
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.filter((t) => t.opacity !== 1 || !identity(t.transform)).map((t) => t.name)).toEqual([])
    expect(await inlineLeft(page, '#skills [data-potion="open"]')).toEqual([])
    await page.context().close()
  })

  test('A3. after a burst nothing inline is left: no style attribute and no SVG origin or transform on a tile or a potion part', async ({ browser }) => {
    const page = await start(browser, 1440)
    await enterTiles(page)
    await midBurst(page)
    await expect.poll(async () => (await potionStates(page)).filter((s) => s === 'bursting').length, { timeout: 5000 }).toBe(0)
    expect((await potionStates(page)).filter((s) => s === 'open').length).toBeGreaterThan(0)
    expect(await inlineLeft(page)).toEqual([])
    await page.context().close()
  })

  // ---- part B (owner, 2026-12-07): the potion is a button; a click or Enter plays its group's pop-out again

  test('B4. each potion is a button named after its group, a 44 px target, with a colour change only on hover', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    for (const c of CATEGORIES) {
      const button = page.locator(`#group-${c.id}`).getByRole('button', { name: `Shake the ${c.label} potion`, exact: true })
      await expect(button).toHaveCount(1)
      await expect(button).toHaveAttribute('type', 'button')
      // the drawing inside stays decoration
      expect(await button.locator('svg.potion').getAttribute('aria-hidden')).toBe('true')
      const box = await button.boundingBox()
      expect(box?.width ?? 0, `${c.id}: a 44 px target`).toBeGreaterThanOrEqual(44)
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
    }
    expect(await page.locator('#skills button').count(), 'the six potions are the only buttons in the tiles').toBe(6)
    const button = page.getByRole('button', { name: 'Shake the Frontend potion' })
    await button.scrollIntoViewIfNeeded()
    await page.waitForTimeout(2600)
    const look = (): Promise<{ box: string; lip: string }> =>
      button.evaluate((el) => {
        const r = el.getBoundingClientRect()
        const lip = el.querySelector('.potion-lip')
        return { box: `${String(r.left)},${String(r.top)} ${String(r.width)}x${String(r.height)} ${getComputedStyle(el).transform}`, lip: lip ? getComputedStyle(lip).fill : '' }
      })
    const rest = await look()
    expect(rest.lip).toBe('rgb(255, 255, 255)')
    await button.hover()
    await page.waitForTimeout(400)
    const over = await look()
    expect(over.box, 'hover never moves the box').toBe(rest.box)
    expect(over.lip, 'the lip turns blue').toBe('rgb(38, 65, 158)')
  })

  for (const width of [1440, 390] as const) {
    test(`B4. a ${width < 768 ? 'tap' : 'click'} on a potion at ${String(width)}px, after every group has had its own burst: its tiles fly out again and end in their layout boxes, within 2.5 s`, async ({ browser }) => {
      test.setTimeout(90_000)
      const want = await layoutBoxes(browser, width)
      const page = await start(browser, width)
      await enterTiles(page)
      // every group has its automatic burst first, so the budget of the page load is used
      for (let i = 0; i < 14 && (await potionStates(page)).some((s) => s !== 'open'); i++) {
        await page.waitForTimeout(width < 768 ? 1700 : 2700)
        await page.evaluate(() => {
          window.scrollBy({ top: window.innerHeight * 0.6, behavior: 'instant' })
        })
      }
      await page.waitForTimeout(2700)
      expect(await potionStates(page)).toEqual(Array.from({ length: 6 }, () => 'open'))
      const id = width < 768 ? 'group-ventures' : 'group-frontend'
      const button = page.locator(`#${id}`).getByRole('button', { name: /^Shake the .+ potion$/ })
      await button.scrollIntoViewIfNeeded()
      await page.evaluate(() => {
        window.scrollBy({ top: -120, behavior: 'instant' })
      })
      await page.waitForTimeout(300)
      await page.evaluate(() => {
        ;(window as unknown as { __log: unknown[] }).__log.length = 0
      })
      if (width < 768) await button.tap()
      else await button.click()
      // a real fly-out: a tile leaves its place
      await midBurst(page, id)
      await expect(page.locator(`#${id}`)).toHaveAttribute('data-potion', 'open', { timeout: 4000 })
      const log = (await readLog(page)).filter((l) => l.id === id)
      expect(log.map((l) => l.state)).toEqual(['bursting', 'open'])
      const took = (log[1]?.t ?? 0) - (log[0]?.t ?? 0)
      expect(took, `the replay took ${String(Math.round(took))} ms`).toBeLessThanOrEqual(2500)
      expect(took, 'a real burst').toBeGreaterThan(400)
      expect((await readLog(page)).filter((l) => l.id !== id), 'no other group moved').toEqual([])
      // every tile exactly where the layout has it
      const now = await tiles(page)
      expect(now).toHaveLength(want.length)
      for (const [i, t] of now.entries()) {
        const w = want[i]
        if (!w) throw new Error('no box')
        expect(t.name).toBe(w.name)
        expect(Math.abs(t.x - w.x), `${t.name} x`).toBeLessThanOrEqual(0.5)
        expect(Math.abs(t.y - w.y), `${t.name} y`).toBeLessThanOrEqual(0.5)
        expect(Math.abs(t.w - w.w), `${t.name} width`).toBeLessThanOrEqual(0.5)
        expect(identity(t.transform), `${t.name} carries no transform`).toBe(true)
        expect(t.opacity).toBe(1)
      }
      expect(await inlineLeft(page), 'nothing inline is left').toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'no sideways scroll').toBeLessThanOrEqual(0)
      await page.context().close()
    })
  }

  test('B4. keyboard: Tab reaches a potion, it shows its focus ring, and Enter and Space each play its pop-out again', async ({ browser }) => {
    const page = await start(browser, 1440)
    await enterTiles(page)
    await expect(page.locator('#group-backend')).toHaveAttribute('data-potion', 'open', { timeout: 8000 })
    // from the last Frontend link, Tab lands on the Backend potion
    await page.locator('#group-frontend a.topic-tile').last().focus()
    await page.keyboard.press('Tab')
    const button = page.getByRole('button', { name: 'Shake the Backend potion' })
    await expect(button).toBeFocused()
    const ring = await button.evaluate((el) => ({ style: getComputedStyle(el).outlineStyle, width: getComputedStyle(el).outlineWidth, color: getComputedStyle(el).outlineColor }))
    expect(ring).toEqual({ style: 'solid', width: '2px', color: 'rgb(38, 65, 158)' })
    for (const key of ['Enter', 'Space']) {
      await page.evaluate(() => {
        ;(window as unknown as { __log: unknown[] }).__log.length = 0
      })
      await page.keyboard.press(key)
      await midBurst(page, 'group-backend')
      await expect(page.locator('#group-backend')).toHaveAttribute('data-potion', 'open', { timeout: 4000 })
      expect((await readLog(page)).map((l) => `${l.id} ${l.state}`), key).toEqual(['group-backend bursting', 'group-backend open'])
      await expect(button, 'focus stays on the potion').toBeFocused()
    }
    expect(await inlineLeft(page)).toEqual([])
    await page.context().close()
  })

  test('B4. one group at a time: a click on another potion ends the first replay at once, a second click on the same potion starts it again, and the tab going to the background ends it', async ({ browser }) => {
    const want = await layoutBoxes(browser, 1440)
    const page = await start(browser, 1440)
    await enterTiles(page)
    await expect(page.locator('#group-ai')).toHaveAttribute('data-potion', 'open', { timeout: 8000 })
    const frontend = page.getByRole('button', { name: 'Shake the Frontend potion' })
    const backend = page.getByRole('button', { name: 'Shake the Backend potion' })
    await frontend.click()
    await midBurst(page, 'group-frontend')
    await backend.click()
    expect(await page.locator('#group-frontend').getAttribute('data-potion'), 'the first replay ended with the click').toBe('open')
    await midBurst(page, 'group-backend')
    expect(await inlineLeft(page, '#group-frontend'), 'and left nothing inline').toEqual([])
    // the same potion again, in the middle of its replay: it starts over from the mouth
    const far = (): Promise<number> =>
      page.evaluate(() => {
        const tile = document.querySelector('#group-backend .topic-list li:first-child .topic-tile')
        if (!tile) throw new Error('no tile')
        const m = new DOMMatrixReadOnly(getComputedStyle(tile).transform)
        return Math.hypot(m.e, m.f)
      })
    await page.waitForTimeout(700)
    const late = await far()
    const again = performance.now()
    await backend.click()
    const fresh = await far()
    expect(fresh, `its first tile is back at the mouth (${String(Math.round(late))} px from its place before, ${String(Math.round(fresh))} px now)`).toBeGreaterThan(late + 10)
    await expect(page.locator('#group-backend')).toHaveAttribute('data-potion', 'open', { timeout: 4000 })
    expect(performance.now() - again, 'the restarted replay ends within 2.5 s').toBeLessThanOrEqual(2500 + 400)
    // a replay ends at once when the tab goes to the background
    await frontend.click()
    await midBurst(page, 'group-frontend')
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    const states = await potionStates(page)
    expect(states.slice(0, 3), 'the first row: open').toEqual(['open', 'open', 'open'])
    expect(states.filter((x) => x === 'bursting'), 'nothing bursts in a hidden tab').toEqual([])
    const now = await tiles(page)
    for (const [i, t] of now.entries()) {
      const w = want[i]
      if (!w || i >= 13 + 11) continue
      expect(Math.abs(t.x - w.x), `${t.name} x`).toBeLessThanOrEqual(0.5)
      expect(Math.abs(t.y - w.y), `${t.name} y`).toBeLessThanOrEqual(0.5)
      expect(identity(t.transform), `${t.name} carries no transform`).toBe(true)
    }
    expect(await inlineLeft(page)).toEqual([])
    await page.context().close()
  })
})
