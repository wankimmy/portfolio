/**
 * Dark mode review shots: docs/revamp/redesign/dark/*.png. Skipped unless DARK=1.
 *
 *   npm run build && DARK=1 npx playwright test e2e/dark-shots.spec.ts --workers=1
 */
import { mkdirSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { test } from './helpers.ts'

test.skip(!process.env.DARK, 'set DARK=1 to capture the dark mode shots')
test.describe.configure({ mode: 'serial' })

const OUT = 'docs/revamp/redesign/dark'
const SIZES = [
  { name: '1440', viewport: { width: 1440, height: 900 } },
  { name: '390', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
] as const

interface Hook {
  phase: string
  dragon: { state: string; stage: string; target: string }
}
const hook = (page: Page): Promise<Hook> => page.evaluate(() => (window as unknown as { __magic: Hook }).__magic)

/** Puts `selector`'s top `offset` px under the top of the window, at once, and gives the page time to settle. */
async function show(page: Page, selector: string, offset: number): Promise<void> {
  await page.locator(selector).first().evaluate((el, off) => {
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - off, behavior: 'instant' })
  }, offset)
  await page.waitForTimeout(2600)
}

for (const size of SIZES) {
  test(`dark mode at ${size.name}`, async ({ browser, baseURL }) => {
    test.setTimeout(180_000)
    mkdirSync(OUT, { recursive: true })
    const { name, ...options } = size
    const context = await browser.newContext({
      ...options,
      storageState: { cookies: [], origins: [{ origin: new URL(baseURL ?? '').origin, localStorage: [{ name: 'theme', value: 'dark' }] }] },
    })
    const page = await context.newPage()
    await page.goto('/?debug=magic')
    await page.evaluate(() => document.fonts.ready)
    const shot = (file: string): Promise<Buffer> => page.screenshot({ path: `${OUT}/dark-${name}-${file}.png` })
    const top = name === '1440' ? 110 : 80

    if (name === '1440') {
      await expect.poll(async () => (await hook(page)).phase, { timeout: 30_000 }).toBe('live')
      await expect.poll(async () => { const d = (await hook(page)).dragon; return `${d.stage}|${d.target}` }, { timeout: 25_000 }).toBe('home|')
      await page.waitForTimeout(2500)
    } else await page.waitForTimeout(800)
    await shot('01-hero')

    await show(page, '#about', top)
    await shot('02-about')
    await show(page, '#languages', top)
    await shot('03-languages')
    await show(page, '#experience', top)
    await shot('04-experience')
    await show(page, '[data-graph-stage]', top + 40)
    await page.waitForTimeout(3500)
    await shot('05-graph')
    await show(page, '#skills', top)
    await page.waitForTimeout(2500)
    await shot('06-topic-tiles')
    await show(page, '#projects', top)
    await shot('07-projects')
    await show(page, '#pricing', top)
    await shot('08-pricing')
    await show(page, '#contact', top)
    await shot('09-contact')
    await page.evaluate(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
    })
    await page.waitForTimeout(2600)
    await shot('10-footer')

    // the header alone, on the solid bar (there is no section menu and no phone menu since 2026-12-07)
    await show(page, '#about', 330)
    await page.screenshot({ path: `${OUT}/dark-${name}-11-header.png`, clip: { x: 0, y: 0, width: options.viewport.width, height: 120 } })

    // a topic page and the 404, top of each
    await page.goto('/knowledge/laravel/')
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(800)
    await shot('12-topic-page')
    await page.goto('/404.html')
    await page.waitForTimeout(800)
    await shot('13-404')
    await context.close()
  })
}

for (const width of [390, 1024, 1440]) test(`the header at ${String(width)}, light and dark`, async ({ browser, baseURL }) => {
  mkdirSync(OUT, { recursive: true })
  for (const theme of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      ...(width === 390 ? { deviceScaleFactor: 2, hasTouch: true, isMobile: true } : {}),
      storageState: { cookies: [], origins: [{ origin: new URL(baseURL ?? '').origin, localStorage: [{ name: 'theme', value: theme }] }] },
    })
    const page = await context.newPage()
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(600)
    await page.screenshot({ path: `${OUT}/${theme}-${String(width)}-header.png`, clip: { x: 0, y: 0, width, height: 120 } })
    await context.close()
  }
})
