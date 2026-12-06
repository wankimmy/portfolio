/**
 * Knowledge Universe screenshots for review: docs/revamp/reports/graph-shots/<viewport>-<nn>-<state>.png
 * Skipped unless SHOTS=1. Auto-rotate is turned off first so the frames are repeatable.
 */
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

test.skip(!process.env.SHOTS, 'set SHOTS=1 to capture screenshots')

const OUT = 'docs/revamp/reports/graph-shots'
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true },
]

const label = (page: Page) => page.locator('[data-graph-label][data-node]:not([data-node=""])')

async function ready(page: Page): Promise<void> {
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  await page.locator('[data-graph-stage]').scrollIntoViewIfNeeded()
  await expect(page.getByRole('button', { name: /^(Explore|Exit)$/ })).toBeEnabled({ timeout: 20_000 })
  await expect(label(page).first()).toBeVisible({ timeout: 10_000 })
  const rotate = page.getByRole('button', { name: 'Auto-rotate' })
  if ((await rotate.getAttribute('aria-pressed')) === 'true') await rotate.click()
  await page.waitForTimeout(1600)
}

for (const vp of VIEWPORTS) {
  test(`graph states at ${vp.name}`, async ({ browser }) => {
    test.setTimeout(90_000)
    mkdirSync(OUT, { recursive: true })
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.mobile, isMobile: vp.mobile })
    const page = await context.newPage()
    const shot = async (n: string, name: string): Promise<void> => {
      await page.screenshot({ path: `${OUT}/${vp.name}-${n}-${name}.png` })
    }
    await ready(page)
    await shot('01', 'overview')

    // hover (desktop pointer only; touch has no hover)
    const box = await page.getByTestId('graph-viewport').boundingBox()
    if (!box) throw new Error('no viewport')
    const first = label(page).first()
    const at = async () => ({ x: box.x + Number(await first.getAttribute('data-sx')), y: box.y + Number(await first.getAttribute('data-sy')) })
    if (!vp.mobile) {
      const p = await at()
      await page.mouse.move(p.x, p.y)
      await page.waitForTimeout(500)
      await shot('02', 'hover')
    }

    // selected, with the panel (side panel on desktop, bottom sheet on mobile)
    const p = await at()
    if (vp.mobile) await page.touchscreen.tap(p.x, p.y)
    else await page.mouse.click(p.x, p.y)
    await expect(page).toHaveURL(/\?node=/)
    await page.waitForTimeout(1400)
    await shot('03', vp.mobile ? 'selected-sheet' : 'selected-panel')
    await page.getByRole('button', { name: 'Close details' }).click()
    await page.waitForTimeout(1200)

    // search
    const search = page.getByRole('combobox', { name: 'Search topics' })
    await search.fill('ai')
    await expect(page.getByRole('option').first()).toBeVisible()
    await page.waitForTimeout(300)
    await shot('04', 'search')
    await search.fill('')
    await search.blur()

    // filter
    await page.getByRole('list', { name: 'Filter by category' }).getByRole('button', { name: 'AI & Agents' }).click()
    await page.waitForTimeout(1500)
    await shot('05', 'filter')
    await page.getByRole('list', { name: 'Filter by category' }).getByRole('button', { name: 'All' }).click()
    await page.waitForTimeout(1200)

    // explore mode, zoomed in a little
    await page.getByRole('button', { name: 'Explore', exact: true }).click()
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await page.waitForTimeout(1300)
    await shot('06', 'explore')
    await page.keyboard.press('Escape')

    if (vp.mobile) {
      // the sheet over the page, opened from search
      await search.fill('Docker')
      // the listbox renders its match before Enter can choose it (a race under parallel load)
      await expect(page.getByRole('option', { name: /^Docker/ }).first()).toBeVisible()
      await search.press('Enter')
      await expect(page.getByTestId('graph-panel-sheet')).toBeVisible()
      await page.waitForTimeout(1400)
      await shot('07', 'sheet-docker')
    }
    await context.close()
  })
}
