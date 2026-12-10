import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { EMAIL, GITHUB, LINKEDIN, WHATSAPP } from '../src/content/contact.ts'
import { experience } from '../src/content/experience.ts'
import { HERO_STACK, LOGO_HEX } from '../src/content/logos.ts'
import { profile } from '../src/content/profile.ts'
import { projects } from '../src/content/projects.ts'
import { sections } from '../src/content/sections.ts'
import { TOPIC_MARK } from '../src/content/topicMarks.ts'
import { CATEGORY_COLOR } from '../src/graph/palette.ts'
import { graph } from '../src/knowledge/graph.ts'
import { enter, test, WITH_INTRO } from './helpers.ts'

const WIDTHS = [320, 375, 390, 768, 1024, 1440, 1920]
/** '#FF2D20' as the browser reports a computed colour: 'rgb(255, 45, 32)'. */
const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((i) => String(Number.parseInt(hex.slice(i, i + 2), 16))).join(', ')})`
const decode = (s: string): string => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')

test.describe('server HTML (no JavaScript)', () => {
  test('already contains the name, every section heading and every job', async ({ request }) => {
    const res = await request.get('/')
    expect(res.status()).toBe(200)
    const html = decode(await res.text())
    expect(html).toMatch(/<h1[^>]*>[\s\S]*Safwan Hakim[\s\S]*<\/h1>/)
    for (const s of sections) expect(html, `section #${s.id}`).toMatch(new RegExp(`id="${s.id}"`))
    const headings = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => m[1]?.replace(/<[^>]+>/g, '').trim())
    expect(headings.length).toBeGreaterThanOrEqual(sections.length - 1)
    for (const h of headings) expect(h?.length).toBeGreaterThan(3)
    for (const job of experience) {
      expect(html).toContain(job.title)
      for (const duty of job.duties) expect(html).toContain(duty)
    }
    expect(html).toContain('<link rel="canonical" href="https://safwanhakim.com/"')
    expect(html).toContain('"@type":"Person"')
  })

  test('the page reads without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Safwan Hakim')
    await expect(page.getByRole('heading', { name: 'Where I have worked.' })).toBeVisible()
    await context.close()
  })
})

test.describe('layout', () => {
  for (const width of WIDTHS) {
    test(`no horizontal overflow at ${String(width)}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      const overflow = await page.evaluate(() => {
        const doc = document.documentElement
        const wide = [...document.querySelectorAll<HTMLElement>('body *')]
          .filter((el) => el.getBoundingClientRect().right > doc.clientWidth + 1 && getComputedStyle(el).position !== 'fixed')
          .filter((el) => !el.closest('.sr-only, [hidden]'))
          .slice(0, 5)
          .map((el) => `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 60)}`)
        return { scroll: doc.scrollWidth, client: doc.clientWidth, wide }
      })
      expect(overflow.scroll, overflow.wide.join('\n')).toBeLessThanOrEqual(overflow.client)
    })
  }
})

test.describe('the floating header (1440)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('gets a solid white ground with a hairline once the page has scrolled; nothing in it moves', async ({ page }) => {
    await page.goto('/')
    const header = page.locator('header.hd')
    const read = () =>
      header.evaluate((el) => {
        const cs = getComputedStyle(el)
        const box = (r: DOMRect): string => [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(',')
        return {
          ground: cs.backgroundColor,
          hairline: cs.boxShadow,
          header: box(el.getBoundingClientRect()),
          parts: [...el.children].filter((c) => c.getClientRects().length > 0).map((c) => box(c.getBoundingClientRect())),
        }
      })
    // at the very top it floats, as in the mock: no ground
    const top = await read()
    expect(top.ground).toBe('rgba(0, 0, 0, 0)')
    expect(top.hairline).toBe('none')

    await page.evaluate(() => window.scrollTo({ top: 700, behavior: 'instant' }))
    await expect.poll(async () => (await read()).ground).toBe('rgb(255, 255, 255)')
    const scrolled = await read()
    // the hairline is the line token (#dcdfe6), one pixel under the bar
    expect(scrolled.hairline).toMatch(/^rgb\(220, 223, 230\) 0px 1px 0px 0px$/)
    // no layout shift: the header and each of its parts are where they were, the same size
    expect(scrolled.header).toBe(top.header)
    expect(scrolled.parts).toEqual(top.parts)
    // the bar spans the page and is really on top: page content under it is not what a click would reach
    const bar = await header.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const hit = document.elementFromPoint(200, r.top + r.height / 2)
      return { left: r.left, right: r.right, top: r.top, width: document.documentElement.clientWidth, covers: hit === el }
    })
    expect(bar.left).toBe(0)
    expect(bar.top).toBe(0)
    expect(bar.right).toBe(bar.width)
    expect(bar.covers, 'the gap between the seal and the nav is the bar, not the page').toBe(true)

    // back at the top it floats again
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await expect.poll(async () => (await read()).ground).toBe('rgba(0, 0, 0, 0)')
  })
})

test.describe('navigation', () => {
  // Owner, 2026-12-07: there is no section navigation, on any width. These replace 'desktop nav links scroll to
  // their sections' and 'mobile menu opens and closes with the keyboard and Escape'.
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`${vp.width}px: the header has no section list and no Menu button, only the seal, the two toggles and the button`, async ({ page }) => {
      await page.setViewportSize(vp)
      await page.goto('/')
      const header = page.locator('header.hd')
      await expect(header).toHaveCount(1)
      await expect(header.locator('nav, ul, ol, [role="navigation"], [role="list"]')).toHaveCount(0)
      await expect(page.getByRole('navigation')).toHaveCount(0)
      await expect(page.getByRole('button', { name: /menu|close/i })).toHaveCount(0)
      await expect(page.locator('#mobile-menu, .hd-menu, .hd-sheet, .hd-nav')).toHaveCount(0)
      // what it holds, in order
      const items = await header.locator('a, button').evaluateAll((els) =>
        els.map((el) => `${el.tagName.toLowerCase()}:${el.getAttribute('aria-label') ?? (el.textContent ?? '').trim()}`),
      )
      expect(items).toEqual(['a:SH, Safwan Hakim, back to top', 'button:Sound on', 'button:Dark mode', 'a:Start a project'])
      for (const el of await header.locator('a, button').all()) await expect(el).toBeVisible()
      // no link to a section is left in it; the seal goes to the top
      expect(await header.locator('a[href*="#"]').evaluateAll((els) => els.map((el) => el.getAttribute('href')))).toEqual(['#home'])
    })

    test(`${vp.width}px: the tab order starts skip link, seal, sound, dark mode, Start a project`, async ({ browser }) => {
      // The page's own order, from the start of the document. With motion the intro opens on every load, on a
      // desktop and (since 2026-12-07) on a phone too, and hands focus to the skip link when it closes (the next
      // tests); so this runs the load that has no intro (reduced motion).
      const context = await browser.newContext({ viewport: vp, reducedMotion: 'reduce', ...(vp.width > 1000 ? {} : { isMobile: true, hasTouch: true }) })
      const page = await context.newPage()
      await page.goto('/')
      await expect(page.locator('html')).toHaveAttribute('data-intro', 'none')
      const order: string[] = []
      for (let i = 0; i < 5; i++) {
        await page.keyboard.press('Tab')
        order.push(await page.evaluate(() => {
          const el = document.activeElement
          return el?.getAttribute('aria-label') ?? (el?.textContent ?? '').trim()
        }))
      }
      expect(order).toEqual(['Skip to content', 'SH, Safwan Hakim, back to top', 'Sound on', 'Dark mode', 'Start a project'])
      // the next stop is in the page, not in the header
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest('main')))).toBe(true)
      await context.close()
    })
  }

  // Round 7 (GPT pre-deploy review): when the intro is left and nothing on the page had focus before it, focus
  // goes to the first stop of the page, the skip link. It went to the main landmark, so forward Tab skipped the
  // header. Every way out of the intro is walked.
  for (const way of ['the wizard is clicked (click to begin)', 'Skip intro is clicked', 'Escape is pressed', 'the wheel is turned'] as const) {
    test(`1440px, the intro left because ${way}: focus is on the skip link, and Tab goes seal, sound, dark mode, Start a project, then into the content`, async ({ browser }) => {
      test.setTimeout(60_000)
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: WITH_INTRO })
      const page = await context.newPage()
      await page.goto('/')
      await expect(page.locator('html')).toHaveAttribute('data-intro', 'shown')
      const dialog = page.getByRole('dialog', { name: /wizard summons Frosty/ })
      await expect(dialog).toBeVisible()
      if (way.startsWith('the wizard')) {
        await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
        await page.locator('[data-magic-wizard]').click()
      } else if (way.startsWith('Skip')) await page.getByRole('button', { name: 'Skip intro' }).click()
      else if (way.startsWith('Escape')) await page.keyboard.press('Escape')
      else await enter(page)
      await expect(dialog).toHaveCount(0, { timeout: 25_000 })
      const focused = (): Promise<string> =>
        page.evaluate(() => {
          const el = document.activeElement
          return el?.getAttribute('aria-label') ?? (el?.textContent ?? '').trim()
        })
      expect(await focused(), 'focus when the intro has gone').toBe('Skip to content')
      // The link shows itself while it has focus, on top of the seal. Left with a key, the visitor sees it. Left
      // with the mouse or the wheel, it holds the focus unseen, and clicks reach the seal under it, until a key
      // is pressed.
      const skip = page.getByRole('link', { name: 'Skip to content' })
      const shown = (): Promise<{ opacity: string; onTop: boolean }> =>
        skip.evaluate((el) => {
          const r = el.getBoundingClientRect()
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          return { opacity: getComputedStyle(el).opacity, onTop: hit === el || el.contains(hit) }
        })
      if (way.startsWith('Escape')) expect(await shown(), 'left with a key: the link is shown').toEqual({ opacity: '1', onTop: true })
      else {
        expect(await shown(), 'left with the mouse or the wheel: the link is not shown, and is not in the way').toEqual({ opacity: '0', onTop: false })
        await page.keyboard.press('Shift')
        expect(await shown(), 'a key is pressed: now it is shown').toEqual({ opacity: '1', onTop: true })
      }
      const order: string[] = []
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('Tab')
        order.push(await focused())
      }
      expect(order).toEqual(['SH, Safwan Hakim, back to top', 'Sound on', 'Dark mode', 'Start a project'])
      // the next stop is in the page, not in the header
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest('main')))).toBe(true)
      // and the way back ends on the skip link, which shows itself to the keyboard
      for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+Tab')
      await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
      await expect(page.getByRole('link', { name: 'Skip to content' })).toBeVisible()
      await context.close()
    })
  }

  for (const width of [320, 390]) {
    test(`${width}px: the two toggles sit in the bar itself, 44px, clear of the seal and the button, on a solid bar with a hairline`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/')
      const header = page.locator('header.hd')
      const boxes = await header.locator('.hd-logo, .snd, .thm, .hd-cta').evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          return { name: ['hd-logo', 'snd', 'thm', 'hd-cta'].find((c) => el.classList.contains(c)) ?? '', left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height }
        }),
      )
      expect(boxes.map((b) => b.name)).toEqual(['hd-logo', 'snd', 'thm', 'hd-cta'])
      const bar = await header.evaluate((el) => {
        const r = el.getBoundingClientRect()
        const cs = getComputedStyle(el)
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, bg: cs.backgroundColor, line: cs.borderBottomWidth, lineStyle: cs.borderBottomStyle, ground: getComputedStyle(document.body).backgroundColor }
      })
      for (const b of boxes) {
        expect(b.w, `${b.name} width`).toBeGreaterThanOrEqual(44)
        expect(b.h, `${b.name} height`).toBeGreaterThanOrEqual(44)
        // inside the bar and inside the screen
        expect(b.left, `${b.name} left`).toBeGreaterThanOrEqual(0)
        expect(b.right, `${b.name} right`).toBeLessThanOrEqual(width)
        expect(b.top, `${b.name} top`).toBeGreaterThanOrEqual(bar.top)
        expect(b.bottom, `${b.name} bottom`).toBeLessThanOrEqual(bar.bottom)
      }
      // left to right with air between them: none overlaps the next
      for (let i = 1; i < boxes.length; i++) {
        const [a, b] = [boxes[i - 1], boxes[i]]
        if (!a || !b) throw new Error('four stickers')
        expect(b.left - a.right, `${a.name} to ${b.name}`).toBeGreaterThanOrEqual(4)
      }
      // a solid bar (no see-through) across the screen, with the hairline under it
      expect(bar.bg).toBe(bar.ground)
      expect(bar.bg).not.toMatch(/rgba\(.*, 0\)|transparent/)
      expect(bar.line).toBe('1px')
      expect(bar.lineStyle).toBe('solid')
      expect(bar.left).toBe(0)
      expect(bar.right).toBe(width)
      // nothing scrolls sideways
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      // and they work from the bar: one tap each
      await page.locator('.hd .thm').click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      await expect(page.locator('.hd .thm')).toHaveAttribute('aria-pressed', 'true')
    })
  }

  test('deep links: every section id still lands on its section (and the two Knowledge anchors, #skills and #tech)', async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    for (const id of [...sections.filter((s) => s.id !== 'home').map((s) => s.id), 'skills', 'tech']) {
      await page.goto(`/#${id}`)
      await expect(page).toHaveURL(new RegExp(`#${id}$`))
      await expect
        .poll(
          async () =>
            page.locator(`#${id}`).evaluate((el) => {
              const top = Math.round(el.getBoundingClientRect().top)
              const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
              return (top >= 0 && top < 200) || (atBottom && top > 0)
            }),
          { message: `/#${id} lands under the header`, timeout: 8000 },
        )
        .toBe(true)
      expect(await page.evaluate(() => window.scrollY), `/#${id} left the top`).toBeGreaterThan(200)
    }
  })

  test('deep links on a phone land too', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    for (const id of ['about', 'star-map', 'skills', 'contact']) {
      await page.goto(`/#${id}`)
      await expect
        .poll(
          async () =>
            page.locator(`#${id}`).evaluate((el) => {
              const top = Math.round(el.getBoundingClientRect().top)
              const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
              return (top >= 0 && top < 200) || (atBottom && top > 0)
            }),
          { message: `/#${id} lands under the header`, timeout: 8000 },
        )
        .toBe(true)
    }
  })

  test('the seal and "Back to top" go to the top; the hero link goes to Projects', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await page.getByRole('link', { name: 'View projects', exact: true }).click()
    await expect(page).toHaveURL(/#projects$/)
    await expect.poll(async () => page.locator('#projects').evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBeLessThan(200)
    await page.getByRole('link', { name: 'SH, Safwan Hakim, back to top', exact: true }).click()
    await expect(page).toHaveURL(/#home$/)
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(0)
  })

  test('skip link moves focus to the main content', async ({ browser }) => {
    // (a load with no intro, so the first Tab is the document's first stop: see the tab order tests above)
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.goto('/')
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Skip to content' })
    await expect(skip).toBeFocused()
    await expect(skip).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#main$/)
    await page.keyboard.press('Tab')
    const inMain = await page.evaluate(() => Boolean(document.activeElement?.closest('main')))
    expect(inMain).toBe(true)
    await context.close()
  })
})

test.describe('links', () => {
  // docs/revamp/audit/links-and-contact.md is the source of truth for every outbound link
  const doc = readFileSync('docs/revamp/audit/links-and-contact.md', 'utf8')
  const documented = new Set([
    // (fix round 3: the one site file linked beside the credentials, the licence notices, is listed there too)
    ...[...doc.matchAll(/`(https?:\/\/[^`\s]+|\/assets\/[^`\s]+|\/third-party-notices\.txt)`/g)].map((m) => m[1]),
    // the audit lists the address in backticks with "(mailto:)" beside it
    ...[...doc.matchAll(/`([\w.+-]+@[\w-]+\.[\w.]+)` \(`mailto:`\)/g)].map((m) => `mailto:${m[1] ?? ''}`),
  ])
  const wa = 'https://wa.me/60177786836?text='
  const waMessages = [
    'Hi Safwan, I have a project in mind!',
    ...['Starter Website', 'Business Web App', 'Custom System'].map(
      (p) => `Hi Safwan, I'm interested in the ${p} package from your portfolio.`,
    ),
    "Hi Safwan, I'm interested in the Care Plan from your portfolio.",
  ]

  test('every contact, project and credential href matches the audit', async ({ page }) => {
    await page.goto('/')
    const hrefs = await page.locator('a[href]').evaluateAll((els) => els.map((a) => a.getAttribute('href') ?? ''))
    const outbound = [...new Set(hrefs.filter((h) => !h.startsWith('#') && !h.startsWith('/knowledge/') && h !== '/'))]
    for (const href of outbound) {
      if (href.startsWith(wa)) {
        expect(waMessages, href).toContain(decodeURIComponent(href.slice(wa.length)))
        continue
      }
      expect(documented.has(href), `undocumented link ${href}`).toBe(true)
    }
    for (const p of projects) expect(outbound).toContain(p.href)
    for (const c of ['https://wa.me/60177786836', 'mailto:putrafyp@gmail.com', 'https://www.linkedin.com/in/safwan-hakim/', 'https://github.com/wankimmy'])
      expect(outbound).toContain(c)
    // every external link opens safely in a new tab
    const unsafe = await page
      .locator('a[target="_blank"]')
      .evaluateAll((els) => els.filter((a) => !/noopener/.test(a.getAttribute('rel') ?? '')).length)
    expect(unsafe).toBe(0)
  })
})

test.describe('knowledge pages', () => {
  test('a node page renders, lists its connections and links back', async ({ page }) => {
    const node = graph.nodes.find((n) => n.id === 'laravel')
    expect(node).toBeDefined()
    const res = await page.goto('/knowledge/laravel/')
    expect(res?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(node?.label ?? '')
    await expect(page).toHaveTitle(new RegExp(node?.label ?? ''))
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://safwanhakim.com/knowledge/laravel/')
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toBeVisible()
    await page.getByRole('link', { name: /PHP/ }).first().click()
    await expect(page).toHaveURL(/\/knowledge\/php\/$/)
    await page.getByRole('link', { name: /See it in the Knowledge Universe/ }).click()
    await expect(page).toHaveURL(/\/\?node=php#star-map$/)
    await expect(page.locator('#star-map')).toBeVisible()
    // the home graph opens focused on that node
    await expect(page.getByRole('complementary', { name: 'PHP' })).toBeVisible()
  })

  test('home lists every node by category', async ({ page }) => {
    await page.goto('/')
    const links = await page.locator('#star-map a[href^="/knowledge/"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')))
    expect(new Set(links).size).toBe(graph.nodes.length)
  })

  test('sitemap and robots are real files', async ({ request }) => {
    const robots = await request.get('/robots.txt')
    expect(await robots.text()).toContain('Sitemap: https://safwanhakim.com/sitemap.xml')
    const sitemap = await (await request.get('/sitemap.xml')).text()
    expect(sitemap.match(/<loc>/g)).toHaveLength(graph.nodes.length + 1)
  })
})

/** Owner requests, 2026-12-07: the hero stack as logos, a Languages section, the graph without its box, footer logos. */
test.describe('owner round, 2026-12-07', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('hero: the stack floats as logos in their brand colours (decoration), and the names are read out once from a hidden line', async ({ page }) => {
    await page.goto('/')
    const logos = page.locator('#home [data-hero-word][data-logo]')
    await expect(logos).toHaveCount(12)
    const drawn = await logos.evaluateAll((els) =>
      els.map((el) => {
        const svg = el.querySelector('svg')
        const r = svg?.getBoundingClientRect()
        return {
          hidden: el.getAttribute('aria-hidden'),
          path: (svg?.querySelector('path')?.getAttribute('d') ?? '').length,
          size: Math.round(r?.width ?? 0),
          square: Math.abs((r?.width ?? 0) - (r?.height ?? 1)) < 1,
          text: el.textContent,
          style: el.getAttribute('style') ?? svg?.getAttribute('style') ?? svg?.querySelector('path')?.getAttribute('style') ?? '',
          logo: el.getAttribute('data-logo') ?? '',
          fill: getComputedStyle(svg?.querySelector('path') ?? el).fill,
          fillOpacity: getComputedStyle(svg?.querySelector('path') ?? el).fillOpacity,
          opacity: getComputedStyle(el).opacity,
          filter: getComputedStyle(el).filter,
        }
      }),
    )
    for (const d of drawn) {
      expect(d.hidden, 'decoration: not in the accessibility tree').toBe('true')
      expect(d.path, 'a real path is drawn (the Vue mark is the shortest, 92 characters)').toBeGreaterThan(60)
      // Owner, 2026-12-07: 1.3 times bigger at every depth. This was "about 28 to 40px at 1440" (34 near, 30 mid,
      // 40 far); it is 44, 39 and 52 now, and each depth is checked below.
      expect(d.size, 'about 36 to 54px at 1440').toBeGreaterThanOrEqual(36)
      expect(d.size).toBeLessThanOrEqual(54)
      expect(d.square).toBe(true)
      expect(d.text, 'no word beside the logo').toBe('')
      expect(d.style, 'no inline style (CSP)').toBe('')
    }
    // Owner, 2026-12-07 (this replaces "one palette grey, never a brand colour"): each logo is drawn in its own
    // brand colour, the hex of the Simple Icons data kept beside its path in src/content/logos.ts
    expect(drawn.map((d) => d.logo)).toEqual(HERO_STACK.map((w) => w.logo))
    for (const d of drawn) {
      expect(d.fill, `${d.logo} in its brand colour`).toBe(rgb(LOGO_HEX[d.logo as keyof typeof LOGO_HEX]))
      // full colour at every depth: no fading (0.85 or more), no grey wash; depth is size and a light blur only
      expect(Number(d.opacity) * Number(d.fillOpacity), `${d.logo} is not faded`).toBeGreaterThanOrEqual(0.85)
      expect(d.filter, `${d.logo}: no colour filter`).toMatch(/^(none|blur\([\d.]+px\))$/)
    }
    expect(new Set(drawn.map((d) => d.fill)).size, 'twelve brands, twelve colours').toBe(12)
    // the size says the depth: near 44, mid 39, far 52 (34, 30 and 40 before)
    expect(drawn.map((d) => d.size)).toEqual(HERO_STACK.map((w) => (w.depth === 'far' ? 52 : w.depth === 'mid' ? 39 : 44)))
    // the names, once, for screen readers
    const names = page.locator('#home [data-hero-stack]')
    await expect(names).toHaveText('Stack: Laravel, PostgreSQL, Vue.js, Docker, Redis, Nuxt, TypeScript, Claude Code, MQTT, Node-RED, AWS, React.')
    await expect(page.locator('#home').getByText(/^Stack: Laravel/)).toHaveCount(1)
    expect(await names.evaluate((el) => el.closest('[aria-hidden="true"], [inert]') === null && el.checkVisibility()), 'in the accessibility tree').toBe(true)
  })

  test('Languages: chapter II, after About, shows the three languages from profile.ts with their greetings and lang codes, then Japanese on Duolingo', async ({ page }) => {
    await page.goto('/')
    const order = await page.locator('main > section').evaluateAll((els) => els.map((el) => el.id))
    expect(order.slice(0, 4)).toEqual(['home', 'about', 'languages', 'experience'])
    const section = page.locator('#languages')
    await expect(section.locator('[data-chapter]')).toHaveText(/II\s*The Three Tongues\s*Languages/)
    await expect(section.getByRole('heading', { level: 2 })).toHaveText('I speak three languages.')
    // the three he speaks, then the one he is learning (owner, 2026-12-10), never counted in the heading
    await expect(section.getByRole('heading', { level: 3 })).toHaveText([...profile.languages, ...profile.learning.map((l) => l.name)])
    const hello = await section.locator('.tongue-hello').evaluateAll((els) => els.map((el) => `${el.getAttribute('lang') ?? ''}:${el.textContent}`))
    expect(hello).toEqual(['zh-Hans:你好', 'en:Hello', 'ms:Apa khabar', 'ja:こんにちは'])
    const learning = section.locator('[data-tongue-learning]')
    await expect(learning).toHaveCount(1)
    await expect(learning).toContainText('Learning on Duolingo')
    // set apart from the spoken list, under its own label (owner, 2026-12-11)
    await expect(section.locator('.practice-kicker')).toHaveText('Currently learning')
    await expect(section.locator('.tongues-list > li')).toHaveCount(profile.languages.length)
    // the owner's Duolingo owl (2026-12-11), decoration only: it loads, and is drawn square at its own size
    const owl = learning.locator('img')
    await expect(owl).toHaveAttribute('alt', '')
    await expect(owl).toHaveAttribute('srcset', '/images/brand/duolingo-owl@1x.webp 1x, /images/brand/duolingo-owl@2x.webp 2x')
    await owl.scrollIntoViewIfNeeded()
    await expect.poll(() => owl.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0)
    const box = await owl.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(40)
    expect(box?.height).toBeCloseTo(box?.width ?? 0, 1)
    // the Chinese greeting is drawn by a face that has the glyphs: both characters take real width
    const zh = await section.locator('.tongue-hello[lang="zh-Hans"]').evaluate((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return { width: range.getBoundingClientRect().width, size: Number.parseFloat(getComputedStyle(el).fontSize) }
    })
    expect(zh.width, 'two full-width glyphs').toBeGreaterThan(zh.size * 1.6)
    // the row left About, the perch is in this section, and the chapters run I to IX (ten until 2026-12-07: the
    // Skills section, chapter IV, became part of the Knowledge tiles and the later chapters moved up one)
    await expect(page.locator('#about .glance')).not.toContainText('Mandarin')
    await expect(section.locator('[data-stage="languages"][data-perch]')).toHaveCount(1)
    expect(await page.locator('[data-chapter] b').allTextContents()).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'])
  })

  test('Knowledge: only the graph. No frame, neither bar, no help line; edge to edge and taller than it was', async ({ page }) => {
    // (Owner, 2026-12-07. This test asserted that the search box and the six buttons were all there; they left
    // with the two bars. What each used to do is covered in e2e/graph.spec.ts, see the round 2 report.)
    await page.goto('/')
    await page.locator('[data-graph-stage]').scrollIntoViewIfNeeded()
    const frame = await page.locator('[data-graph-bg]').evaluate((el) => {
      const cs = getComputedStyle(el)
      return { shadow: cs.boxShadow, border: cs.borderTopWidth, radius: cs.borderTopLeftRadius, background: cs.backgroundColor }
    })
    expect(frame).toEqual({ shadow: 'none', border: '0px', radius: '0px', background: 'rgba(0, 0, 0, 0)' })
    const stage = page.locator('[data-graph-stage]')
    await expect(page.locator('[data-graph-shell]')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 })
    // the top bar (search, Explore, the category chips) and the bottom bar (zoom, reset, overview, collapse,
    // auto-rotate, fullscreen): none of it renders
    await expect(stage.getByRole('combobox')).toHaveCount(0)
    await expect(stage.getByRole('searchbox')).toHaveCount(0)
    await expect(stage.getByRole('button')).toHaveCount(0)
    await expect(stage.getByRole('list', { name: 'Filter by category' })).toHaveCount(0)
    await expect(stage.getByText(/Explore|Overview|Fullscreen|Search/)).toHaveCount(0)
    // the help line is not shown; the graph still has its description for screen readers
    const help = page.locator('#graph-help')
    await expect(help).toHaveClass(/sr-only/)
    await expect(help).toContainText('Arrow keys move between connected topics, Enter opens one')
    await expect(page.getByTestId('graph-viewport')).toHaveAttribute('aria-describedby', 'graph-help')
    const helpBox = await help.boundingBox()
    expect(Math.max(helpBox?.width ?? 0, helpBox?.height ?? 0), 'visually hidden').toBeLessThanOrEqual(1)
    // the box: from edge to edge of the window, and taller than before. It was clamp(36rem, 78vh, 48rem), 702 px
    // at 900, of which the two bars took 128: 574 px of graph. Now about 86vh, all of it graph.
    const box = await stage.boundingBox()
    const view = await page.getByTestId('graph-viewport').boundingBox()
    if (!box || !view) throw new Error('no stage box')
    expect(box.x).toBe(0)
    expect(box.width).toBe(await page.evaluate(() => document.documentElement.clientWidth))
    expect(box.height, 'taller than the 702 px it was').toBeGreaterThan(702)
    expect(box.height / 900, 'about 80 to 90 percent of the window').toBeGreaterThanOrEqual(0.8)
    expect(box.height / 900).toBeLessThanOrEqual(0.9)
    expect(view.height, 'the graph has the whole box').toBe(box.height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'no sideways scroll').toBeLessThanOrEqual(0)
  })

  test('footer: WhatsApp, LinkedIn and GitHub as logo buttons, no link lists; Replay the magic beside them', async ({ page }) => {
    await page.goto('/')
    const footer = page.locator('footer#contact')
    await footer.scrollIntoViewIfNeeded()
    await expect(footer.getByRole('navigation', { name: 'Footer sections' })).toHaveCount(0)
    await expect(footer.getByText('Elsewhere')).toHaveCount(0)
    const list = footer.getByRole('list', { name: 'Find me on' })
    await expect(list.getByRole('link')).toHaveCount(3)
    for (const [name, href] of [['WhatsApp', WHATSAPP], ['LinkedIn', LINKEDIN], ['GitHub', GITHUB]] as const) {
      const link = list.getByRole('link', { name, exact: true })
      await expect(link).toHaveAttribute('href', href)
      await expect(link).toHaveAttribute('target', '_blank')
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      const box = await link.boundingBox()
      expect(Math.min(box?.width ?? 0, box?.height ?? 0), `${name}: a 44px touch target or larger`).toBeGreaterThanOrEqual(44)
      const look = await link.evaluate((el) => {
        const cs = getComputedStyle(el)
        return { bg: cs.backgroundColor, color: cs.color, fill: getComputedStyle(el.querySelector('svg') as Element).fill }
      })
      expect(look, 'ink on white, the palette only').toEqual({ bg: 'rgb(255, 255, 255)', color: 'rgb(20, 22, 27)', fill: 'rgb(20, 22, 27)' })
    }
    // a visible focus ring
    await list.getByRole('link', { name: 'WhatsApp', exact: true }).focus()
    expect(await list.getByRole('link', { name: 'WhatsApp', exact: true }).evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none')
    // email stays in the section itself, and the replay button is still here
    await expect(footer.getByRole('link', { name: 'Email instead' })).toHaveAttribute('href', `mailto:${EMAIL}`)
    await expect(footer.getByRole('button', { name: 'Replay the magic' })).toBeVisible({ timeout: 30_000 })
    await expect(footer).toContainText(`${profile.name} · Selangor, Malaysia`)
  })
})

/** Fix round 2, 2026-12-07: the topic tiles, the hero logos on the phone, and the chat button over page controls. */
test.describe('fix round 2, 2026-12-07', () => {
  const topics = graph.nodes

  test('Knowledge topics: every topic is a tile with a mark and its name, linking to its own page', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    const tiles = page.locator('#star-map a[data-graph-node]')
    await expect(tiles).toHaveCount(topics.length)
    const seen = await tiles.evaluateAll((els) =>
      els.map((el) => {
        const mark = el.querySelector('[data-topic-mark]')
        const svg = mark?.querySelector('svg')
        const shape = svg?.querySelector('path, rect')
        const r = el.getBoundingClientRect()
        const cs = shape ? getComputedStyle(shape) : null
        return {
          id: el.getAttribute('data-graph-node') ?? '',
          href: el.getAttribute('href'),
          name: (el.textContent ?? '').trim(),
          label: el.getAttribute('aria-label'),
          kind: mark?.getAttribute('data-topic-mark') ?? '',
          hidden: svg?.getAttribute('aria-hidden'),
          markSize: Math.round(svg?.getBoundingClientRect().width ?? 0),
          fill: cs?.fill ?? '',
          stroke: cs?.stroke ?? '',
          height: r.height,
          width: r.width,
          styled: el.outerHTML.includes('style='),
          group: el.closest('section[id^="group-"]')?.id ?? '',
        }
      }),
    )
    for (const node of topics) {
      const t = seen.find((x) => x.id === node.id)
      const mark = TOPIC_MARK[node.id]
      expect(t, `a tile for ${node.id}`).toBeDefined()
      if (!t || !mark) throw new Error(`no tile or mark for ${node.id}`)
      // the same link and the same accessible name as the text link it was
      expect(t.href, node.id).toBe(`/knowledge/${node.id}/`)
      expect(t.name, `${node.id}: its text is its name alone`).toBe(node.label)
      expect(t.label, `${node.id}: named by its text`).toBeNull()
      expect(t.group, `${node.id} under its category`).toBe(`group-${node.category}`)
      // a mark on every tile: decoration, drawn at a real size
      expect(t.kind, node.id).toBe(mark.kind)
      expect(t.hidden, `${node.id}: the mark is decoration`).toBe('true')
      expect(t.markSize, `${node.id}: the mark is drawn`).toBeGreaterThanOrEqual(18)
      // its colour: the brand's own hex, or the category's for an icon or a monogram
      const category = rgb(CATEGORY_COLOR[node.category])
      if (mark.kind === 'brand') expect(t.fill, `${node.id} in its brand colour`).toBe(rgb(LOGO_HEX[mark.logo]))
      else if (mark.kind === 'icon') expect(`${t.fill}|${t.stroke}`, `${node.id}: a line icon in the category colour`).toBe(`none|${category}`)
      else expect(t.fill, `${node.id}: a monogram in the category colour`).toBe(category)
      expect(Math.min(t.height, t.width), `${node.id}: a 44px touch target or larger`).toBeGreaterThanOrEqual(44)
      expect(t.styled, `${node.id}: no inline style (CSP)`).toBe(false)
    }
    // the accessible name, as a screen reader computes it (the marks are hidden from it)
    for (const node of topics) await expect(page.locator(`#star-map a[data-graph-node="${node.id}"]`)).toHaveAccessibleName(node.label)
    // six categories, each with its heading and description still there
    await expect(page.locator('#star-map section[id^="group-"] h3')).toHaveText(['Frontend', 'Backend', 'AI & Agents', 'IoT', 'DevOps', 'Startups'])
    await expect(page.locator('#group-frontend p').first()).toHaveText('Everything people see and touch.')
    // hover changes the colour only: the tile keeps its box and its white ground
    const tile = page.locator('[data-graph-node="threejs"]')
    await tile.scrollIntoViewIfNeeded()
    // (2026-12-07: its group's potion pops when it comes into view; the tile is measured once it has landed)
    await expect(page.locator('#group-frontend')).not.toHaveAttribute('data-potion', /corked|bursting/, { timeout: 8000 })
    // (its place in its own list, not on the screen: the page may still be easing its scroll)
    const place = () => tile.evaluate((el: HTMLElement) => ({ left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight, transform: getComputedStyle(el).transform, rotate: getComputedStyle(el).rotate, scale: getComputedStyle(el).scale }))
    const before = await place()
    await tile.hover()
    await page.waitForTimeout(400)
    expect(await place()).toEqual(before)
    expect(await tile.evaluate((el) => `${getComputedStyle(el).backgroundColor}|${getComputedStyle(el).color}`)).toBe('rgb(255, 255, 255)|rgb(38, 65, 158)')
  })

  for (const width of [390, 768, 1024, 1440]) {
    test(`Knowledge topics at ${String(width)}px: no sideways scroll, every tile inside the page`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      await page.locator('#group-frontend').scrollIntoViewIfNeeded()
      const m = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll('#star-map a[data-graph-node]')].map((el) => el.getBoundingClientRect())
        return {
          sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          left: Math.min(...tiles.map((r) => r.left)),
          right: Math.max(...tiles.map((r) => r.right)),
          width: document.documentElement.clientWidth,
          count: tiles.length,
        }
      })
      expect(m.count).toBe(topics.length)
      expect(m.sideways, 'no sideways scroll').toBeLessThanOrEqual(0)
      expect(m.left).toBeGreaterThanOrEqual(0)
      expect(m.right).toBeLessThanOrEqual(m.width)
    })
  }

  test('hero on the phone: the two logos that stay are in their brand colours', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    const page = await context.newPage()
    await page.goto('/')
    const shown = await page.locator('#home [data-hero-word][data-logo]').evaluateAll((els) =>
      els
        .filter((el) => getComputedStyle(el).display !== 'none')
        .map((el) => ({ logo: el.getAttribute('data-logo') ?? '', fill: getComputedStyle(el.querySelector('path') ?? el).fill, opacity: Number(getComputedStyle(el).opacity) })),
    )
    expect(shown.map((d) => d.logo)).toEqual(HERO_STACK.filter((w) => w.keep).map((w) => w.logo))
    expect(shown).toHaveLength(2)
    for (const d of shown) {
      expect(d.fill, d.logo).toBe(rgb(LOGO_HEX[d.logo as keyof typeof LOGO_HEX]))
      expect(d.opacity, d.logo).toBeGreaterThanOrEqual(0.85)
    }
    // 1.3 times bigger here too (owner, 2026-12-07): Docker (mid) 22 to 28.6 px, React (far) 26 to 33.8 px
    const sizes = await page.locator('#home [data-hero-word][data-logo] svg').evaluateAll((els) => els.filter((el) => el.checkVisibility()).map((el) => Math.round(el.getBoundingClientRect().width * 10) / 10))
    expect(sizes).toEqual([28.6, 33.8])
    await context.close()
  })

  // Owner, 2026-12-07: the bigger logos touch nothing: no text of the hero, no link or button, no star, neither
  // character (the drawn wizard and Frosty at desktop sizes, their stills on a phone) and no other logo.
  for (const vp of [
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 390, height: 844 },
    { width: 320, height: 700 },
  ]) {
    test(`hero logos at ${String(vp.width)}px touch no text, no control, no star, no character and no other logo`, async ({ browser }) => {
      const phone = vp.width < 700
      const context = await browser.newContext({ viewport: vp, ...(phone ? { isMobile: true, hasTouch: true } : {}) })
      const page = await context.newPage()
      await page.goto('/?debug=magic')
      await page.evaluate(() => document.fonts.ready)
      if (!phone) {
        // the two characters are drawn and at rest in the hero
        await expect
          .poll(() => page.evaluate(() => {
            const m = (window as unknown as { __magic?: { phase: string; wizard: { box: { w: number } }; dragon: { stage: string; target: string; meshBox: { w: number } } } }).__magic
            return m?.phase === 'live' && m.wizard.box.w > 0 && m.dragon.meshBox.w > 0 && m.dragon.stage === 'home' && m.dragon.target === ''
          }), { timeout: 30_000 })
          .toBe(true)
      }
      const found = await page.evaluate((isPhone) => {
        interface Box { name: string; l: number; t: number; r: number; b: number }
        const ofRect = (name: string, r: DOMRect): Box => ({ name, l: r.left, t: r.top, r: r.right, b: r.bottom })
        const ofXywh = (name: string, r: { x: number; y: number; w: number; h: number }): Box => ({ name, l: r.x, t: r.y, r: r.x + r.w, b: r.y + r.h })
        const home = document.querySelector('#home')
        if (!home) return { logos: 0, hits: ['no hero'], others: 0, characters: 0 }
        const logos = [...home.querySelectorAll<HTMLElement>('[data-hero-word][data-logo]')]
          .filter((el) => getComputedStyle(el).display !== 'none')
          .map((el) => ofRect(`logo ${el.dataset.logo ?? ''}`, (el.querySelector('svg') ?? el).getBoundingClientRect()))
        const others: Box[] = []
        // every piece of text of the hero, as it is drawn (line by line)
        const walker = document.createTreeWalker(home, NodeFilter.SHOW_TEXT)
        while (walker.nextNode()) {
          const node = walker.currentNode
          const parent = node.parentElement
          if (!parent || !(node.textContent ?? '').trim() || parent.closest('.sr-only, [data-hero-stack]')) continue
          if (!parent.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
          const range = document.createRange()
          range.selectNodeContents(node)
          for (const r of range.getClientRects()) if (r.width > 0) others.push(ofRect(`text "${(node.textContent ?? '').trim().slice(0, 18)}"`, r))
        }
        for (const el of document.querySelectorAll('#home a, #home button, .hd-logo, .hd .snd, .hd .thm, .hd-cta')) {
          if (el.checkVisibility()) others.push(ofRect(`control "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 16)}"`, el.getBoundingClientRect()))
        }
        for (const el of home.querySelectorAll('.star')) if (getComputedStyle(el).display !== 'none') others.push(ofRect('star', el.getBoundingClientRect()))
        let characters = 0
        if (isPhone) {
          // the stills (nothing 3D is drawn on a phone before the first touch)
          for (const el of home.querySelectorAll('[data-hero-cast] img, [data-stage="home"] > img')) {
            if (!el.checkVisibility()) continue
            others.push(ofRect(`still ${el.getAttribute('alt') ?? el.getAttribute('src') ?? ''}`, el.getBoundingClientRect()))
            characters++
          }
        } else {
          const m = (window as unknown as { __magic: { wizard: { box: { x: number; y: number; w: number; h: number } }; dragon: { meshBox: { x: number; y: number; w: number; h: number } } } }).__magic
          others.push(ofXywh('the wizard', m.wizard.box), ofXywh('Frosty', m.dragon.meshBox))
          characters = 2
        }
        const gap = (a: Box, b: Box): number => Math.max(a.l - b.r, b.l - a.r, a.t - b.b, b.t - a.b)
        const hits: string[] = []
        logos.forEach((a, i) => {
          for (const b of [...logos.slice(i + 1), ...others]) {
            const g = gap(a, b)
            if (g < 4) hits.push(`${a.name} and ${b.name}: ${g.toFixed(1)} px apart`)
          }
          if (a.l < 0 || a.r > document.documentElement.clientWidth) hits.push(`${a.name} leaves the screen`)
        })
        return { logos: logos.length, hits, others: others.length, characters }
      }, phone)
      expect(found.logos).toBe(phone ? 2 : 12)
      expect(found.others, 'the hero was read').toBeGreaterThan(12)
      expect(found.characters, 'both characters were measured').toBe(2)
      expect(found.hits).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
      await context.close()
    })
  }

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    test(`the chat button covers no control at ${String(viewport.width)}px: the end of the page, and the graph`, async ({ browser }) => {
      const phone = viewport.width < 1024
      const context = await browser.newContext({ viewport, ...(phone ? { isMobile: true, hasTouch: true } : {}) })
      const page = await context.newPage()
      await page.goto('/')
      const chat = page.locator('[data-magic-avoid]').first()
      await expect(chat).toBeVisible()
      /** Every link and button of `scope` that is on screen and has the chat button over its centre. */
      const covered = (scope: string) =>
        page.evaluate((selector) => {
          const out: string[] = []
          for (const el of document.querySelectorAll<HTMLElement>(`${selector} a[href], ${selector} button:not([disabled])`)) {
            if (!el.checkVisibility({ visibilityProperty: true })) continue
            const r = el.getBoundingClientRect()
            const x = r.left + r.width / 2
            const y = r.top + r.height / 2
            if (r.width === 0 || x < 0 || x > window.innerWidth || y < 0 || y > window.innerHeight) continue
            const hit = document.elementFromPoint(x, y)
            if (hit?.closest('[data-magic-avoid]')) out.push(`${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)} is under the chat button`)
          }
          return out
        }, scope)

      // the end of the page: "Back to top", the contact logos and Replay stand clear of the chat button
      await page.evaluate(() => {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
      })
      await page.waitForTimeout(800)
      const top = page.getByRole('link', { name: 'Back to top', exact: true })
      await expect(top).toBeInViewport()
      const hit = await top.evaluate((el) => {
        const r = el.getBoundingClientRect()
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return at !== null && (at === el || el.contains(at))
      })
      expect(hit, '"Back to top": the element at its centre is the link itself').toBe(true)
      expect(await covered('footer#contact'), 'footer controls at the end of the page').toEqual([])
      // their boxes do not touch the chat button's box at all
      const chatBox = await chat.boundingBox()
      const topBox = await top.boundingBox()
      if (!chatBox || !topBox) throw new Error('no boxes')
      const apart = topBox.x + topBox.width <= chatBox.x || topBox.y + topBox.height <= chatBox.y
      expect(apart, `"Back to top" ${JSON.stringify(topBox)} clear of the chat button ${JSON.stringify(chatBox)}`).toBe(true)

      // the graph: it has no buttons left to cover (they were under the chat button at the bottom right)
      await page.locator('[data-graph-stage]').evaluate((el) => {
        el.scrollIntoView({ block: 'end', behavior: 'instant' })
      })
      await page.waitForTimeout(500)
      await expect(page.locator('[data-graph-stage]').getByRole('button')).toHaveCount(0)
      expect(await covered('[data-graph-stage]'), 'graph controls').toEqual([])

      // Fix round 3: the topic tiles on phones and small tablets (owner-390-topics.png showed "System design" under
      // the chat button). The tiles keep out of the button's column, so none can come to rest under it.
      // What is cleared is the round button. On a phone that is the whole widget. From 640 px the widget also
      // shows its hint beside the button ("Talk with my AI", up after 1.8 s, until the chat is opened): the
      // topic grid keeps no lane free for that (it would take two thirds of the right column at 768 px), so the
      // hint can pass over a tile while the page scrolls, as it does over the rest of the page.
      if (phone) {
        await page.waitForTimeout(2200)
        if (viewport.width < 640) {
          const whole = await chat.boundingBox()
          const button = await page.locator('[aria-controls="chat-panel"]').boundingBox()
          expect(whole && button && Math.abs(whole.width - button.width) < 1, 'on a phone the widget is the button alone').toBe(true)
        }
        // the pictured position: the first group's heading 150 px below the top of the screen
        await page.locator('#group-frontend').evaluate((el) => {
          window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 150, behavior: 'instant' })
        })
        await page.waitForTimeout(500)
        // (2026-12-07: the potions of the groups that came into view pop first; a tile in flight is not where it stands)
        await expect(page.locator('[data-potion="bursting"]')).toHaveCount(0, { timeout: 8000 })
        const pictured = await page.evaluate(() => {
          const out: string[] = []
          let onScreen = 0
          for (const el of document.querySelectorAll<HTMLElement>('#star-map a[data-graph-node]')) {
            const r = el.getBoundingClientRect()
            if (r.bottom <= 0 || r.top >= window.innerHeight) continue
            onScreen++
            // hit-tested at its centre and just inside each corner: what is on top there must be the tile itself
            const points = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 3, r.top + 3], [r.right - 3, r.top + 3], [r.left + 3, r.bottom - 3], [r.right - 3, r.bottom - 3]] as const
            for (const [x, y] of points) {
              if (y < 0 || y >= window.innerHeight) continue
              if (document.elementFromPoint(x, y)?.closest('[aria-controls="chat-panel"]')) {
                out.push(`${(el.textContent ?? '').trim()} is under the chat button at ${String(Math.round(x))},${String(Math.round(y))}`)
                break
              }
            }
          }
          return { out, onScreen }
        })
        expect(pictured.onScreen, 'tiles on screen at the pictured position').toBeGreaterThan(8)
        expect(pictured.out, 'tiles under the chat button at the pictured position').toEqual([])
        // and wherever the page stops between the first tile and the last: no tile's box ever meets the button's
        const sweep = await page.evaluate(() => {
          const button = document.querySelector('[aria-controls="chat-panel"]')?.getBoundingClientRect()
          const tiles = [...document.querySelectorAll<HTMLElement>('#star-map a[data-graph-node]')]
          if (!button || tiles.length === 0) return { stops: 0, met: ['no button or no tiles'] }
          const tops = tiles.map((el) => el.getBoundingClientRect().top + window.scrollY)
          const from = Math.max(0, Math.min(...tops) - window.innerHeight)
          const to = Math.max(...tops) + 100
          const met = new Set<string>()
          let stops = 0
          for (let y = from; y <= to; y += 16) {
            window.scrollTo({ top: y, behavior: 'instant' })
            stops++
            for (const el of tiles) {
              const r = el.getBoundingClientRect()
              if (r.left < button.right && r.right > button.left && r.top < button.bottom && r.bottom > button.top) met.add((el.textContent ?? '').trim())
            }
          }
          return { stops, met: [...met] }
        })
        expect(sweep.stops).toBeGreaterThan(50)
        expect(sweep.met, 'tiles that pass under the chat button somewhere in the scroll').toEqual([])
      }

      // Fix round 4 (owner, 2026-12-07): the hint "Talk with my AI" shows in the hero only; past the hero the
      // widget is the round button alone. So from 640 px, where the hint exists, every topic tile can be clicked
      // at its centre with the whole widget in place: at the pictured position, and wherever the page stops.
      if (viewport.width >= 640) {
        // (the hint is up 1.8 s after the page opened: it has had its chance to be in the way)
        await page.waitForTimeout(2200)
        await page.locator('#group-frontend').evaluate((el) => {
          window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 150, behavior: 'instant' })
        })
        await page.waitForTimeout(600)
        // (the potions of the groups that came into view pop first; a tile in flight is not where it stands)
        await expect(page.locator('[data-potion="bursting"]')).toHaveCount(0, { timeout: 8000 })
        const pictured = await page.evaluate(() => {
          const out: string[] = []
          let onScreen = 0
          const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
          for (const el of document.querySelectorAll<HTMLElement>('#star-map a[data-graph-node]')) {
            const r = el.getBoundingClientRect()
            const x = r.left + r.width / 2
            const y = r.top + r.height / 2
            if (y <= header || y >= window.innerHeight) continue
            onScreen++
            const hit = document.elementFromPoint(x, y)
            if (!hit || !(hit === el || el.contains(hit))) out.push(`${(el.textContent ?? '').trim()}: ${hit?.closest('[data-magic-avoid]') ? 'the chat widget' : (hit?.tagName ?? 'nothing')} is at its centre`)
          }
          return { out, onScreen }
        })
        expect(pictured.onScreen, 'tiles on screen at the pictured position').toBeGreaterThan(8)
        expect(pictured.out, 'tiles that cannot be clicked at their centre, at the pictured position').toEqual([])
        const lane = await page.evaluate(() => {
          const widget = document.querySelector('[data-magic-avoid]')?.getBoundingClientRect()
          const tiles = [...document.querySelectorAll<HTMLElement>('#star-map a[data-graph-node]')]
          if (!widget || tiles.length === 0) return { stops: 0, met: ['no widget or no tiles'] }
          const tops = tiles.map((el) => el.getBoundingClientRect().top + window.scrollY)
          const from = Math.max(0, Math.min(...tops) - window.innerHeight)
          const to = Math.max(...tops) + 100
          const met = new Set<string>()
          let stops = 0
          for (let y = from; y <= to; y += 16) {
            window.scrollTo({ top: y, behavior: 'instant' })
            stops++
            for (const el of tiles) {
              const r = el.getBoundingClientRect()
              const cx = r.left + r.width / 2
              const cy = r.top + r.height / 2
              if (cx > widget.left && cx < widget.right && cy > widget.top && cy < widget.bottom) met.add((el.textContent ?? '').trim())
            }
          }
          return { stops, met: [...met] }
        })
        expect(lane.stops).toBeGreaterThan(50)
        expect(lane.met, 'tiles whose centre passes under the chat widget somewhere in the scroll').toEqual([])
      }
      await context.close()
    })
  }

  // Fix round 4 (owner, 2026-12-07): the hint beside the chat button shows in the hero and folds into the round
  // button once the visitor has scrolled past the hero. The button stays, and the chat opens from it as before.
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
  ]) {
    test(`the chat hint at ${String(viewport.width)}px: shown in the hero, folded into the round button past it, back at the top`, async ({ browser }) => {
      const context = await browser.newContext({ viewport, ...(viewport.width < 1024 ? { isMobile: true, hasTouch: true } : {}) })
      const page = await context.newPage()
      await page.goto('/')
      const widget = page.locator('[data-magic-avoid]').first()
      const hint = page.getByRole('button', { name: 'Talk with my AI' })
      const launcher = page.getByRole('button', { name: /Chat with Safwan/ })
      const pastHero = (): Promise<void> =>
        page.evaluate(() => {
          const hero = document.getElementById('home')
          if (!hero) throw new Error('no hero')
          window.scrollTo({ top: hero.getBoundingClientRect().bottom + window.scrollY, behavior: 'instant' })
        })
      /** How much wider the widget is than its round button (0 when it is the button alone). */
      const extra = async (): Promise<number> => {
        const whole = await widget.boundingBox()
        const button = await launcher.boundingBox()
        if (!whole || !button) throw new Error('no boxes')
        return Math.round(whole.width - button.width)
      }

      // in the hero: the hint is up (1.8 s after the page opened), beside the button, on screen
      await expect(hint).toBeVisible({ timeout: 6000 })
      await expect(hint).toBeInViewport({ ratio: 1 })
      await expect(launcher).toBeInViewport({ ratio: 1 })
      expect(await extra(), 'the hint stands beside the button').toBeGreaterThan(80)
      // past the hero: only the round button
      await pastHero()
      await expect(hint).toBeHidden()
      await expect(launcher).toBeVisible()
      await expect(launcher).toBeInViewport({ ratio: 1 })
      await expect.poll(extra, { message: 'the widget is the round button alone' }).toBe(0)
      // folded, it is out of the tab order and out of the accessibility tree
      expect(await page.locator('button', { hasText: 'Talk with my AI' }).evaluateAll((els) => els.filter((el) => el.checkVisibility({ visibilityProperty: true })).length)).toBe(0)

      // back at the top it comes back
      await page.evaluate(() => {
        window.scrollTo({ top: 0, behavior: 'instant' })
      })
      await expect(hint).toBeVisible()
      await expect.poll(extra).toBeGreaterThan(80)
      // what moves when it folds: widths and colours only, on the site's one ease; never a transform or a fade
      const motion = await hint.evaluate((el) => {
        const cs = getComputedStyle(el)
        return { property: cs.transitionProperty, ease: cs.transitionTimingFunction, style: el.getAttribute('style') }
      })
      expect(motion.property, 'what the fold animates').not.toMatch(/all|transform|translate|scale|rotate|opacity|filter/)
      expect(motion.property).toMatch(/max-width/)
      expect(motion.ease, 'the site ease (--ease-out-expo)').toContain('cubic-bezier(0.16, 1, 0.3, 1)')
      expect(motion.style, 'no inline style attribute').toBeNull()
      expect(await widget.getAttribute('style'), 'no inline style attribute on the widget').toBeNull()

      // past the hero again: the chat opens from the round button, focus moves into it, Escape hands it back
      await pastHero()
      await expect(hint).toBeHidden()
      await launcher.click()
      const dialog = page.getByRole('dialog', { name: 'AI assistant chat' })
      await expect(dialog).toBeVisible()
      await expect(page.locator('#chat-input')).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
      await expect(launcher).toBeFocused()
      await context.close()
    })
  }

  test('the chat hint under reduced motion: it folds at once', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.goto('/')
    const hint = page.getByRole('button', { name: 'Talk with my AI' })
    await expect(hint).toBeVisible({ timeout: 6000 })
    const longest = await hint.evaluate((el) => {
      const cs = getComputedStyle(el)
      const seconds = (list: string): number[] => list.split(',').map((t) => (t.trim().endsWith('ms') ? Number.parseFloat(t) / 1000 : Number.parseFloat(t)))
      return Math.max(...seconds(cs.transitionDuration)) + Math.max(...seconds(cs.transitionDelay))
    })
    expect(longest, 'seconds the fold takes under reduced motion').toBeLessThan(0.001)
    await page.evaluate(() => {
      const hero = document.getElementById('home')
      if (!hero) throw new Error('no hero')
      window.scrollTo({ top: hero.getBoundingClientRect().bottom + window.scrollY, behavior: 'instant' })
    })
    // (two frames: the observer that sees the hero go, and the paint)
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))))
    await expect(hint).toBeHidden({ timeout: 300 })
    await context.close()
  })

  // Round 5 (A4): "past the hero" is measured on the hero itself, so a short window shows the label at the top too.
  for (const viewport of [
    { width: 1440, height: 700 },
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
  ]) {
    test(`the chat hint at ${String(viewport.width)}x${String(viewport.height)}: up at the top of the page from the start, folded past the hero`, async ({ browser }) => {
      const context = await browser.newContext({ viewport, ...(viewport.width < 1024 ? { isMobile: true, hasTouch: true } : {}) })
      const page = await context.newPage()
      // every state the hint is rendered in, from its first paint on
      await page.addInitScript(() => {
        const w = window as unknown as { __hint: string[] }
        w.__hint = []
        const look = (): void => {
          const el = document.querySelector('.chat-hint')
          if (el) {
            const state = el.hasAttribute('data-folded') ? 'folded' : 'shown'
            if (w.__hint[w.__hint.length - 1] !== state) w.__hint.push(state)
          }
          requestAnimationFrame(look)
        }
        requestAnimationFrame(look)
      })
      await page.goto('/')
      const hint = page.getByRole('button', { name: 'Talk with my AI' })
      await expect(hint).toBeVisible({ timeout: 6000 })
      await expect(hint).toBeInViewport({ ratio: 1 })
      await page.waitForTimeout(400)
      expect(await page.evaluate(() => (window as unknown as { __hint: string[] }).__hint), 'never folded at the top of the page').toEqual(['shown'])
      await page.evaluate(() => {
        const hero = document.getElementById('home')
        if (!hero) throw new Error('no hero')
        window.scrollTo({ top: hero.getBoundingClientRect().bottom + window.scrollY, behavior: 'instant' })
      })
      await expect(hint).toBeHidden()
      await page.evaluate(() => {
        window.scrollTo({ top: 0, behavior: 'instant' })
      })
      await expect(hint).toBeVisible()
      await context.close()
    })
  }

  test('third-party notices: one served file with the full Lucide (ISC) and Feather (MIT) notices, linked from the footer as Credits', async ({ page, request }) => {
    const res = await request.get('/third-party-notices.txt')
    expect(res.status()).toBe(200)
    expect(res.headers()['content-type']).toContain('text/plain')
    const text = await res.text()
    for (const part of [
      'ISC License',
      'Copyright (c) 2026 Lucide Icons and Contributors',
      'Permission to use, copy, modify, and/or distribute this software',
      'The MIT License (MIT)',
      'Copyright (c) 2013-present Cole Bemis',
      'The above copyright notice and this permission notice shall be included in all',
      'Simple Icons',
      'CC0',
      'trademarks of their owners',
    ]) {
      expect(text, part).toContain(part)
    }
    await page.goto('/')
    const link = page.locator('footer#contact').getByRole('link', { name: 'Credits', exact: true })
    await expect(link).toHaveAttribute('href', '/third-party-notices.txt')
    await link.scrollIntoViewIfNeeded()
    const box = await link.boundingBox()
    expect(box?.height ?? 0, 'a target of 24 px or more').toBeGreaterThanOrEqual(24)
    // the same link on a topic page
    await page.goto('/knowledge/laravel/')
    await expect(page.locator('footer#contact').getByRole('link', { name: 'Credits', exact: true })).toHaveAttribute('href', '/third-party-notices.txt')
  })
})
