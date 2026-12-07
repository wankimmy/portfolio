/**
 * The site's Content-Security-Policy, applied to the preview build. The header nginx sends (read from nginx.conf)
 * is added to every page response here, so the default suite catches a blocked style or script before the Docker
 * image does. e2e/nginx.spec.ts checks the real server.
 *
 * Why it exists: style-src is 'self' only, so a style attribute in the server HTML is ignored by the browser (and
 * React does not set it again on hydration). The hero's floating words were positioned that way once (redesign
 * stage 2a) and looked right on the preview server, which sends no CSP.
 */
import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { test, WITH_INTRO } from './helpers.ts'

const CSP = /add_header Content-Security-Policy "([^"]+)"/.exec(readFileSync('nginx.conf', 'utf8'))?.[1] ?? ''

/** Serves every page with the site's CSP header and collects what the browser refuses. */
async function underCsp(page: Page): Promise<string[]> {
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
  return refused
}

test.use({ viewport: { width: 1440, height: 900 } })

test('nginx.conf has a CSP with no inline styles or scripts', () => {
  expect(CSP).toContain("style-src 'self'")
  expect(CSP).toContain("script-src 'self'")
  expect(CSP).not.toContain('unsafe-inline')
})

test('the page renders under the CSP: the hero is laid out, the scroll layer runs, nothing is refused', async ({ page }) => {
  const refused = await underCsp(page)
  const response = await page.goto('/')
  expect(response?.headers()['content-security-policy']).toBe(CSP)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Safwan Hakim')
  // the floating words stand in their places (from the stylesheet), not piled in the corner of the stage
  const words = await page.locator('#home [data-hero-word]').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      const stage = el.parentElement?.getBoundingClientRect()
      return { x: Math.round(r.left - (stage?.left ?? 0)), y: Math.round(r.top - (stage?.top ?? 0)) }
    }),
  )
  expect(words.length).toBe(15)
  expect(new Set(words.map((w) => `${String(w.x)},${String(w.y)}`)).size, 'every word in its own place').toBe(15)
  expect(Math.max(...words.map((w) => w.x))).toBeGreaterThan(900)
  // the motion layer (Lenis, GSAP) writes styles at run time: scroll under the CSP
  await page.waitForFunction(() => document.documentElement.classList.contains('lenis'), undefined, { timeout: 10_000 })
  await page.mouse.move(600, 400)
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 400)
  await page.waitForTimeout(1200)
  expect(await page.locator('#about [data-letter]').getAttribute('style'), 'GSAP wrote the letter its styles').toBeTruthy()
  expect(refused).toEqual([])
})

test('the intro plays under the CSP: it stands on the hero, the summoning runs, nothing is refused', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: WITH_INTRO })
  const page = await context.newPage()
  const refused = await underCsp(page)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?debug=magic')
  await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 20_000 })
  // the layer's own boxes are placed by script (allowed): the intro's cast stands exactly on the hero's
  const boxes = await page.evaluate(() => {
    const left = (selector: string): number => Math.round(document.querySelector(selector)?.getBoundingClientRect().left ?? -1)
    return { intro: left('.magic-cast'), hero: left('[data-hero-cast]'), stage: left('.magic-stage-copy'), heroStage: left('[data-hero-stage]') }
  })
  expect(boxes.intro).toBeGreaterThan(0)
  expect(boxes.intro).toBe(boxes.hero)
  expect(boxes.stage).toBe(boxes.heroStage)
  await page.locator('[data-magic-wizard]').click()
  const phase = (): Promise<string> => page.evaluate(() => (window as unknown as { __magic: { phase: string } }).__magic.phase)
  await expect.poll(phase, { timeout: 20_000 }).toBe('live')
  expect(refused).toEqual([])
  expect(errors).toEqual([])
  await context.close()
})
