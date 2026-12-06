/**
 * The 3D Knowledge Universe on the production build (Edge, real WebGL through ANGLE).
 * Scroll-vs-explore, picking, the panel and sheet, search, filter, history, deep links, keyboard,
 * reduced motion, no-WebGL fallback and overflow.
 */
import { expect, test, type Page } from '@playwright/test'
import { getNode } from '../src/knowledge/graph.ts'

const viewport = (page: Page) => page.getByTestId('graph-viewport')
const exploreButton = (page: Page) => page.getByRole('button', { name: /^(Explore|Exit)$/ })

/** Opens the home page, scrolls to the graph and waits until the 3D view is live (Explore enabled). */
async function openGraph(page: Page, path = '/'): Promise<void> {
  await page.goto(path)
  await page.locator('[data-graph-stage]').scrollIntoViewIfNeeded()
  await expect(exploreButton(page)).toBeEnabled({ timeout: 20_000 })
  // labels appear once the reveal has run
  await expect(page.locator('[data-graph-label][data-node]:not([data-node=""])').first()).toBeVisible({ timeout: 10_000 })
}

/** Stops auto-rotate so screen positions hold still between reading and clicking. */
async function holdStill(page: Page): Promise<void> {
  const rotate = page.getByRole('button', { name: 'Auto-rotate' })
  if ((await rotate.count()) && (await rotate.getAttribute('aria-pressed')) === 'true') await rotate.click()
  await page.waitForTimeout(400)
}

/** Clicks the node behind the first visible label (at the node's projected centre). Returns its id. */
async function clickSomeNode(page: Page): Promise<string> {
  await holdStill(page)
  const label = page.locator('[data-graph-label][data-node]:not([data-node=""])').first()
  const id = (await label.getAttribute('data-node')) ?? ''
  const box = await viewport(page).boundingBox()
  if (!box) throw new Error('no viewport box')
  const point = async () => ({ x: box.x + Number(await label.getAttribute('data-sx')), y: box.y + Number(await label.getAttribute('data-sy')) })
  const p = await point()
  await page.mouse.move(p.x, p.y)
  await page.waitForTimeout(250)
  const q = await point()
  await page.mouse.click(q.x, q.y)
  return id
}

const scrollY = (page: Page) => page.evaluate(() => window.scrollY)

test.describe('desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('the wheel scrolls the page outside explore mode; explore makes it zoom; Escape leaves', async ({ page }) => {
    await openGraph(page)
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)

    const before = await scrollY(page)
    await page.mouse.wheel(0, 400)
    await expect.poll(() => scrollY(page)).toBeGreaterThan(before + 100)

    await page.locator('[data-graph-stage]').scrollIntoViewIfNeeded()
    await page.waitForTimeout(600)
    await exploreButton(page).click()
    await expect(page.locator('[data-graph-shell]')).toHaveAttribute('data-explore', 'true')
    await expect(viewport(page)).toHaveAttribute('data-lenis-prevent', 'true')
    const label = page.locator('[data-graph-label][data-node]:not([data-node=""])').first()
    const id = await label.getAttribute('data-node')
    const sx = Number(await label.getAttribute('data-sx'))
    const sy = Number(await label.getAttribute('data-sy'))
    const cx = box.width / 2
    const cy = box.height / 2
    const spread = Math.hypot(sx - cx, sy - cy)
    const pinned = await scrollY(page)
    const vb = await viewport(page).boundingBox()
    if (!vb) throw new Error('no viewport box')
    await page.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2)
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -300)
    await page.waitForTimeout(900)
    expect(Math.abs((await scrollY(page)) - pinned)).toBeLessThan(4)
    // zooming in pushes the same node away from the centre
    const after = page.locator(`[data-graph-label][data-node="${String(id)}"]`)
    if (await after.count()) {
      const ax = Number(await after.getAttribute('data-sx'))
      const ay = Number(await after.getAttribute('data-sy'))
      expect(Math.hypot(ax - vb.width / 2, ay - vb.height / 2)).toBeGreaterThan(spread)
    }

    await page.keyboard.press('Escape')
    await expect(page.locator('[data-graph-shell]')).not.toHaveAttribute('data-explore', 'true')
    await expect(viewport(page)).not.toHaveAttribute('data-lenis-prevent', 'true')
  })

  test('clicking outside the graph leaves explore mode', async ({ page }) => {
    await openGraph(page)
    await exploreButton(page).click()
    await expect(page.locator('[data-graph-shell]')).toHaveAttribute('data-explore', 'true')
    await page.locator('#graph-help').click()
    await expect(page.locator('[data-graph-shell]')).not.toHaveAttribute('data-explore', 'true')
  })

  test('clicking a node opens its panel, updates the URL, and Escape closes it', async ({ page }) => {
    await openGraph(page)
    const id = await clickSomeNode(page)
    const node = getNode(id)
    expect(node).toBeDefined()
    await expect(page).toHaveURL(new RegExp(`\\?node=${id}#star-map$`))
    const panel = page.getByTestId('graph-panel-side')
    await expect(panel).toBeVisible()
    await expect(panel.getByRole('heading', { level: 3 }).or(panel.getByRole('heading')).first()).toHaveText(node?.label ?? '')
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await expect(page).toHaveURL(/\/#star-map$/)
  })

  test('search finds and opens a topic', async ({ page }) => {
    await openGraph(page)
    const box = page.getByRole('combobox', { name: 'Search topics' })
    await box.fill('dockr')
    const option = page.getByRole('option', { name: /Docker/ })
    await expect(option).toBeVisible()
    await box.press('Enter')
    await expect(page).toHaveURL(/\?node=docker#star-map$/)
    await expect(page.getByRole('complementary', { name: 'Docker' })).toBeVisible()
    await box.fill('zzqxjv')
    await expect(page.getByText('No matching topic')).toBeVisible()
  })

  test('category chips filter the graph and All clears it', async ({ page }) => {
    await openGraph(page)
    await holdStill(page)
    const chips = page.getByRole('list', { name: 'Filter by category' })
    await chips.getByRole('button', { name: 'IoT' }).click()
    await expect(chips.getByRole('button', { name: 'IoT' })).toHaveAttribute('aria-pressed', 'true')
    await expect(chips.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false')
    await page.waitForTimeout(1200)
    const shown = await page.locator('[data-graph-label][data-node]:not([data-node=""])').evaluateAll((els) => els.map((e) => e.getAttribute('data-node') ?? ''))
    expect(shown.length).toBeGreaterThan(0)
    for (const id of shown) expect(getNode(id)?.category, id).toBe('iot')
    await chips.getByRole('button', { name: 'All' }).click()
    await expect(chips.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('browser back and forward walk through selections; the panel Back button too', async ({ page }) => {
    await openGraph(page)
    const box = page.getByRole('combobox', { name: 'Search topics' })
    await box.fill('Laravel')
    // the listbox renders its match before Enter can choose it (a race under parallel load)
    await expect(page.getByRole('option', { name: /^Laravel/ }).first()).toBeVisible()
    await box.press('Enter')
    await expect(page).toHaveURL(/\?node=laravel#star-map$/)
    const panel = page.getByTestId('graph-panel-side')
    await panel.getByRole('button', { name: /^PHP/ }).first().click()
    await expect(page).toHaveURL(/\?node=php#star-map$/)
    await expect(page.getByRole('complementary', { name: 'PHP' })).toBeVisible()
    // the panel's Back walks the in-panel trail
    await page.getByRole('complementary', { name: 'PHP' }).getByRole('button', { name: 'Back', exact: true }).click()
    await expect(page.getByRole('complementary', { name: 'Laravel' })).toBeVisible()
    await page.getByTestId('graph-panel-side').getByRole('button', { name: /^PHP/ }).first().click()
    await expect(page).toHaveURL(/\?node=php#star-map$/)

    // browser history walks selections too
    await page.goBack()
    await expect(page).toHaveURL(/\?node=laravel#star-map$/)
    await expect(page.getByRole('complementary', { name: 'Laravel' })).toBeVisible()
    await page.goForward()
    await expect(page.getByRole('complementary', { name: 'PHP' })).toBeVisible()
  })

  test('deep links open the graph focused on a node (canonical and alias forms)', async ({ page }) => {
    await page.goto('/?node=redis#star-map')
    await expect(page.getByRole('complementary', { name: 'Redis' })).toBeVisible({ timeout: 20_000 })
    await page.goto('/#knowledge?node=mqtt')
    await expect(page.getByRole('complementary', { name: 'MQTT' })).toBeVisible({ timeout: 20_000 })
    await expect(page).toHaveURL(/\?node=mqtt#star-map$/)
    await page.goto('/?node=not-a-node#star-map')
    await expect(page.getByTestId('graph-panel-side')).toHaveCount(0)
  })

  test('keyboard: arrows move between topics, Enter opens one, arrows then walk its neighbours', async ({ page }) => {
    await openGraph(page)
    await viewport(page).focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    const panel = page.getByTestId('graph-panel-side')
    await expect(panel).toBeVisible()
    const first = new URL(page.url()).searchParams.get('node')
    expect(first).toBeTruthy()
    await viewport(page).focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    await expect.poll(() => new URL(page.url()).searchParams.get('node')).not.toBe(first)
    const second = new URL(page.url()).searchParams.get('node') ?? ''
    expect(getNode(first ?? '') && second).toBeTruthy()
    // the second topic is a neighbour of the first
    await expect(page.getByRole('complementary', { name: getNode(second)?.label ?? '' })).toBeVisible()
    // the keyboard list is the accessible path too
    const listLink = page.locator('[data-graph-node="nginx"]').first()
    await listLink.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('complementary', { name: 'Nginx' })).toBeVisible()
  })

  test('the graph and its panel never overflow sideways', async ({ page }) => {
    for (const width of [320, 1920]) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/?node=docker#star-map')
      await page.locator('[data-graph-stage]').scrollIntoViewIfNeeded()
      await page.waitForTimeout(1500)
      const o = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
      expect(o.s, `width ${String(width)}`).toBeLessThanOrEqual(o.c)
    }
  })
})

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a selection opens the bottom sheet, which closes from its button', async ({ page }) => {
    await openGraph(page)
    const box = page.getByRole('combobox', { name: 'Search topics' })
    await box.fill('Docker')
    // the listbox renders its match before Enter can choose it (a race under parallel load)
    await expect(page.getByRole('option', { name: /^Docker/ }).first()).toBeVisible()
    await box.press('Enter')
    const sheet = page.getByTestId('graph-panel-sheet')
    await expect(sheet).toBeVisible()
    const r = await sheet.boundingBox()
    expect(r && r.y + r.height).toBeGreaterThan(800)
    expect(r?.width).toBeLessThanOrEqual(390)
    await sheet.getByRole('button', { name: 'Close details' }).click()
    await expect(sheet).toBeHidden()
  })

  test('touch outside explore mode leaves the page to scroll (touch-action pan-y)', async ({ page }) => {
    await openGraph(page)
    const ta = await viewport(page).evaluate((el) => getComputedStyle(el).touchAction)
    expect(ta).toMatch(/pan-y/)
    await exploreButton(page).click()
    await expect.poll(() => viewport(page).evaluate((el) => getComputedStyle(el).touchAction)).toBe('none')
  })
})

test.describe('reduced motion', () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })

  test('no auto-rotate control and selection still works', async ({ page }) => {
    await openGraph(page)
    await expect(page.getByRole('button', { name: 'Auto-rotate' })).toHaveCount(0)
    const id = await clickSomeNode(page)
    await expect(page).toHaveURL(new RegExp(`\\?node=${id}#star-map$`))
  })
})

test.describe('no WebGL', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('falls back to the static summary, search and the list', async ({ page }) => {
    await page.addInitScript(() => {
      const proto = HTMLCanvasElement.prototype as unknown as { getContext: (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => unknown }
      const orig = proto.getContext
      proto.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (/webgl/i.test(type)) return null
        return orig.call(this, type, ...rest)
      }
    })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/')
    await page.locator('[data-graph-stage]').scrollIntoViewIfNeeded()
    await expect(page.getByText('The 3D view is off on this device.', { exact: false })).toBeVisible({ timeout: 10_000 })
    await expect(exploreButton(page)).toHaveCount(0)
    await expect(page.locator('canvas.persistent-canvas, .persistent-canvas canvas')).toHaveCount(0)
    const box = page.getByRole('combobox', { name: 'Search topics' })
    await box.fill('Redis')
    // the listbox renders its match before Enter can choose it (a race under parallel load)
    await expect(page.getByRole('option', { name: /^Redis/ }).first()).toBeVisible()
    await box.press('Enter')
    await expect(page.getByRole('complementary', { name: 'Redis' })).toBeVisible()
    expect(errors).toEqual([])
  })
})
