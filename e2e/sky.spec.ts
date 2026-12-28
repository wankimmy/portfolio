/**
 * The wand cursor, the wand's trail and the night sky (owner, 2026-12-28; .bossku/DESIGN.md). The OS cursor is not
 * in screenshots, so the cursor is checked as computed style and the files it names; the trail and the glow as the
 * pixels of their canvases.
 */
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { test, WITH_INTRO } from './helpers.ts'

const DESKTOP = { width: 1440, height: 900 }

async function visit(browser: Browser, baseURL: string | undefined, theme: 'light' | 'dark', options: Parameters<Browser['newContext']>[0] = {}): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    viewport: DESKTOP,
    storageState: { cookies: [], origins: [{ origin: new URL(baseURL ?? '').origin, localStorage: [{ name: 'theme', value: theme }] }] },
    ...options,
  })
  return { context, page: await context.newPage() }
}

const cursorOf = (page: Page, selector: string): Promise<string> => page.locator(selector).first().evaluate((el) => getComputedStyle(el).cursor)
/** How many pixels of a canvas are not fully clear. */
const painted = (page: Page, selector: string): Promise<number> =>
  page.evaluate((s) => {
    const canvas = document.querySelector<HTMLCanvasElement>(s)
    const data = canvas?.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data
    let n = 0
    for (let i = 3; data && i < data.length; i += 4) if ((data[i] ?? 0) > 0) n++
    return n
  }, selector)
const state = (page: Page): Promise<string> => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.fx')].map((c) => c.dataset.state).join(' '))

async function sweep(page: Page, from = 200, y = 300): Promise<void> {
  for (let i = 0; i < 12; i++) {
    await page.mouse.move(from + i * 30, y + (i % 3) * 12)
    await page.waitForTimeout(16)
  }
}
/** The first move loads the magic; wait for its two canvases, then move again. */
async function wake(page: Page): Promise<void> {
  await page.mouse.move(100, 100)
  await expect(page.locator('.fx')).toHaveCount(2)
  await sweep(page)
}

test.describe('the wand cursor', () => {
  test('on the page, on links and buttons (charged), in text fields, and the files it names exist', async ({ browser, baseURL, request }) => {
    const { context, page } = await visit(browser, baseURL, 'light')
    await page.goto('/')
    const body = await cursorOf(page, 'body')
    expect(body).toContain('/cursors/wand.png')
    expect(body).toContain('wand-2x.png')
    expect(body).toMatch(/8 8, auto$/)
    for (const selector of ['.hero-acts a', '.hd .thm', '.hd .snd', '.hd-logo', '#experience summary', '.potion-btn', '#skills a.topic-tile']) {
      const cursor = await cursorOf(page, selector)
      expect(cursor, selector).toContain('/cursors/wand-charged.png')
      expect(cursor, selector).toMatch(/8 8, pointer$/)
    }
    expect(await cursorOf(page, '#skills span.topic-tile'), 'a tile that is not a link').toMatch(/wand\.png.*auto$/)
    await page.getByRole('button', { name: "Chat with Safwan's AI assistant" }).click()
    expect(await cursorOf(page, '#chat-input'), 'a text field keeps the text cursor').toBe('text')
    expect(await cursorOf(page, 'button[aria-label="Send message"]'), 'a disabled button is not charged').toMatch(/wand\.png.*auto$/)
    for (const name of ['wand', 'wand-2x', 'wand-charged', 'wand-charged-2x']) {
      const res = await request.get(`/cursors/${name}.png`)
      expect(res.status(), name).toBe(200)
      const png = await res.body()
      // PNG header: width and height
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], name).toEqual(name.endsWith('2x') ? [64, 64] : [32, 32])
    }
    for (const path of ['/knowledge/laravel/', '/404.html']) {
      await page.goto(path)
      expect(await cursorOf(page, 'body'), path).toContain('/cursors/wand.png')
      expect(await cursorOf(page, '.hd-cta'), path).toContain('wand-charged.png')
    }
    await context.close()
  })

  test('the graph: a label and a node under the pointer show the charged wand, never the old hand', async ({ browser, baseURL }) => {
    test.setTimeout(90_000)
    const { context, page } = await visit(browser, baseURL, 'light')
    await page.goto('/')
    await page.locator('[data-graph-stage]').evaluate((el) => {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 120, behavior: 'instant' })
    })
    const viewport = page.getByTestId('graph-viewport')
    const label = viewport.locator('.graph-label[data-node="laravel"]')
    await expect(label).toBeVisible({ timeout: 30_000 })
    expect(await label.evaluate((el) => getComputedStyle(el).cursor)).toContain('wand-charged.png')
    await expect(async () => {
      const box = await viewport.boundingBox()
      const [sx, sy] = await label.evaluate((el) => [Number(el.dataset.sx), Number(el.dataset.sy)])
      await page.mouse.move((box?.x ?? 0) + (sx ?? 0), (box?.y ?? 0) + (sy ?? 0))
      await expect(viewport).toHaveAttribute('data-hot', '', { timeout: 500 })
    }).toPass({ timeout: 30_000 })
    expect(await viewport.evaluate((el) => getComputedStyle(el).cursor)).toContain('wand-charged.png')
    expect(await viewport.evaluate((el) => el.style.cursor), 'no inline cursor').toBe('')
    await context.close()
  })

  test('touch: no wand, and a tap or a drag makes no magic', async ({ browser, baseURL }) => {
    const { context, page } = await visit(browser, baseURL, 'dark', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    await page.goto('/')
    expect(await cursorOf(page, 'body')).toBe('auto')
    const cdp = await context.newCDPSession(page)
    await page.touchscreen.tap(200, 600)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 600 }] })
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: 600 - i * 20 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(400)
    await expect(page.locator('.fx')).toHaveCount(0)
    await context.close()
  })
})

test.describe('the trail', () => {
  test('appears as the mouse moves, then the loop stops; a click bursts; a theme change mid-trail is fine', async ({ browser, baseURL }) => {
    // a long story in one page: fades to wait for, several times over
    test.setTimeout(60_000)
    const { context, page } = await visit(browser, baseURL, 'light')
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/')
    await expect(page.locator('.fx'), 'nothing before the mouse moves').toHaveCount(0)
    await wake(page)
    expect(await state(page)).toBe('run run')
    await expect.poll(() => painted(page, '.fx-trail')).toBeGreaterThan(50)
    // (the glow lets go within a second, so the wand keeps moving while we look)
    await expect
      .poll(async () => {
        await sweep(page)
        return painted(page, '.fx-glow')
      }, { message: 'the stars near the wand light up' })
      .toBeGreaterThan(0)
    const layer = await page.locator('.fx-trail').evaluate((el) => ({ events: getComputedStyle(el).pointerEvents, hidden: el.getAttribute('aria-hidden'), z: Number(getComputedStyle(el).zIndex) }))
    expect(layer).toEqual({ events: 'none', hidden: 'true', z: 70 })
    // still mouse: everything fades within its second and the loop ends
    await expect.poll(() => state(page), { timeout: 4000 }).toBe('idle idle')
    expect(await painted(page, '.fx-trail')).toBe(0)
    expect(await painted(page, '.fx-glow')).toBe(0)

    await page.mouse.down()
    await page.mouse.up()
    await expect.poll(() => page.locator('.fx-trail').getAttribute('data-particles').then(Number)).toBeGreaterThan(5)
    await page.locator('header.hd .thm').click()
    await sweep(page)
    await expect.poll(() => painted(page, '.fx-trail')).toBeGreaterThan(50)
    await expect.poll(() => state(page), { timeout: 4000 }).toBe('idle idle')
    // the cap holds under a flood
    for (let i = 0; i < 12; i++) {
      await page.mouse.down()
      await page.mouse.up()
    }
    expect(Number(await page.locator('.fx-trail').getAttribute('data-particles'))).toBeLessThanOrEqual(64)
    expect(errors).toEqual([])
    await context.close()
  })

  test('none over a text field; the tab going away stops it; a scroll and a resize under it are fine', async ({ browser, baseURL }) => {
    const { context, page } = await visit(browser, baseURL, 'dark')
    await page.goto('/')
    await wake(page)
    await expect.poll(() => state(page), { timeout: 4000 }).toBe('idle idle')
    await page.getByRole('button', { name: "Chat with Safwan's AI assistant" }).click()
    await page.waitForTimeout(2000)
    const box = await page.locator('#chat-input').boundingBox()
    if (!box) throw new Error('no chat input')
    await page.mouse.move(box.x + 5, box.y + box.height / 2)
    await expect.poll(() => state(page), { timeout: 4000 }).toBe('idle idle')
    for (let i = 1; i < 8; i++) await page.mouse.move(box.x + 5 + i * 20, box.y + box.height / 2)
    expect(await state(page), 'no trail in the text field').toBe('idle idle')

    await page.getByRole('button', { name: 'Close chat' }).click()
    await sweep(page)
    await page.mouse.wheel(0, 400)
    await page.setViewportSize({ width: 900, height: 700 })
    expect(await page.locator('.fx-trail').evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(900)
    await sweep(page, 100, 200)
    expect(await state(page)).toBe('run run')
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(await state(page)).toBe('idle idle')
    expect(await painted(page, '.fx-trail')).toBe(0)
    await context.close()
  })

  test('reduced motion: no magic at all, the wand and the still sky stay; the setting is followed live', async ({ browser, baseURL }) => {
    const { context, page } = await visit(browser, baseURL, 'dark', { reducedMotion: 'reduce' })
    await page.goto('/')
    await sweep(page)
    await page.mouse.down()
    await page.mouse.up()
    await page.waitForTimeout(300)
    await expect(page.locator('.fx')).toHaveCount(0)
    expect(await cursorOf(page, 'body')).toContain('wand.png')
    await expect(page.locator('.moon')).toBeVisible()
    expect(await page.locator('.twinkle').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none')

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await wake(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(page.locator('.fx')).toHaveCount(0)
    await context.close()
  })

  test('works on a topic page and on the 404', async ({ browser, baseURL }) => {
    const { context, page } = await visit(browser, baseURL, 'dark')
    for (const path of ['/knowledge/laravel/', '/404.html']) {
      await page.goto(path)
      await wake(page)
      await expect.poll(() => painted(page, '.fx-trail'), { message: path }).toBeGreaterThan(20)
    }
    await context.close()
  })

  test('works over the intro', async ({ browser }) => {
    const context = await browser.newContext({ viewport: DESKTOP, storageState: WITH_INTRO })
    const page = await context.newPage()
    await page.goto('/')
    await expect(page.locator('.magic-intro-ui')).toBeVisible()
    await wake(page)
    await expect.poll(() => painted(page, '.fx-trail')).toBeGreaterThan(20)
    await expect(page.locator('.magic-intro-ui'), 'moving did not skip it').toBeVisible()
    expect(await cursorOf(page, '.magic-skip')).toContain('wand-charged.png')
    await context.close()
  })
})

/** Everything the moon and the bright stars must stay clear of, as boxes; the words as their line boxes. */
const overlaps = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    type R = { left: number; right: number; top: number; bottom: number }
    const lines = (selector: string): [string, R][] =>
      [...document.querySelectorAll(selector)].flatMap((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return [...range.getClientRects()].map((r): [string, R] => [`${selector} "${el.textContent?.trim().slice(0, 20) ?? ''}"`, r])
      })
    const boxes = (selector: string): [string, R][] =>
      [...document.querySelectorAll(selector)].filter((el) => el.getClientRects().length > 0).map((el): [string, R] => [selector, el.getBoundingClientRect()])
    const keepClear = [
      ...lines('.hero-title > *'),
      ...lines('.hero-sub'),
      ...lines('.hero-facts dt'),
      ...lines('.hero-facts dd'),
      ...boxes('.hero-acts > a'),
      ...boxes('.hd > a, .hd .snd, .hd .thm'),
      ...boxes('#home [data-hero-word]'),
      ...boxes('.hero-wizard, .hero-hi, .hero-perch'),
    ]
    const hit = (a: R, b: R): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    const sky: [string, R][] = [...boxes('.moon'), ...[...document.querySelectorAll('.night-star')].flatMap((el): [string, R][] => (el.getClientRects().length ? [[`star in ${el.closest('svg')?.parentElement?.getAttribute('class') ?? ''}`, el.getBoundingClientRect()]] : []))]
    // the header's stickers may stand over a star behind them (they are solid); never over the moon
    const out = sky.flatMap(([name, r]) => keepClear.filter(([other, k]) => hit(r, k) && !(name !== '.moon' && other.startsWith('.hd'))).map(([other]) => `${name} on ${other}`))
    const moon = document.querySelector('.moon')?.getBoundingClientRect()
    const header = document.querySelector('.hd')?.getBoundingClientRect()
    if (!moon || moon.width === 0) out.push('no moon')
    else if (header && moon.top < header.bottom) out.push('moon under the header bar')
    else if (moon.left < 0 || moon.right > document.documentElement.clientWidth) out.push('moon off the screen')
    return out
  })

test.describe('the night sky', () => {
  test('stars and the moon only in dark; the light page keeps its faint field; the server HTML carries the field', async ({ browser, baseURL, request }) => {
    const { context, page } = await visit(browser, baseURL, 'light')
    await page.goto('/')
    await expect(page.locator('.hero-night')).toBeHidden()
    await expect(page.locator('.sky')).toHaveAttribute('aria-hidden', 'true')
    const star = (): Promise<string> => page.locator('.sky .sky-star').first().evaluate((el) => getComputedStyle(el).fill)
    expect(await star()).toBe('rgb(220, 223, 230)')
    /** Presses the theme button and names the transitions the night layer starts (frames are too slow here to time them). */
    const fade = (): Promise<string[]> =>
      page.evaluate(() => {
        document.querySelector<HTMLElement>('header.hd .thm')?.click()
        const night = document.querySelector('.hero-night') as Element
        void getComputedStyle(night).opacity
        return night.getAnimations().map((a) => `${(a as CSSTransition).transitionProperty} ${String(a.effect?.getTiming().duration)}`)
      })
    expect(await fade(), 'the night fades in').toContain('opacity 220')
    await expect(page.locator('.moon')).toBeVisible()
    await expect(page.locator('.hero-night')).toHaveCSS('opacity', '1')
    await expect.poll(star).toBe('rgb(56, 60, 76)')
    // the sky is behind the page: a card is solid over it, a quiet section lets it through
    const grounds = await page.evaluate(() => ['.letter', '#projects', '#pricing', '#contact'].map((s) => getComputedStyle(document.querySelector(s) as Element).backgroundColor))
    expect(grounds).toEqual(['rgb(6, 7, 12)', 'rgba(18, 21, 33, 0.55)', 'rgba(18, 21, 33, 0.55)', 'rgba(0, 0, 0, 0)'])
    expect(await page.locator('.sky').evaluate((el) => getComputedStyle(el).zIndex)).toBe('-1')
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('theme-fade'))).toBe(false)
    const going = await fade()
    expect(going, 'the night fades out, still drawn until it has').toEqual(expect.arrayContaining(['opacity 220', 'display 220']))
    await expect(page.locator('.hero-night')).toBeHidden()
    await context.close()

    for (const path of ['/', '/knowledge/laravel/', '/404.html']) {
      const html = await (await request.get(path)).text()
      expect(html, path).toContain('class="sky"')
      expect((html.match(/class="sky-star/g) ?? []).length, path).toBeGreaterThan(150)
    }
  })

  test('the moon and the bright stars touch no words, buttons, header, wizard, perch or logos, 320 to 1920', async ({ browser, baseURL }) => {
    test.setTimeout(120_000)
    const { context, page } = await visit(browser, baseURL, 'dark', { reducedMotion: 'reduce' })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    const widths = [...new Set([320, 390, 768, 1440, 1920, ...Array.from({ length: 101 }, (_, i) => 320 + i * 16), 431, 432, 448, 703, 704, 1023, 1024, 1439])]
    const failures: string[] = []
    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 704 ? 844 : 900 })
      // two frames: the media queries and the clamps have followed the new width
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
      await page.waitForTimeout(50)
      for (const found of await overlaps(page)) failures.push(`${String(width)}: ${found}`)
    }
    expect(failures).toEqual([])
    await context.close()
  })
})
