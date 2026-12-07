/**
 * Dark mode (owner, 2026-12-07; round 6, part B).
 *
 * Light is the default for every visitor, whatever the system setting. The "Dark mode" button (the header from
 * 64rem, the menu below that) turns the night letter on and the choice is remembered. public/theme-init.js
 * applies a stored choice before the first paint. Everything follows the tokens in src/styles.css, the 3D layer
 * and the graph included, at run time.
 */
import { readFileSync } from 'node:fs'
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { luminance, pixelRow, test } from './helpers.ts'

const CSP = /add_header Content-Security-Policy "([^"]+)"/.exec(readFileSync('nginx.conf', 'utf8'))?.[1] ?? ''
const KEY = 'theme'
const GROUND = { light: 'rgb(255, 255, 255)', dark: 'rgb(20, 22, 27)' }
const INK = { light: 'rgb(20, 22, 27)', dark: 'rgb(241, 243, 247)' }
const DESKTOP = { width: 1440, height: 900 }

type Stored = 'dark' | 'light' | null
/** A visitor's browser: the stored theme, if any (the suite leaves the intro itself: e2e/helpers.ts). */
const visitor = (baseURL: string | undefined, theme: Stored): { cookies: never[]; origins: { origin: string; localStorage: { name: string; value: string }[] }[] } => ({
  cookies: [],
  origins: [
    {
      origin: new URL(baseURL ?? '').origin,
      localStorage: theme ? [{ name: KEY, value: theme }] : [],
    },
  ],
})
async function visit(browser: Browser, baseURL: string | undefined, theme: Stored, options: Parameters<Browser['newContext']>[0] = {}): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport: DESKTOP, ...options, storageState: visitor(baseURL, theme) })
  return { context, page: await context.newPage() }
}

const themeOf = (page: Page): Promise<string | null> => page.evaluate(() => document.documentElement.getAttribute('data-theme'))
const groundOf = (page: Page): Promise<string> => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const inkOf = (page: Page): Promise<string> => page.evaluate(() => getComputedStyle(document.body).color)
const stored = (page: Page): Promise<string | null> => page.evaluate((key) => window.localStorage.getItem(key), KEY)
const sideways = (page: Page): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const headerToggle = (page: Page) => page.locator('header.hd').getByRole('button', { name: 'Dark mode', exact: true })

/**
 * Every piece of text a visitor can see, with its colour against the ground it stands on (backgrounds composited
 * up the tree). Returns the ones under WCAG AA: 4.5:1, or 3:1 for large text (24px, or 18.66px bold).
 */
const lowContrast = (page: Page): Promise<{ checked: number; fails: string[] }> =>
  page.evaluate(() => {
    type C = { r: number; g: number; b: number; a: number }
    const parse = (c: string): C => {
      const m = (c.match(/[\d.]+/g) ?? []).map(Number)
      return { r: m[0] ?? 0, g: m[1] ?? 0, b: m[2] ?? 0, a: m[3] ?? 1 }
    }
    const over = (top: C, base: C): C => ({ r: top.r * top.a + base.r * (1 - top.a), g: top.g * top.a + base.g * (1 - top.a), b: top.b * top.a + base.b * (1 - top.a), a: 1 })
    const lum = (c: C): number => {
      const f = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
    }
    const groundOf = (el: Element): C => {
      const layers: C[] = []
      for (let a: Element | null = el; a; a = a.parentElement) {
        const bg = parse(getComputedStyle(a).backgroundColor)
        if (bg.a > 0) layers.push(bg)
        if (bg.a === 1) break
      }
      let base: C = { r: 255, g: 255, b: 255, a: 1 }
      for (const layer of layers.reverse()) base = over(layer, base)
      return base
    }
    const seen = new Set<Element>()
    const fails: string[] = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement
      if (!n.textContent?.trim() || !el || seen.has(el)) continue
      if (el.closest('[aria-hidden="true"], .sr-only, script, style, noscript, :disabled')) continue
      if (!el.checkVisibility({ visibilityProperty: true })) continue
      seen.add(el)
      const style = getComputedStyle(el)
      const ground = groundOf(el)
      const ink = over(parse(style.color), ground)
      const a = lum(ink)
      const b = lum(ground)
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      const size = parseFloat(style.fontSize)
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700)
      if (ratio < (large ? 3 : 4.5)) fails.push(`"${n.textContent.trim().slice(0, 28)}" ${style.color} on rgb(${[ground.r, ground.g, ground.b].map(Math.round).join(', ')}) = ${ratio.toFixed(2)} at ${String(size)}px`)
    }
    return { checked: seen.size, fails }
  })

test.describe('dark mode: the default and the button', () => {
  test('a first visit is light, also when the system asks for dark; the server HTML is the light page', async ({ browser, baseURL, request }) => {
    const { context, page } = await visit(browser, baseURL, null, { colorScheme: 'dark' })
    await page.goto('/')
    expect(await page.evaluate(() => window.matchMedia('(prefers-color-scheme: dark)').matches), 'the system asks for dark').toBe(true)
    expect(await themeOf(page)).toBeNull()
    expect(await groundOf(page)).toBe(GROUND.light)
    expect(await inkOf(page)).toBe(INK.light)
    await expect(headerToggle(page)).toHaveAttribute('aria-pressed', 'false')
    expect(await stored(page), 'nothing is stored until the visitor chooses').toBeNull()
    expect(await page.locator('meta[name="theme-color"]').getAttribute('content')).toBe('#ffffff')
    await context.close()

    // the prerendered pages: light, the button off, the init script a file in <head>, nothing inline
    for (const path of ['/', '/knowledge/laravel/', '/404.html']) {
      const html = await (await request.get(path)).text()
      const head = html.slice(0, html.indexOf('</head>'))
      expect(html, `${path}: no theme in the server HTML`).not.toMatch(/<html[^>]*data-theme/)
      expect(head, `${path}: the init script is a file in <head>`).toContain('<script src="/theme-init.js"></script>')
      expect(head.indexOf('/theme-init.js'), `${path}: before the stylesheet, so it never waits for it`).toBeLessThan(head.indexOf('rel="stylesheet"'))
      expect(html, `${path}: no style attribute`).not.toMatch(/\sstyle="/)
      const inline = [...html.matchAll(/<script(?![^>]*\ssrc=)([^>]*)>/g)].map((m) => m[1]?.trim())
      for (const attrs of inline) expect(attrs, `${path}: the only script without a src is the JSON-LD data block`).toBe('type="application/ld+json"')
      expect(html, `${path}: the button is off`).toMatch(/data-theme-toggle="true" aria-label="Dark mode" aria-pressed="false"/)
    }
  })

  test('the button turns dark mode on and off, says so, and the choice survives a reload', async ({ browser, baseURL }) => {
    const { context, page } = await visit(browser, baseURL, null)
    await page.goto('/')
    const toggle = headerToggle(page)
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(await themeOf(page)).toBe('dark')
    await expect.poll(() => groundOf(page)).toBe(GROUND.dark)
    await expect.poll(() => inkOf(page)).toBe(INK.dark)
    expect(await stored(page)).toBe('dark')
    expect(await page.locator('meta[name="theme-color"]').getAttribute('content')).toBe('#14161b')
    // the sun shows while it is on, the moon while it is off: one of the two, in the same box
    const icons = (): Promise<string> =>
      toggle.evaluate((el) =>
        ['.thm-moon', '.thm-sun']
          .map((s) => {
            const icon = el.querySelector(s)
            return `${s}:${icon ? getComputedStyle(icon).display : 'missing'}`
          })
          .join(' '),
      )
    expect(await icons()).toBe('.thm-moon:none .thm-sun:inline')

    await page.reload()
    expect(await themeOf(page)).toBe('dark')
    expect(await groundOf(page)).toBe(GROUND.dark)
    await expect(headerToggle(page)).toHaveAttribute('aria-pressed', 'true')

    // a topic page and the 404 page follow the same choice
    for (const path of ['/knowledge/laravel/', '/404.html']) {
      await page.goto(path)
      expect(await themeOf(page), path).toBe('dark')
      expect(await groundOf(page), path).toBe(GROUND.dark)
      expect(await page.getByRole('heading', { level: 1 }).evaluate((el) => getComputedStyle(el).color), path).toBe(INK.dark)
      await expect(headerToggle(page)).toHaveAttribute('aria-pressed', 'true')
    }

    // by keyboard, and back to light: stored too, so it is the visitor's choice from now on
    await page.goto('/')
    await headerToggle(page).focus()
    expect(await headerToggle(page).evaluate((el) => getComputedStyle(el).outlineStyle), 'a focus ring').toBe('solid')
    await page.keyboard.press('Enter')
    await expect(headerToggle(page)).toHaveAttribute('aria-pressed', 'false')
    expect(await themeOf(page)).toBeNull()
    await expect.poll(() => groundOf(page)).toBe(GROUND.light)
    expect(await stored(page)).toBe('light')
    expect(await icons()).toBe('.thm-moon:inline .thm-sun:none')
    expect(await page.locator('meta[name="theme-color"]').getAttribute('content')).toMatch(/^#fff(fff)?$/)
    await page.reload()
    expect(await groundOf(page)).toBe(GROUND.light)
    await expect(headerToggle(page)).toHaveAttribute('aria-pressed', 'false')
    await context.close()
  })

  test('no light flash: a stored dark choice is on the page before anything is painted, without the app script', async ({ browser, baseURL }) => {
    // 1. the page as the parser builds it: the theme is set before <body> exists, and the first frames are dark
    const { context, page } = await visit(browser, baseURL, 'dark')
    await page.addInitScript(() => {
      const seen = { atBody: 'unset', firstFrame: '', paints: [] as string[] }
      ;(window as unknown as { __flash: typeof seen }).__flash = seen
      const watch = new MutationObserver(() => {
        if (!document.body) return
        seen.atBody = document.documentElement.getAttribute('data-theme') ?? 'none'
        watch.disconnect()
      })
      watch.observe(document, { childList: true, subtree: true })
      requestAnimationFrame(() => {
        seen.firstFrame = `${document.body ? getComputedStyle(document.body).backgroundColor : 'no body'}`
      })
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) seen.paints.push(`${entry.name} ${getComputedStyle(document.body).backgroundColor}`)
      }).observe({ type: 'paint', buffered: true })
    })
    await page.goto('/')
    await page.waitForFunction(() => (window as unknown as { __flash: { paints: string[] } }).__flash.paints.length >= 2)
    const flash = await page.evaluate(() => (window as unknown as { __flash: { atBody: string; firstFrame: string; paints: string[] } }).__flash)
    expect(flash.atBody, 'dark before <body> is parsed').toBe('dark')
    expect(flash.firstFrame, 'the first frame').toBe(GROUND.dark)
    expect(flash.paints.sort()).toEqual([`first-contentful-paint ${GROUND.dark}`, `first-paint ${GROUND.dark}`])
    await context.close()

    // 2. with the app's own script blocked the page is still dark: only the init file and the stylesheet did it
    const blocked = await visit(browser, baseURL, 'dark')
    await blocked.page.route('**/assets/*.js', (route) => route.abort())
    await blocked.page.goto('/')
    expect(await themeOf(blocked.page)).toBe('dark')
    expect(await groundOf(blocked.page)).toBe(GROUND.dark)
    expect(await blocked.page.getByRole('heading', { level: 1 }).evaluate((el) => getComputedStyle(el).color)).toBe(INK.dark)
    // the sun is the icon already, before hydration could change anything
    expect(await blocked.page.locator('header.hd .thm .thm-sun').evaluate((el) => getComputedStyle(el).display)).toBe('inline')
    expect(await blocked.page.locator('header.hd .thm .thm-moon').evaluate((el) => getComputedStyle(el).display)).toBe('none')
    await blocked.context.close()

    // 3. a stored "light", and storage that throws: the light page
    const light = await visit(browser, baseURL, 'light', { colorScheme: 'dark' })
    await light.page.goto('/')
    expect(await themeOf(light.page)).toBeNull()
    await light.context.close()
    const broken = await visit(browser, baseURL, null)
    await broken.page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get: () => {
          throw new DOMException('denied', 'SecurityError')
        },
      })
    })
    const errors: string[] = []
    broken.page.on('pageerror', (e) => errors.push(e.message))
    await broken.page.goto('/')
    expect(await themeOf(broken.page)).toBeNull()
    expect(await groundOf(broken.page)).toBe(GROUND.light)
    // the button still works for this page
    await headerToggle(broken.page).click()
    await expect.poll(() => groundOf(broken.page)).toBe(GROUND.dark)
    expect(errors).toEqual([])
    await broken.context.close()
  })

  test('under the site CSP: the init file runs, the page is dark, the button works, nothing is refused', async ({ browser, baseURL }) => {
    const { context, page } = await visit(browser, baseURL, 'dark')
    const refused: string[] = []
    page.on('console', (msg) => {
      if (/Content Security Policy|Refused to/i.test(msg.text())) refused.push(msg.text())
    })
    await page.route(
      (url) => url.pathname === '/',
      async (route) => {
        const response = await route.fetch()
        await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': CSP } })
      },
    )
    const response = await page.goto('/')
    expect(response?.headers()['content-security-policy']).toBe(CSP)
    expect(await themeOf(page)).toBe('dark')
    expect(await groundOf(page)).toBe(GROUND.dark)
    await headerToggle(page).click()
    await expect.poll(() => groundOf(page)).toBe(GROUND.light)
    await headerToggle(page).click()
    await expect.poll(() => groundOf(page)).toBe(GROUND.dark)
    // nothing of the theme is an inline style: the header, the buttons and <html> carry no style attribute
    for (const selector of ['html', 'body', 'header.hd', 'header.hd .thm', 'header.hd .snd']) expect(await page.locator(selector).getAttribute('style'), selector).toBeNull()
    expect(refused).toEqual([])
    await context.close()
  })

  test('the change is a change of colour only: a short fade, at once under reduced motion, and nothing moves', async ({ browser, baseURL }) => {
    const boxes = (page: Page): Promise<string> =>
      page.evaluate(() =>
        ['.hd-logo', '.hd .snd', '.hd .thm', '.hd-cta', '.hero-title', '.hero-acts', '[data-hero-cast]']
          .map((s) => {
            const r = document.querySelector(s)?.getBoundingClientRect()
            return `${s}:${String(r?.left)},${String(r?.top)},${String(r?.width)},${String(r?.height)}`
          })
          .join(' '),
      )
    const { context, page } = await visit(browser, baseURL, null)
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    const before = await boxes(page)
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    // what <html> looked like at every change of its class or theme, and the body's transition while it fades
    await page.evaluate(() => {
      const log: string[] = []
      ;(window as unknown as { __fade: string[] }).__fade = log
      new MutationObserver(() => {
        const root = document.documentElement
        const fading = root.classList.contains('theme-fade')
        log.push(`${fading ? 'fade' : 'still'} ${root.getAttribute('data-theme') ?? 'light'}${fading ? ` ${getComputedStyle(document.body).transitionProperty}` : ''}`)
      }).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] })
    })
    await headerToggle(page).click()
    await expect.poll(() => page.evaluate(() => (window as unknown as { __fade: string[] }).__fade.at(-1))).toBe('still dark')
    const fade = await page.evaluate(() => (window as unknown as { __fade: string[] }).__fade)
    expect(fade[0], 'the fade is on as the theme changes').toContain('fade ')
    expect(fade.find((f) => f.startsWith('fade dark')), 'colour properties only').toBe('fade dark background-color, color, border-color, box-shadow, fill, stroke')
    expect(await groundOf(page)).toBe(GROUND.dark)
    expect(await boxes(page), 'every part where it was').toBe(before)
    expect(await page.evaluate(() => document.documentElement.scrollHeight), 'the page is as long as it was').toBe(height)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await context.close()

    const still = await visit(browser, baseURL, null, { reducedMotion: 'reduce' })
    await still.page.goto('/')
    await headerToggle(still.page).click()
    expect(await still.page.evaluate(() => document.documentElement.classList.contains('theme-fade')), 'no fade under reduced motion').toBe(false)
    expect(await groundOf(still.page), 'dark at once').toBe(GROUND.dark)
    await still.context.close()
  })
})

// Owner, 2026-12-07: there is no section menu. The header tests lost their nav part (centred, on one line) and
// gained the phone widths; the phone menu test became the phone bar test below.
test.describe('dark mode: the header', () => {
  for (const width of [320, 390, 1024, 1440]) {
    for (const theme of ['light', 'dark'] as const) {
      test(`the header at ${String(width)}px, ${theme}: seal, speaker, dark mode and button on one row, none overlapping, no nav, no sideways scroll`, async ({ browser, baseURL }) => {
        const { context, page } = await visit(browser, baseURL, theme, { viewport: { width, height: width === 1024 ? 768 : 900 } })
        await page.goto('/')
        await page.evaluate(() => document.fonts.ready)
        const parts = (): Promise<{ name: string; x: number; y: number; w: number; h: number }[]> =>
          page.evaluate(() =>
            [
              ['seal', '.hd-logo'],
              ['speaker', '.hd .snd'],
              ['dark mode', '.hd .thm'],
              ['button', '.hd-cta'],
            ].map(([name, selector]) => {
              const r = document.querySelector(selector ?? '')?.getBoundingClientRect()
              return { name: name ?? '', x: r?.left ?? -1, y: r?.top ?? -1, w: r?.width ?? 0, h: r?.height ?? 0 }
            }),
          )
        const before = await parts()
        for (const p of before) {
          expect(p.w, `${p.name} is shown`).toBeGreaterThan(0)
          expect(p.x, `${p.name} inside the window`).toBeGreaterThanOrEqual(0)
          expect(p.x + p.w, `${p.name} inside the window`).toBeLessThanOrEqual(width)
        }
        for (let i = 1; i < before.length; i++) {
          const a = before[i - 1]
          const b = before[i]
          if (!a || !b) throw new Error('no part')
          expect(b.x - (a.x + a.w), `${a.name} clear of ${b.name}`).toBeGreaterThanOrEqual(2)
        }
        const button = before[2]
        expect(button?.w).toBeGreaterThanOrEqual(44)
        expect(button?.h).toBeGreaterThanOrEqual(44)
        // one row (the seal is tilted, so within a few px), and no section menu of any kind
        const mids = before.map((p) => p.y + p.h / 2)
        expect(Math.max(...mids) - Math.min(...mids), 'on one row').toBeLessThanOrEqual(6)
        await expect(page.locator('.hd nav, .hd ul, #mobile-menu')).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0)
        expect(await sideways(page)).toBeLessThanOrEqual(0)
        expect(await groundOf(page)).toBe(GROUND[theme])

        // hover changes colour only; a press changes the theme and moves nothing
        const toggle = headerToggle(page)
        const look = (): Promise<string> => toggle.evaluate((el) => `${getComputedStyle(el).transform}|${getComputedStyle(el).translate}|${getComputedStyle(el).boxShadow.replace(/rgba?\([^)]*\)/, 'ink')}`)
        const rest = await look()
        await toggle.hover()
        await page.waitForTimeout(350)
        expect(await look(), 'hover moves nothing').toBe(rest)
        await toggle.click()
        await expect.poll(() => groundOf(page)).toBe(GROUND[theme === 'dark' ? 'light' : 'dark'])
        await page.mouse.move(width / 2, 500)
        expect(await parts(), 'pressed: every part where it was').toEqual(before)
        expect(await sideways(page)).toBeLessThanOrEqual(0)
        // it follows the speaker in the tab order
        await page.locator('.hd .snd').focus()
        await page.keyboard.press('Tab')
        await expect(toggle).toBeFocused()
        await context.close()
      })
    }
  }

  test('phone, 390px: the dark mode button in the bar itself, a 44 px target named "Dark mode", and remembered', async ({ browser, baseURL }) => {
    const { context, page } = await visit(browser, baseURL, null, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Dark mode' })).toHaveCount(1)
    const button = page.locator('header.hd').getByRole('button', { name: 'Dark mode', exact: true })
    await expect(button).toBeVisible()
    await expect(button).toBeInViewport({ ratio: 1 })
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    const box = await button.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(44)
    expect(box?.width).toBeGreaterThanOrEqual(44)
    const bar = await page.locator('header.hd').boundingBox()
    expect(box?.y ?? -1, 'inside the bar').toBeGreaterThanOrEqual(bar?.y ?? 0)
    expect((box?.y ?? 0) + (box?.height ?? 0), 'inside the bar').toBeLessThanOrEqual((bar?.y ?? 0) + (bar?.height ?? 0))
    const places = (): Promise<number[]> => page.locator('.hd-logo, .hd .snd, .hd .thm, .hd-cta').evaluateAll((els) => els.flatMap((el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height] }))
    const before = await places()
    await button.tap()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => groundOf(page)).toBe(GROUND.dark)
    expect(await places(), 'pressed: nothing in the bar moved').toEqual(before)
    // the bar itself is dark too, still solid, with its hairline
    const look = await page.locator('header.hd').evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, line: getComputedStyle(el).borderBottomWidth }))
    expect(look.bg, 'the bar is dark too').toBe(GROUND.dark)
    expect(look.line).toBe('1px')
    expect(await stored(page)).toBe('dark')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    // it follows the speaker in the tab order, and the button follows it
    await page.locator('.hd .snd').focus()
    await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.locator('.hd-cta')).toBeFocused()
    await page.reload()
    expect(await groundOf(page)).toBe(GROUND.dark)
    await expect(page.locator('header.hd').getByRole('button', { name: 'Dark mode', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await context.close()
  })
})

test.describe('dark mode: everything follows', () => {
  for (const size of [
    { name: '1440', options: { viewport: DESKTOP } },
    { name: '390', options: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ] as const) {
    test(`every text on the page passes WCAG AA against its ground in dark, at ${size.name}: home, the chat, the graph panel, a topic page, the 404`, async ({ browser, baseURL }) => {
      test.setTimeout(90_000)
      // reduced motion: every section is in its final place and nothing is mid-fade when the colours are read
      const { context, page } = await visit(browser, baseURL, 'dark', { ...size.options, reducedMotion: 'reduce' })
      await page.goto('/')
      await page.evaluate(() => document.fonts.ready)
      expect(await groundOf(page)).toBe(GROUND.dark)
      const home = await lowContrast(page)
      expect(home.checked, 'the whole page was read').toBeGreaterThan(250)
      expect(home.fails, 'home').toEqual([])
      expect(await sideways(page)).toBeLessThanOrEqual(0)

      // (the phone menu went on 2026-12-07; the bar and its four stickers are part of the page read above)

      // the chat widget, open
      await page.getByRole('button', { name: "Chat with Safwan's AI assistant" }).click()
      await expect(page.getByRole('dialog', { name: 'AI assistant chat' })).toBeVisible()
      const chat = await lowContrast(page)
      expect(chat.fails, 'the chat').toEqual([])
      await page.getByRole('button', { name: 'Close chat' }).click()

      // a topic tile opens the graph's panel
      await page.locator('#group-backend a.topic-tile').first().click()
      await expect(page.locator('[id^="graph-panel-title"]').first()).toBeVisible({ timeout: 15_000 })
      const panel = await lowContrast(page)
      expect(panel.fails, 'the graph panel').toEqual([])

      for (const path of ['/knowledge/laravel/', '/404.html']) {
        await page.goto(path)
        await page.evaluate(() => document.fonts.ready)
        expect(await groundOf(page), path).toBe(GROUND.dark)
        const read = await lowContrast(page)
        expect(read.checked, path).toBeGreaterThan(10)
        expect(read.fails, path).toEqual([])
        expect(await sideways(page), path).toBeLessThanOrEqual(0)
      }
      await context.close()
    })
  }

  test('the same walk finds nothing in light either (the checker is not blind)', async ({ browser, baseURL }) => {
    const { context, page } = await visit(browser, baseURL, null, { reducedMotion: 'reduce' })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    const light = await lowContrast(page)
    expect(light.fails).toEqual([])
    // and it does see a bad pair: the soft grey of the light page on the dark ground
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark')
      document.documentElement.style.setProperty('--color-soft', '#4a5060')
    })
    const broken = await lowContrast(page)
    expect(broken.fails.length, 'a low pair is reported').toBeGreaterThan(10)
    await context.close()
  })

  test('brand marks keep their colours; the ones too dark for the dark page get a light outline, in dark only', async ({ browser, baseURL }) => {
    const { context, page } = await visit(browser, baseURL, 'dark')
    await page.goto('/')
    const marks = (): Promise<Record<string, { fill: string; stroke: string; dim: boolean }>> =>
      page.evaluate(() => {
        const out: Record<string, { fill: string; stroke: string; dim: boolean }> = {}
        for (const tile of document.querySelectorAll('#skills .topic-tile')) {
          const path = tile.querySelector('[data-topic-mark="brand"] path')
          if (!path) continue
          const style = getComputedStyle(path)
          out[tile.textContent?.trim() ?? ''] = { fill: style.fill, stroke: style.stroke, dim: path.parentElement?.classList.contains('logo-dim') ?? false }
        }
        return out
      })
    const dark = await marks()
    for (const name of ['AWS', 'Next.js', 'Expo', 'Cursor', 'Three.js', 'MQTT', 'Node-RED', 'MariaDB', 'SQLite']) {
      expect(dark[name]?.dim, `${name} is marked`).toBe(true)
      expect(dark[name]?.stroke, `${name} has the light outline`).toBe(INK.dark)
    }
    expect(dark.AWS?.fill, 'the brand colour stays').toBe('rgb(35, 47, 62)')
    expect(dark['Next.js']?.fill).toBe('rgb(0, 0, 0)')
    for (const name of ['Laravel', 'Vue.js', 'React', 'Docker', 'TypeScript', 'Redis']) {
      expect(dark[name]?.dim, `${name} needs none`).toBe(false)
      expect(dark[name]?.stroke, `${name} has no outline`).toBe('none')
    }
    expect(dark.Laravel?.fill).toBe('rgb(255, 45, 32)')
    // the hero stack: the same rule (AWS, MQTT and Node-RED are in it)
    const hero = await page.evaluate(() =>
      [...document.querySelectorAll('#home [data-hero-word] svg.logo')].map((svg) => `${String(svg.classList.contains('logo-dim'))}:${getComputedStyle(svg.querySelector('path') ?? svg).stroke}`),
    )
    expect(hero.filter((h) => h === 'true:rgb(241, 243, 247)').length, 'three dark marks in the hero stack').toBe(3)
    expect(hero.filter((h) => h === 'false:none').length).toBe(hero.length - 3)

    // light: no outline on any of them
    await headerToggle(page).click()
    await expect.poll(() => groundOf(page)).toBe(GROUND.light)
    const light = await marks()
    for (const [name, mark] of Object.entries(light)) expect(mark.stroke, `${name} in light`).toBe('none')
    expect(light.AWS?.fill).toBe('rgb(35, 47, 62)')
    await context.close()
  })

  test('potions and topic marks take the lifted group colours in dark, the page colours in light', async ({ browser, baseURL }) => {
    const { context, page } = await visit(browser, baseURL, 'dark')
    await page.goto('/')
    const read = (): Promise<Record<string, { liquid: string; outline: string; glass: string; icon: string }>> =>
      page.evaluate(() => {
        const out: Record<string, { liquid: string; outline: string; glass: string; icon: string }> = {}
        for (const group of document.querySelectorAll('[data-potion-group]')) {
          const css = (selector: string, prop: 'fill' | 'stroke'): string => {
            const el = group.querySelector(selector)
            return el ? getComputedStyle(el)[prop] : ''
          }
          out[group.id] = { liquid: css('[data-potion-liquid]', 'fill'), outline: css('.potion-line', 'stroke'), glass: css('.potion-glass', 'fill'), icon: css('.logo-line path', 'stroke') }
        }
        return out
      })
    const dark = await read()
    expect(dark['group-backend']).toEqual({ liquid: 'rgb(102, 136, 216)', outline: INK.dark, glass: GROUND.dark, icon: 'rgb(102, 136, 216)' })
    expect(dark['group-frontend']?.liquid).toBe('rgb(79, 159, 220)')
    expect(dark['group-ai']?.liquid).toBe('rgb(154, 162, 232)')
    expect(dark['group-iot']?.liquid).toBe('rgb(192, 141, 90)')
    expect(dark['group-devops']?.liquid).toBe('rgb(147, 160, 181)')
    expect(dark['group-ventures']?.liquid).toBe('rgb(212, 162, 64)')
    await headerToggle(page).click()
    await expect.poll(() => groundOf(page)).toBe(GROUND.light)
    await expect.poll(async () => (await read())['group-backend']).toEqual({ liquid: 'rgb(43, 74, 128)', outline: INK.light, glass: GROUND.light, icon: 'rgb(43, 74, 128)' })
    await context.close()
  })
})

interface MagicHook {
  phase: string
  frames: number
  colors: { ink: string; light: string; rim: string }
  memory: { geometries: number; textures: number; models: string }
  dragon: { state: string; stage: string; target: string; box: { x: number; y: number; w: number; h: number } }
  wizard: { instances: number }
}
const magic = (page: Page): Promise<MagicHook> => page.evaluate(() => (window as unknown as { __magic: MagicHook }).__magic)

test.describe('dark mode: the 3D layer and the graph change at run time', () => {
  test('the characters: the sticker edge and the lights change with the theme, on the same rig, with no reload', async ({ browser, baseURL }) => {
    test.setTimeout(90_000)
    const { context, page } = await visit(browser, baseURL, null)
    let loads = 0
    page.on('load', () => loads++)
    await page.goto('/?debug=magic')
    await expect.poll(async () => (await magic(page)).phase, { timeout: 30_000 }).toBe('live')
    await expect.poll(async () => { const d = (await magic(page)).dragon; return `${d.stage}|${d.target}|${d.state === 'travel' ? 'moving' : 'still'}` }, { timeout: 25_000 }).toBe('home||still')
    await page.waitForTimeout(1500)

    /**
     * Frosty's sticker edge: the darkest of the first drawn pixels met from the left of his box, on a row through
     * his middle. On the light page that is the ink ring around the white clay; on the dark page the ring is
     * light, so nothing dark stands between the ground and the clay.
     */
    const edge = async (): Promise<number> => {
      const box = (await magic(page)).dragon.box
      const clip = { x: Math.max(0, Math.round(box.x - 24)), y: Math.round(box.y), width: Math.round(box.w + 48), height: Math.round(box.h) }
      const found: number[] = []
      // five rows down his body; the middle one of the five readings, so a wing tip or his tail on one row does not decide
      for (const part of [0.25, 0.35, 0.45, 0.55, 0.65]) {
        const row = await pixelRow(page, clip, clip.height * part)
        const ground = row[0]
        if (!ground) throw new Error('no pixels')
        const first = row.findIndex((p) => Math.abs(p[0] - ground[0]) + Math.abs(p[1] - ground[1]) + Math.abs(p[2] - ground[2]) > 90)
        // (the first pixel can be a blend of the ground and the edge: read the two after it)
        const [a, b] = [row[first + 1], row[first + 2]]
        if (first >= 0 && a && b) found.push(Math.min(luminance(a), luminance(b)))
      }
      if (found.length < 3) throw new Error('no edge found')
      return found.sort((x, y) => x - y)[Math.floor(found.length / 2)] ?? -1
    }
    const before = await magic(page)
    // (the built stylesheet writes white as #fff)
    expect(before.colors).toEqual({ ink: '#14161b', light: '#fff', rim: '#fff' })
    expect(await edge(), 'light page: an ink edge').toBeLessThan(0.05)

    await headerToggle(page).click()
    await expect.poll(async () => (await magic(page)).colors).toEqual({ ink: '#f1f3f7', light: '#c9d0e6', rim: '#8fa5f2' })
    await expect.poll(edge, { message: 'dark page: a light edge' }).toBeGreaterThan(0.25)
    const after = await magic(page)
    expect(after.frames, 'a new frame was drawn').toBeGreaterThan(before.frames)
    expect(after.wizard.instances, 'the same wizard').toBe(before.wizard.instances)
    expect(after.memory, 'nothing was built again: the same geometries, textures and models').toEqual(before.memory)
    expect(after.phase).toBe('live')

    await headerToggle(page).click()
    await expect.poll(async () => (await magic(page)).colors.ink).toBe('#14161b')
    await expect.poll(edge, { message: 'light again: an ink edge' }).toBeLessThan(0.05)
    expect((await magic(page)).memory).toEqual(before.memory)
    expect(loads, 'one page load').toBe(1)
    await context.close()
  })

  test('the graph: nodes, label dots and the ground change with the theme, with no reload', async ({ browser, baseURL }) => {
    test.setTimeout(90_000)
    const { context, page } = await visit(browser, baseURL, null)
    let loads = 0
    page.on('load', () => loads++)
    await page.goto('/')
    await page.locator('[data-graph-stage]').evaluate((el) => {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 120, behavior: 'instant' })
    })
    const viewport = page.getByTestId('graph-viewport')
    const label = viewport.locator('.graph-label[data-node="laravel"]')
    await expect(label).toBeVisible({ timeout: 30_000 })
    // still: the node stays where it is from one read to the next
    const at = (): Promise<string> => label.evaluate((el) => `${el.dataset.sx ?? ''},${el.dataset.sy ?? ''}`)
    await expect
      .poll(
        async () => {
          const a = await at()
          await page.waitForTimeout(500)
          return a === (await at())
        },
        { timeout: 20_000 },
      )
      .toBe(true)

    /** The pixel at the middle of the Laravel node (a backend topic), and the graph's own ground beside its edge. */
    const sample = async (): Promise<{ node: [number, number, number]; dot: string; ground: string; fade: string }> => {
      const box = await viewport.boundingBox()
      if (!box) throw new Error('no viewport')
      const [sx, sy] = (await at()).split(',').map(Number)
      const row = await pixelRow(page, { x: box.x + (sx ?? 0) - 3, y: box.y + (sy ?? 0) - 3, width: 6, height: 6 }, 3)
      const node = row[3]
      if (!node) throw new Error('no pixel')
      const dot = await label.evaluate((el) => el.style.getPropertyValue('--dot'))
      const ground = await label.evaluate((el) => getComputedStyle(el).backgroundColor)
      const fade = await page.locator('.graph-fade').evaluate((el) => getComputedStyle(el).backgroundImage)
      return { node, dot, ground, fade }
    }
    const light = await sample()
    expect(light.dot).toBe('#2b4a80')
    expect(light.ground).toBe(GROUND.light)
    expect(light.fade).toContain('rgb(255, 255, 255)')
    // the deep blue of the light page: blue well over red, and dark
    expect(light.node[2] - light.node[0], 'a blue node').toBeGreaterThan(40)
    expect(luminance(light.node)).toBeLessThan(0.16)

    await page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: 'instant' })
    })
    await headerToggle(page).click()
    await expect.poll(() => groundOf(page)).toBe(GROUND.dark)
    await page.locator('[data-graph-stage]').evaluate((el) => {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 120, behavior: 'instant' })
    })
    await expect(label).toBeVisible()
    await expect.poll(async () => (await sample()).dot).toBe('#6688d8')
    await expect.poll(async () => luminance((await sample()).node), { message: 'the lifted blue', timeout: 10_000 }).toBeGreaterThan(0.2)
    const dark = await sample()
    expect(dark.node[2] - dark.node[0], 'still a blue node').toBeGreaterThan(40)
    expect(dark.ground).toBe(GROUND.dark)
    expect(dark.fade).toContain('rgb(20, 22, 27)')
    expect(dark.fade).not.toContain('rgb(255, 255, 255)')
    expect(loads, 'one page load').toBe(1)
    await context.close()
  })
})
