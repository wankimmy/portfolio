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

/** Projected node centres (px from the viewport's top-left) of every visible node label, by node id. */
async function labelPoints(page: Page): Promise<Map<string, { x: number; y: number }>> {
  const rows = await page
    .locator('[data-graph-label][data-node]:not([data-node=""])')
    .evaluateAll((els) =>
      els
        .filter((e) => (e as HTMLElement).style.visibility !== 'hidden' && !(e.getAttribute('data-node') ?? '').startsWith('cluster:'))
        .map((e) => [e.getAttribute('data-node') ?? '', Number(e.getAttribute('data-sx')), Number(e.getAttribute('data-sy'))] as const),
    )
  return new Map(rows.map(([id, x, y]) => [id, { x, y }]))
}

/** The viewport edge point farthest from every labelled node, with the drag direction that stays inside. */
function emptyPoint(box: { x: number; y: number; width: number; height: number }, nodes: Map<string, { x: number; y: number }>) {
  const candidates = [
    { x: 12, y: box.height / 2, dx: 1 },
    { x: 12, y: 24, dx: 1 },
    { x: 12, y: box.height - 24, dx: 1 },
    { x: box.width - 12, y: box.height / 2, dx: -1 },
    { x: box.width - 12, y: 24, dx: -1 },
    { x: box.width - 12, y: box.height - 24, dx: -1 },
  ]
  const clearance = (c: { x: number; y: number }) => Math.min(...[...nodes.values()].map((p) => Math.hypot(p.x - c.x, p.y - c.y)))
  const best = candidates.reduce((a, b) => (clearance(b) > clearance(a) ? b : a))
  return { x: box.x + best.x, y: box.y + best.y, dx: best.dx }
}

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
    // zooming in pushes the same node away from the centre. The label can be dropped while the camera moves,
    // so wait for it and assert it is there: a silently skipped assertion here proved nothing.
    const after = page.locator(`[data-graph-label][data-node="${String(id)}"]`)
    await expect(after).toHaveCount(1, { timeout: 10_000 })
    const ax = Number(await after.getAttribute('data-sx'))
    const ay = Number(await after.getAttribute('data-sy'))
    expect(Math.hypot(ax - vb.width / 2, ay - vb.height / 2)).toBeGreaterThan(spread)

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

  test('deep links open the graph focused on a node, with the panel in the viewport (canonical and alias forms)', async ({ page }) => {
    // toBeVisible only proves a non-zero box: the panel used to be open 5100 px below the fold, invisible to
    // whoever opened the shared link. toBeInViewport is the claim the link makes.
    await page.goto('/?node=redis#star-map')
    const canonical = page.getByRole('complementary', { name: 'Redis' })
    await expect(canonical).toBeVisible({ timeout: 20_000 })
    await expect(canonical).toBeInViewport({ timeout: 20_000 })
    await expect(page.locator('[data-testid="graph-viewport"]')).toBeInViewport()

    await page.goto('/#knowledge?node=mqtt')
    const alias = page.getByRole('complementary', { name: 'MQTT' })
    await expect(alias).toBeVisible({ timeout: 20_000 })
    await expect(alias).toBeInViewport({ timeout: 20_000 })
    await expect(page).toHaveURL(/\?node=mqtt#star-map$/)

    // the deselect form is a share link too: nodeUrl(null) writes it, so it must land on the graph
    await page.goto('/#star-map')
    await expect(page.locator('[data-testid="graph-viewport"]')).toBeInViewport({ timeout: 20_000 })

    await page.goto('/?node=not-a-node#star-map')
    await expect(page.getByTestId('graph-panel-side')).toHaveCount(0)
  })

  test('the deferred deep-link scroll never pulls the page back after the user scrolled away', async ({ page }) => {
    // hold the hero image: the window `load` event waits for it, and the deep link re-measures on load
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/images/fallback/dragon-hero.webp', async (route) => {
      await held
      await route.continue()
    })
    try {
      await page.goto('/?node=redis#star-map', { waitUntil: 'domcontentloaded' })
      await expect(page.getByRole('complementary', { name: 'Redis' })).toBeVisible({ timeout: 20_000 })
      await expect.poll(() => scrollY(page), { timeout: 10_000 }).toBeGreaterThan(1000)
      expect(await page.evaluate(() => document.readyState), 'load is still pending').not.toBe('complete')
      // the visitor wheels back to the top while the page is still loading
      await page.mouse.move(720, 200)
      for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -1500)
      await expect.poll(() => scrollY(page), { timeout: 15_000 }).toBeLessThan(5)
    } finally {
      release()
    }
    await page.waitForFunction(() => document.readyState === 'complete', undefined, { timeout: 20_000 })
    await page.waitForTimeout(800)
    expect(await scrollY(page), 'the load listener jumped back to the graph').toBeLessThan(50)
  })

  test('a malformed node id in the URL never blanks the page', async ({ page }) => {
    // decodeURIComponent throws a URIError on these; it runs in the first effect, where an uncaught throw
    // unmounts the prerendered tree and leaves a white page. A mangled shared link must render the home page.
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    for (const path of ['/?node=%#star-map', '/?node=%25#star-map', '/?node=a%2#star-map', '/?node=%E0%A4%A#star-map', '/#knowledge?node=%']) {
      await page.goto(path)
      await expect(page.locator('#root')).not.toBeEmpty()
      await expect(page.getByRole('heading', { level: 2, name: /Explore My Knowledge Universe/ })).toBeVisible({ timeout: 20_000 })
      await expect(page.getByTestId('graph-panel-side')).toHaveCount(0)
    }
    expect(errors).toEqual([])
  })

  test('fullscreen toggles 5 times without remounting the graph or leaking listeners', async ({ page }) => {
    // Test-only mount counter, injected here and never shipped: GraphScene builds one OrbitControls per mount,
    // and OrbitControls.connect() is the only code that adds a `contextmenu` listener to the graph viewport.
    // A remount (new scene, new controls) adds a second one, whatever happens to the DOM nodes.
    await page.addInitScript(() => {
      const w = window as unknown as { __orbitMounts: number }
      w.__orbitMounts = 0
      const add = Reflect.get(EventTarget.prototype, 'addEventListener') as (this: EventTarget, type: string, ...rest: unknown[]) => void
      EventTarget.prototype.addEventListener = function (this: EventTarget, type: string, ...rest: unknown[]) {
        if (type === 'contextmenu' && this instanceof HTMLElement && this.dataset.testid === 'graph-viewport') w.__orbitMounts++
        add.call(this, type, ...rest)
      }
    })
    await openGraph(page)
    const mounts = () => page.evaluate(() => (window as unknown as { __orbitMounts: number }).__orbitMounts)
    expect(await mounts(), 'the counter sees the one OrbitControls of the live graph').toBe(1)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    await cdp.send('HeapProfiler.enable')
    const listeners = async (): Promise<number> => {
      await cdp.send('HeapProfiler.collectGarbage')
      const { metrics } = await cdp.send('Performance.getMetrics')
      const metric = metrics.find((m) => m.name === 'JSEventListeners')
      // a missing metric used to read as 0 on both sides, so the leak bound passed without measuring anything
      if (!metric) throw new Error(`CDP Performance.getMetrics has no JSEventListeners (got: ${metrics.map((m) => m.name).join(', ')})`)
      return metric.value
    }
    // the shell, the viewport and the label pool are the graph subtree: a remount replaces all of them
    await page.evaluate(() => {
      const marks = { '__mark-shell': '[data-graph-shell]', '__mark-viewport': '[data-testid="graph-viewport"]', '__mark-label': '[data-graph-label]' }
      for (const [mark, sel] of Object.entries(marks)) {
        const el = document.querySelector(sel)
        if (el) el.setAttribute(mark, '1')
      }
    })
    const before = await listeners()
    const fs = page.getByRole('button', { name: /^(Fullscreen|Leave fullscreen)$/ })
    const size = page.viewportSize()
    for (let i = 0; i < 5; i++) {
      await fs.click()
      await expect(page.locator('[data-graph-shell]')).toHaveClass(/fixed/)
      // the shell is still inside the stage: fixed positioning has to cover the whole viewport anyway
      const box = await page.locator('[data-graph-shell]').boundingBox()
      if (!box || !size) throw new Error('no shell box')
      expect(box.x).toBeLessThanOrEqual(1)
      expect(box.y).toBeLessThanOrEqual(1)
      expect(box.width).toBeGreaterThanOrEqual(size.width - 1)
      expect(box.height).toBeGreaterThanOrEqual(size.height - 1)
      // the page under it is locked (body scroll off) and the canvas is lifted above the page content
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden')
      await page.waitForTimeout(250)
      await fs.click()
      await expect(page.locator('[data-graph-shell]')).not.toHaveClass(/fixed/)
      await page.waitForTimeout(250)
    }
    const same = await page.evaluate(() => ({
      shell: document.querySelector('[data-graph-shell][__mark-shell]') !== null,
      viewport: document.querySelector('[data-testid="graph-viewport"][__mark-viewport]') !== null,
      label: document.querySelector('[data-graph-label][__mark-label]') !== null,
    }))
    // the same DOM nodes, so the same scene, engine and OrbitControls: no remount, nothing to leak
    expect(same).toEqual({ shell: true, viewport: true, label: true })
    expect(await mounts(), 'OrbitControls (and so GraphScene) mounted again during the toggles').toBe(1)
    const after = await listeners()
    expect(before).toBeGreaterThan(0)
    expect(after - before, `JSEventListeners ${String(before)} -> ${String(after)}`).toBeLessThanOrEqual(3)
    // fullscreen is a class and a scroll lock, not a second document
    await expect(page.locator('html')).not.toHaveClass(/graph-fullscreen/)
  })

  test('a stray 10 px drag does not enter explore mode, so the wheel still scrolls the page', async ({ page }) => {
    await openGraph(page)
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    // empty space at the top-left corner of the viewport: a press there is the rotate gesture, but 10 px of
    // travel is a resting hand, not a drag
    const x = box.x + 12
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    for (let i = 1; i <= 10; i++) await page.mouse.move(x + i, y)
    await page.mouse.up()
    await expect(page.locator('[data-graph-shell]')).not.toHaveAttribute('data-explore', 'true')

    const before = await scrollY(page)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, 400)
    await expect.poll(() => scrollY(page)).toBeGreaterThan(before + 100)
  })

  test('a 45 px drag that starts on empty space enters explore mode and rotates the camera', async ({ page }) => {
    // Test-only camera probe, injected here and never shipped: OrbitControls binds its handlers to itself
    // (`onContextMenu.bind(this)`) and connect() adds that one to the graph viewport. Remembering bind's
    // `this` for that listener hands the test the live controls, whose public getAzimuthalAngle() and
    // getPolarAngle() say where the camera looks from. A pan moves the camera without turning it.
    await page.addInitScript(() => {
      const w = window as unknown as { __orbit?: unknown }
      const owners = new WeakMap<object, unknown>()
      const bind = Reflect.get(Function.prototype, 'bind') as (this: unknown, thisArg: unknown, ...args: unknown[]) => object
      Function.prototype.bind = function (this: unknown, thisArg: unknown, ...args: unknown[]) {
        const bound = bind.call(this, thisArg, ...args)
        if (thisArg !== null && typeof thisArg === 'object') owners.set(bound, thisArg)
        return bound
      } as typeof Function.prototype.bind
      const add = Reflect.get(EventTarget.prototype, 'addEventListener') as (this: EventTarget, type: string, listener: unknown, ...rest: unknown[]) => void
      EventTarget.prototype.addEventListener = function (this: EventTarget, type: string, listener: unknown, ...rest: unknown[]) {
        if (type === 'contextmenu' && this instanceof HTMLElement && this.dataset.testid === 'graph-viewport' && typeof listener === 'function') {
          w.__orbit = owners.get(listener)
        }
        add.call(this, type, listener, ...rest)
      }
    })
    const angles = () =>
      page.evaluate(() => {
        const c = (window as unknown as { __orbit?: { getAzimuthalAngle?: () => number; getPolarAngle?: () => number } }).__orbit
        if (typeof c?.getAzimuthalAngle !== 'function' || typeof c.getPolarAngle !== 'function') return null
        return { az: c.getAzimuthalAngle(), polar: c.getPolarAngle() }
      })
    await openGraph(page)
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    const pose0 = await angles()
    expect(pose0, 'the probe found the live OrbitControls').not.toBeNull()
    const before = await labelPoints(page)
    expect(before.size).toBeGreaterThan(3)
    const start = emptyPoint(box, before)
    // the press lands on the canvas, not on a label
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-graph-label]') == null, [start.x, start.y] as const)).toBe(true)
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    for (let i = 1; i <= 45; i++) await page.mouse.move(start.x + start.dx * i, start.y)
    await page.mouse.up()
    await expect(page.locator('[data-graph-shell]')).toHaveAttribute('data-explore', 'true')
    // damping settles, then every labelled node has moved on screen: the camera turned, nothing was dragged
    await page.waitForTimeout(900)
    const after = await labelPoints(page)
    const shifts = [...before].flatMap(([id, p]) => {
      const q = after.get(id)
      return q ? [Math.hypot(q.x - p.x, q.y - p.y)] : []
    })
    expect(shifts.length).toBeGreaterThan(3)
    shifts.sort((a, b) => a - b)
    expect(shifts[Math.floor(shifts.length / 2)], 'median on-screen shift of the labelled nodes').toBeGreaterThan(15)
    // on-screen movement alone is what a pan does too: the camera's orientation must have turned
    const pose1 = await angles()
    if (!pose0 || !pose1) throw new Error('camera probe lost')
    const turn = Math.max(Math.abs(Math.atan2(Math.sin(pose1.az - pose0.az), Math.cos(pose1.az - pose0.az))), Math.abs(pose1.polar - pose0.polar))
    const pose = `az ${pose0.az.toFixed(3)} -> ${pose1.az.toFixed(3)}, polar ${pose0.polar.toFixed(3)} -> ${pose1.polar.toFixed(3)}`
    expect(turn, `camera turn in radians (${pose})`).toBeGreaterThan(0.05)
  })

  test('a drag that starts on a node moves the node and does not enter explore mode', async ({ page }) => {
    await openGraph(page)
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    const points = await labelPoints(page)
    // a node whose centre is not under a label (a label press is a label press, not a node drag) and that has
    // room to move 45 px to the right inside the viewport
    let id = ''
    for (const [nid, p] of points) {
      if (p.x < 40 || p.x > box.width - 80 || p.y < 40 || p.y > box.height - 40) continue
      const x = box.x + p.x
      const y = box.y + p.y
      const free = await page.evaluate(([px, py]) => {
        const el = document.elementFromPoint(px, py)
        return !!el?.closest('[data-testid="graph-viewport"]') && !el.closest('[data-graph-label]')
      }, [x, y] as const)
      if (free) {
        id = nid
        break
      }
    }
    expect(id, 'a node with a free centre').not.toBe('')
    // the label pool re-places labels every frame, so a label can drop out for a frame: wait for it
    const at = async () => {
      let p: { x: number; y: number } | undefined
      await expect.poll(async () => (p = (await labelPoints(page)).get(id)) !== undefined, { timeout: 3000, message: `label for ${id}` }).toBe(true)
      if (!p) throw new Error(`label for ${id} gone`)
      return p
    }
    const p0 = await at()
    await page.mouse.move(box.x + p0.x, box.y + p0.y)
    await page.waitForTimeout(250)
    const p1 = await at()
    await page.mouse.down()
    for (let i = 1; i <= 45; i++) await page.mouse.move(box.x + p1.x + i, box.y + p1.y)
    await page.waitForTimeout(300)
    // 45 px is past the drag threshold, yet a press on a node is a node drag, never the explore gesture
    expect(await page.locator('[data-graph-shell]').getAttribute('data-explore'), 'a node drag entered explore mode').toBeNull()
    // while held, the node follows the pointer
    const held = await at()
    await page.mouse.up()
    expect(held.x - p1.x, `node ${id} x ${String(p1.x)} -> ${String(held.x)}`).toBeGreaterThan(30)
    expect(Math.abs(held.y - p1.y)).toBeLessThan(15)
    await expect(page.locator('[data-graph-shell]')).not.toHaveAttribute('data-explore', 'true')
    // and no panel opened: a drag is not a click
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
    // Fuse loads in its own chunk and the listbox renders its match late under parallel load:
    // Enter before the result list exists picks nothing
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

  test('a canonical deep link opens the bottom sheet over the graph (portrait and short landscape)', async ({ page }) => {
    // 844x390 is a phone on its side: a 56svh sheet there left 83 px of graph under the header
    for (const size of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ]) {
      const at = `${String(size.width)}x${String(size.height)}`
      await page.setViewportSize(size)
      // a fresh load each time: going to the URL the page already shows is only a jump to its hash
      await page.goto('about:blank')
      // before the fix the sheet only mounted once an IntersectionObserver saw the stage: a phone that landed
      // on ?node=redis saw the hero and a scroll position of zero, and nothing happened
      await page.goto('/?node=redis#star-map')
      const sheet = page.getByTestId('graph-panel-sheet')
      await expect(sheet, at).toBeVisible({ timeout: 20_000 })
      await expect(sheet, at).toBeInViewport()
      await expect(page.locator('[data-graph-stage]'), at).toBeInViewport()
      // In viewport is not enough: the sheet covers the lower part of the screen, and the link used to land on
      // the section heading with the whole 3D viewport under the sheet. Measure the graph that is actually
      // visible: between the header (html scroll-padding-top) and the sheet's top edge.
      await page.waitForLoadState('load')
      await expect
        .poll(
          async () =>
            page.evaluate(() => {
              const v = document.querySelector('[data-testid="graph-viewport"]')?.getBoundingClientRect()
              const s = document.querySelector('[data-testid="graph-panel-sheet"]')?.getBoundingClientRect()
              if (!v || !s) return -1
              const header = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
              return Math.round(Math.min(v.bottom, s.top) - Math.max(v.top, header))
            }),
          { timeout: 10_000, message: `${at}: px of graph visible between the header and the sheet` },
        )
        .toBeGreaterThanOrEqual(120)
      // a shorter sheet is still a usable one: its controls are on screen and its body scrolls inside
      await expect(sheet.getByRole('button', { name: 'Close details' }), at).toBeInViewport({ ratio: 1 })
      const scrolled = await sheet.locator('[data-lenis-prevent]').evaluate((el) => {
        const before = el.scrollTop
        el.scrollTop = before + 60
        return { overflow: el.scrollHeight > el.clientHeight, moved: el.scrollTop > before, h: el.clientHeight }
      })
      expect(scrolled.overflow && scrolled.moved, `${at}: the sheet body scrolls inside (${JSON.stringify(scrolled)})`).toBe(true)
      expect(scrolled.h, `${at}: room for content in the sheet`).toBeGreaterThanOrEqual(80)
    }
  })

  test('closing the sheet never focuses something under the sticky header', async ({ page }) => {
    await openGraph(page)
    const box = page.getByRole('combobox', { name: 'Search topics' })
    await box.fill('Docker')
    await expect(page.getByRole('option', { name: /Docker/ })).toBeVisible()
    // the search box is the focus-return target
    await box.press('Enter')
    const sheet = page.getByTestId('graph-panel-sheet')
    await expect(sheet).toBeVisible()
    // the selection eases the stage under the header: let it finish, then park the search box under the
    // sticky header. It is on screen by its box, but the header covers it.
    let last = -1
    const settle = () =>
      expect
        .poll(
          async () => {
            const now = await scrollY(page)
            const still = now === last
            last = now
            return still
          },
          { timeout: 15_000, intervals: [300] },
        )
        .toBe(true)
    await settle()
    await page.evaluate(() => {
      const input = document.querySelector('[role="combobox"][aria-label="Search topics"]') ?? document.querySelector('input[role="combobox"]')
      if (input) window.scrollTo({ top: window.scrollY + input.getBoundingClientRect().top - 15, behavior: 'instant' })
    })
    await settle()
    const parked = await box.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), header: Math.round(header), covered: !!hit && !el.contains(hit) }
    })
    expect(parked.top > 0 && parked.top < parked.header && parked.covered, `search box parked under the header: ${JSON.stringify(parked)}`).toBe(true)
    await sheet.getByRole('button', { name: 'Close details' }).click()
    await expect(sheet).toBeHidden()
    await page.waitForTimeout(400)
    const focus = await page.evaluate(() => {
      const el = document.activeElement
      if (!el || el === document.body) return null
      const r = el.getBoundingClientRect()
      // the middle of the part of the element that is inside the window
      const x = (Math.max(r.left, 0) + Math.min(r.right, window.innerWidth)) / 2
      const y = (Math.max(r.top, 0) + Math.min(r.bottom, window.innerHeight)) / 2
      const hit = document.elementFromPoint(x, y)
      return { tag: el.tagName, label: el.getAttribute('aria-label') ?? el.textContent?.slice(0, 40), top: Math.round(r.top), seen: !!hit && el.contains(hit), by: hit?.closest('header') ? 'header' : (hit?.tagName ?? null) }
    })
    expect(focus, 'focus dropped to <body>').not.toBeNull()
    expect(focus?.seen, `focus went to something covered: ${JSON.stringify(focus)}`).toBe(true)
  })

  test('closing the sheet never sends focus off screen and never scrolls the page', async ({ page }) => {
    for (const how of ['Close button', 'Escape'] as const) {
      await openGraph(page)
      const box = page.getByRole('combobox', { name: 'Search topics' })
      await box.fill('Docker')
      await expect(page.getByRole('option', { name: /Docker/ })).toBeVisible()
      // the search box is the focus-return target
      await box.press('Enter')
      const sheet = page.getByTestId('graph-panel-sheet')
      await expect(sheet).toBeVisible()
      // back to the top of the page: the search box is now thousands of px below the viewport
      await page.mouse.move(195, 120)
      for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -1200)
      await expect
        .poll(async () => page.evaluate(() => document.querySelector('[data-graph-stage]')?.getBoundingClientRect().top ?? 0), { timeout: 15_000 })
        .toBeGreaterThan(844)
      // Lenis eases the wheel for a while: take the baseline once the page has stopped moving
      let last = -1
      await expect
        .poll(
          async () => {
            const now = await scrollY(page)
            const still = now === last
            last = now
            return still
          },
          { timeout: 15_000, intervals: [300] },
        )
        .toBe(true)
      const y = await scrollY(page)
      if (how === 'Close button') await sheet.getByRole('button', { name: 'Close details' }).click()
      else {
        await page.locator('#graph-panel-title-sheet').focus()
        await page.keyboard.press('Escape')
      }
      await expect(sheet).toBeHidden()
      await page.waitForTimeout(400)
      const focus = await page.evaluate(() => {
        const el = document.activeElement
        if (!el || el === document.body) return null
        const r = el.getBoundingClientRect()
        return { tag: el.tagName, top: Math.round(r.top), bottom: Math.round(r.bottom), h: window.innerHeight }
      })
      expect(focus, `${how}: focus dropped to <body>`).not.toBeNull()
      expect(focus && focus.bottom > 0 && focus.top < focus.h, `${how}: focus went to ${JSON.stringify(focus)}`).toBe(true)
      expect(Math.abs((await scrollY(page)) - y), `${how}: the page scrolled`).toBeLessThan(4)
    }
  })

  test('scrolling the stage out of view keeps the sheet and its focus', async ({ page }) => {
    await openGraph(page)
    const box = page.getByRole('combobox', { name: 'Search topics' })
    await box.fill('Docker')
    // Fuse loads in its own chunk: Enter before the result list exists picks nothing
    await expect(page.getByRole('option', { name: /Docker/ })).toBeVisible()
    await box.press('Enter')
    const sheet = page.getByTestId('graph-panel-sheet')
    await expect(sheet).toBeVisible()
    // the heading of the panel has focus on open; scrolling away used to unmount the sheet and drop focus to body
    await expect(page.locator('#graph-panel-title-sheet')).toBeFocused()
    // back up to the top of the page with real wheel input (Lenis owns the scroll): the stage leaves the viewport
    await page.mouse.move(195, 120)
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -1200)
    await expect
      .poll(async () => page.evaluate(() => document.querySelector('[data-graph-stage]')?.getBoundingClientRect().top ?? 0), { timeout: 15_000 })
      .toBeGreaterThan(844)
    await expect(sheet).toBeVisible()
    expect(await page.evaluate(() => document.activeElement?.tagName ?? '')).toBe('H3')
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
