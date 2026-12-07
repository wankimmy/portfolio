/**
 * Round 6 review shots (owner changes of 2026-12-07): the bigger icy breath at its peak, the bigger hero logos,
 * and the header without a section menu, each at 1440 and 390, in light and in dark. Skipped unless ROUND6=1.
 *
 *   npm run build && ROUND6=1 npx playwright test e2e/round6-shots.spec.ts --workers=1
 *
 * Files: docs/revamp/redesign/stage2a/round6-*.png, owner-<1440|390>-hero-logos[-dark].png and
 * round6-numbers.json (the breath's peak: extra draw calls, particles alive, how long a particle was alive).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { test } from './helpers.ts'

test.skip(!process.env.ROUND6, 'set ROUND6=1 to capture the round 6 shots')
test.describe.configure({ mode: 'serial' })

const OUT = 'docs/revamp/redesign/stage2a'
const SIZES = {
  '1440': { viewport: { width: 1440, height: 900 } },
  '390': { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
} as const
type Size = keyof typeof SIZES
type Theme = 'light' | 'dark'

interface Hook {
  phase: string
  frames: number
  alive: number
  extra: number
  dragon: { x: number; y: number; size: number; visible: boolean; stage: string; target: string; clip: string }
}
interface Peak {
  peakExtra: number
  peakAlive: number
  flameMs: number
}
const numbers: Record<string, Peak> = {}

const hook = (page: Page): Promise<Hook> => page.evaluate(() => (window as unknown as { __magic: Hook }).__magic)

async function open(browser: Browser, baseURL: string | undefined, size: Size, theme: Theme, more: Parameters<Browser['newContext']>[0] = {}): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    ...SIZES[size],
    ...more,
    storageState: { cookies: [], origins: [{ origin: new URL(baseURL ?? '').origin, localStorage: theme === 'dark' ? [{ name: 'theme', value: 'dark' }] : [] }] },
  })
  const page = await context.newPage()
  await page.goto('/?debug=magic')
  await page.evaluate(() => document.fonts.ready)
  return { context, page }
}

/** The 3D layer is up and Frosty sits in the hero, drawn, with the canvas calm. */
async function atRest(page: Page, phone: boolean): Promise<void> {
  if (phone) {
    // nothing 3D loads on a phone before the first touch; then his stage box is brought onto the screen
    await page.touchscreen.tap(195, 300)
  }
  await expect.poll(async () => (await hook(page)).phase, { timeout: 30_000 }).toBe('live')
  if (phone) {
    await page.evaluate(() => {
      const box = document.querySelector('[data-stage="home"]')?.getBoundingClientRect()
      if (box) window.scrollBy(0, box.bottom - window.innerHeight + 24)
    })
  }
  await expect
    .poll(async () => {
      const d = (await hook(page)).dragon
      return d.visible && d.stage === 'home' && d.target === ''
    }, { timeout: 30_000 })
    .toBe(true)
  await expect
    .poll(() => page.evaluate(() => new Promise<number>((done) => {
      const w = window as unknown as { __magic: Hook }
      const from = w.__magic.frames
      setTimeout(() => {
        done(w.__magic.frames - from)
      }, 400)
    })), { timeout: 15_000 })
    .toBe(0)
}

for (const size of ['1440', '390'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`the icy breath at its peak, ${size}, ${theme}`, async ({ browser, baseURL }) => {
      test.setTimeout(120_000)
      mkdirSync(OUT, { recursive: true })
      const phone = size === '390'
      const { context, page } = await open(browser, baseURL, size, theme)
      await atRest(page, phone)
      const d = (await hook(page)).dragon
      // from now: the most extra draw calls and particles of any frame, and for how long a particle was alive
      await page.evaluate(() => {
        const w = window as unknown as { __magic: Hook; __peak: Peak }
        const out: Peak = { peakExtra: 0, peakAlive: 0, flameMs: 0 }
        w.__peak = out
        let from = -1
        const t0 = performance.now()
        const tick = (): void => {
          const m = w.__magic
          const t = performance.now() - t0
          out.peakExtra = Math.max(out.peakExtra, m.extra)
          out.peakAlive = Math.max(out.peakAlive, m.alive)
          if (m.alive > 0) {
            if (from < 0) from = t
            out.flameMs = Math.round(t - from)
          }
          if (t < 8000) requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
      if (phone) await page.touchscreen.tap(d.x, d.y - d.size * 0.35)
      else await page.mouse.click(d.x, d.y - d.size * 0.35)
      // the flame has begun; 0.4 s on it is at its longest and still fed
      await page.waitForFunction(() => (window as unknown as { __magic: Hook }).__magic.alive >= 6, undefined, { timeout: 6000, polling: 'raf' })
      await page.waitForTimeout(400)
      await page.screenshot({ path: `${OUT}/round6-breath-${size}${theme === 'dark' ? '-dark' : ''}.png` })
      await page.waitForTimeout(5000)
      const peak = await page.evaluate(() => (window as unknown as { __peak: Peak }).__peak)
      numbers[`breath-${size}-${theme}`] = peak
      expect(peak.peakAlive).toBeLessThanOrEqual(phone ? 120 : 700)
      expect(peak.peakExtra).toBeLessThanOrEqual(phone ? 3 : 8)
      expect(peak.flameMs).toBeLessThanOrEqual(1250)
      await context.close()
    })

    test(`the hero logos, ${size}, ${theme}`, async ({ browser, baseURL }) => {
      mkdirSync(OUT, { recursive: true })
      // reduced motion, as the owner round's shot of the same name: the hero in its end state, the stills in place
      const { context, page } = await open(browser, baseURL, size, theme, { reducedMotion: 'reduce' })
      await page.waitForTimeout(2400)
      await page.screenshot({ path: `${OUT}/owner-${size}-hero-logos${theme === 'dark' ? '-dark' : ''}.png` })
      await context.close()
    })

    test(`the header without a section menu, ${size}, ${theme}`, async ({ browser, baseURL }) => {
      mkdirSync(OUT, { recursive: true })
      const { context, page } = await open(browser, baseURL, size, theme, { reducedMotion: 'reduce' })
      const width = SIZES[size].viewport.width
      await page.waitForTimeout(600)
      await page.screenshot({ path: `${OUT}/round6-header-${size}-${theme}-top.png`, clip: { x: 0, y: 0, width, height: 120 } })
      // down the page: the bar is solid, with its hairline
      await page.locator('#about').evaluate((el) => {
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 330, behavior: 'instant' })
      })
      await page.waitForTimeout(600)
      await page.screenshot({ path: `${OUT}/round6-header-${size}-${theme}.png`, clip: { x: 0, y: 0, width, height: 120 } })
      await context.close()
    })
  }
}

test('the numbers', () => {
  writeFileSync(`${OUT}/round6-numbers.json`, `${JSON.stringify(numbers, null, 2)}\n`)
  expect(Object.keys(numbers)).toHaveLength(4)
})
