/**
 * The 3D Knowledge Universe on the production build (Edge, real WebGL through ANGLE).
 * Scrolling over it, the drag that turns it, picking, the panel and sheet, the settle-in, history, deep links,
 * keyboard, reduced motion, no-WebGL fallback and overflow.
 *
 * Owner change, 2026-12-07: the graph stands alone (no search, no category chips, no Explore, zoom, overview,
 * collapse, auto-rotate or fullscreen buttons, no visible help line). The tests that drove those controls were
 * rewritten or removed with them; docs/revamp/reports/redesign-stage2a-fix2-report.md lists each one and what
 * covers its ground now. Topics are opened from their tiles under the graph where a test used to search.
 */
import { expect, type Page } from '@playwright/test'
import { buildModel } from '../src/graph/model.ts'
import { getNode, graph } from '../src/knowledge/graph.ts'
import layout from '../src/knowledge/graph.layout.json' with { type: 'json' }
import { test } from './helpers.ts'

const viewport = (page: Page) => page.getByTestId('graph-viewport')
const shell = (page: Page) => page.locator('[data-graph-shell]')

/** Opens the home page, brings the graph to the middle of the screen and waits until the 3D view is live. */
async function openGraph(page: Page, path = '/'): Promise<void> {
  await page.goto(path)
  await page.locator('[data-graph-stage]').evaluate((el) => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
  })
  await expect(shell(page)).toHaveAttribute('data-ready', 'true', { timeout: 20_000 })
  // labels appear once the reveal has run
  await expect(page.locator('[data-graph-label][data-node]:not([data-node=""])').first()).toBeVisible({ timeout: 10_000 })
}

/** Waits for the settle-in to end (the graph turns for a few seconds when it comes into view), so screen positions hold still. */
async function holdStill(page: Page): Promise<void> {
  await expect(shell(page)).toHaveAttribute('data-settle', 'done', { timeout: 12_000 })
  await page.waitForTimeout(400)
}

/** Opens a topic from its tile under the graph (the same selection as a node click or a key press). */
async function openTopic(page: Page, id: string): Promise<void> {
  await page.locator(`[data-graph-node="${id}"]`).click()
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

/**
 * A labelled node whose centre is not under a label (a label press is a label press, not a node drag) and that has
 * room to move 45 px to the right inside the viewport.
 */
async function freeNode(page: Page, box: { x: number; y: number; width: number; height: number }): Promise<string> {
  let id = ''
  for (const [nid, p] of await labelPoints(page)) {
    if (p.x < 40 || p.x > box.width - 80 || p.y < 40 || p.y > box.height - 40) continue
    const free = await page.evaluate(([px, py]) => {
      const el = document.elementFromPoint(px, py)
      return !!el?.closest('[data-testid="graph-viewport"]') && !el.closest('[data-graph-label]')
    }, [box.x + p.x, box.y + p.y] as const)
    if (free) {
      id = nid
      break
    }
  }
  expect(id, 'a node with a free centre').not.toBe('')
  return id
}

/** Where a node is on screen (px from the viewport). The label pool re-places labels every frame, so a label can drop out for a frame: waits for it. */
async function nodePoint(page: Page, id: string): Promise<{ x: number; y: number }> {
  let p: { x: number; y: number } | undefined
  await expect.poll(async () => (p = (await labelPoints(page)).get(id)) !== undefined, { timeout: 3000, message: `label for ${id}` }).toBe(true)
  if (!p) throw new Error(`label for ${id} gone`)
  return p
}

/**
 * Test-only: lets a test slow the page's animation frames down (window.__slowFrames = ms to hold each frame back),
 * as a busy or weak device would. Off until a test sets it.
 */
async function slowFrames(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __slowFrames: number }
    w.__slowFrames = 0
    const raf = window.requestAnimationFrame.bind(window)
    const caf = window.cancelAnimationFrame.bind(window)
    /** our id -> the timeout that holds the frame back (positive) or the real frame it then asked for (negative) */
    const held = new Map<number, number>()
    let next = 1_000_000_000
    window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
      if (!w.__slowFrames) return raf(cb)
      const id = next++
      held.set(
        id,
        window.setTimeout(() => {
          held.set(id, -raf((t) => {
            held.delete(id)
            cb(t)
          }))
        }, w.__slowFrames),
      )
      return id
    }
    window.cancelAnimationFrame = (id: number): void => {
      const h = held.get(id)
      if (h === undefined) {
        caf(id)
        return
      }
      held.delete(id)
      if (h < 0) caf(-h)
      else window.clearTimeout(h)
    }
  })
}

/**
 * Test-only camera probe, injected here and never shipped: OrbitControls binds its handlers to itself
 * (`onContextMenu.bind(this)`) and connect() adds that one to the graph viewport. Remembering bind's `this` for
 * that listener hands the test the live controls, whose public getAzimuthalAngle(), getPolarAngle() and
 * getDistance() say where the camera looks from and how far it is. A pan moves the camera without turning it.
 */
async function cameraProbe(page: Page): Promise<void> {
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
}

/** Where the camera looks from (radians) and how far it is from its target; null when the probe found no controls. */
const cameraPose = (page: Page): Promise<{ az: number; polar: number; distance: number } | null> =>
  page.evaluate(() => {
    const c = (window as unknown as { __orbit?: { getAzimuthalAngle?: () => number; getPolarAngle?: () => number; getDistance?: () => number } }).__orbit
    if (typeof c?.getAzimuthalAngle !== 'function' || typeof c.getPolarAngle !== 'function' || typeof c.getDistance !== 'function') return null
    return { az: c.getAzimuthalAngle(), polar: c.getPolarAngle(), distance: c.getDistance() }
  })

/** The shortest way round from one camera direction to another (radians, 0..pi). */
const turnedBy = (from: number, to: number): number => Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)))

/** Every topic as the 3D graph draws it: where it stands in the shipped layout, and the radius of its ball. */
const BALLS = buildModel(graph, layout.positions as unknown as Record<string, [number, number, number]>).nodes.map((n) => [n.x, n.y, n.z, n.radius] as const)

/**
 * Where the live camera (found by cameraProbe) draws every topic of the shipped layout, as the stage's own
 * measure: -1..1 from side to side and from bottom to top. A topic is drawn as a ball (its radius is the model's):
 * the bounds are those of the balls, and `outside` counts the balls that reach past an edge of the stage.
 * The topics stand at their precomputed places until one is dragged (no test that uses this drags one).
 */
const cloudOnStage = (page: Page): Promise<{ x0: number; x1: number; y0: number; y1: number; outside: number } | null> =>
  page.evaluate((balls) => {
    interface V {
      x: number
      y: number
      z: number
      project: (camera: unknown) => V
      applyMatrix4: (m: unknown) => V
    }
    interface Cam {
      position: { constructor: new (x: number, y: number, z: number) => V }
      matrixWorldInverse: unknown
      projectionMatrix: { elements: number[] }
      updateMatrixWorld: () => void
    }
    const cam = (window as unknown as { __orbit?: { object?: Cam } }).__orbit?.object
    if (!cam) return null
    cam.updateMatrixWorld()
    const e = cam.projectionMatrix.elements
    const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, outside: 0 }
    for (const [x, y, z, r] of balls) {
      const depth = -new cam.position.constructor(x, y, z).applyMatrix4(cam.matrixWorldInverse).z
      const v = new cam.position.constructor(x, y, z).project(cam)
      const rx = (r * (e[0] ?? 0)) / depth
      const ry = (r * (e[5] ?? 0)) / depth
      b.x0 = Math.min(b.x0, v.x - rx)
      b.x1 = Math.max(b.x1, v.x + rx)
      b.y0 = Math.min(b.y0, v.y - ry)
      b.y1 = Math.max(b.y1, v.y + ry)
      if (depth <= 0 || Math.abs(v.x) + rx > 1 || Math.abs(v.y) + ry > 1) b.outside++
    }
    return b
  }, BALLS)

interface Finger {
  id: number
  x: number
  y: number
}

/** Real touch input through the browser's own pipeline (CDP): every finger that is down, by id. An end lifts them all. */
async function fingers(page: Page): Promise<(type: 'touchStart' | 'touchMove' | 'touchEnd', down: Finger[]) => Promise<void>> {
  const cdp = await page.context().newCDPSession(page)
  return async (type, down) => {
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: down.map((f) => ({ id: f.id, x: f.x, y: f.y })) })
  }
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('the wheel always scrolls the page over the graph; the + key zooms in', async ({ page }) => {
    await openGraph(page)
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)

    const before = await scrollY(page)
    await page.mouse.wheel(0, 400)
    await expect.poll(() => scrollY(page)).toBeGreaterThan(before + 100)
    await expect(shell(page)).not.toHaveAttribute('data-explore', 'true')
    await expect(viewport(page)).not.toHaveAttribute('data-lenis-prevent', 'true')

    // zooming is the keyboard's now: + pushes the same node away from the centre. The label can be dropped
    // while the camera moves, so wait for it and assert it is there.
    await page.locator('[data-graph-stage]').evaluate((el) => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' })
    })
    await page.waitForTimeout(600)
    const label = page.locator('[data-graph-label][data-node]:not([data-node=""])').first()
    const id = await label.getAttribute('data-node')
    const sx = Number(await label.getAttribute('data-sx'))
    const sy = Number(await label.getAttribute('data-sy'))
    const vb = await viewport(page).boundingBox()
    if (!vb) throw new Error('no viewport box')
    const spread = Math.hypot(sx - vb.width / 2, sy - vb.height / 2)
    const pinned = await scrollY(page)
    await viewport(page).focus()
    for (let i = 0; i < 3; i++) await page.keyboard.press('+')
    await page.waitForTimeout(1200)
    expect(Math.abs((await scrollY(page)) - pinned), 'zooming never scrolls the page').toBeLessThan(4)
    const after = page.locator(`[data-graph-label][data-node="${String(id)}"]`)
    await expect(after).toHaveCount(1, { timeout: 10_000 })
    const ax = Number(await after.getAttribute('data-sx'))
    const ay = Number(await after.getAttribute('data-sy'))
    expect(Math.hypot(ax - vb.width / 2, ay - vb.height / 2)).toBeGreaterThan(spread)
  })

  test('the settle-in: the graph turns for under 5 s after it comes into view, then stands still', async ({ page }) => {
    await page.goto('/')
    await page.locator('[data-graph-stage]').evaluate((el) => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' })
    })
    await expect(shell(page)).toHaveAttribute('data-settle', 'turn', { timeout: 20_000 })
    const from = Date.now()
    await expect(shell(page)).toHaveAttribute('data-settle', 'done', { timeout: 6000 })
    expect(Date.now() - from, 'the turn is over inside 5 s').toBeLessThan(5000)
    // still: no labelled node moves any more (the mouse is nowhere near it)
    await page.waitForTimeout(600)
    const a = await labelPoints(page)
    await page.waitForTimeout(1500)
    const b = await labelPoints(page)
    expect(a.size).toBeGreaterThan(3)
    for (const [id, p] of a) {
      const q = b.get(id)
      if (q) expect(Math.hypot(q.x - p.x, q.y - p.y), `${id} moved after the settle-in`).toBeLessThan(0.5)
    }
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

  test('browser back and forward walk through selections; the panel Back button too', async ({ page }) => {
    await openGraph(page)
    await openTopic(page, 'laravel')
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
    await page.route('**/images/fallback/wizard-cutout.webp*', async (route) => {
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

  test('opening and closing a topic 5 times never remounts the graph or leaks listeners', async ({ page }) => {
    // (This was the fullscreen toggle test. Fullscreen left with the bottom bar; what the test guards, one scene
    // and one set of listeners for the life of the page, is now driven by the panel, the one thing that still
    // changes the shell's layout.)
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
    await holdStill(page)
    // once before the baseline: the panel's own chunk of listeners is counted on both sides
    await viewport(page).focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('graph-panel-side')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('graph-panel-side')).toHaveCount(0)
    const before = await listeners()
    for (let i = 0; i < 5; i++) {
      await viewport(page).focus()
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('graph-panel-side')).toBeVisible()
      await page.waitForTimeout(250)
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('graph-panel-side')).toHaveCount(0)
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

  test('a 45 px drag that starts on empty space turns the camera; when the button is up the wheel scrolls the page again', async ({ page }) => {
    await cameraProbe(page)
    const angles = () => cameraPose(page)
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
    // while the button is down the drag is the camera's own gesture
    await expect(page.locator('[data-graph-shell]')).toHaveAttribute('data-explore', 'true')
    await page.mouse.up()
    // and it ends with the press (there is no Explore mode to leave any more): nothing holds the wheel
    await expect(page.locator('[data-graph-shell]')).not.toHaveAttribute('data-explore', 'true')
    await expect(viewport(page)).not.toHaveAttribute('data-lenis-prevent', 'true')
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
    // the page scrolls under the pointer as before the drag
    const y0 = await scrollY(page)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, 400)
    await expect.poll(() => scrollY(page)).toBeGreaterThan(y0 + 100)
  })

  test('a drag that starts on a node moves the node and does not enter explore mode', async ({ page }) => {
    await openGraph(page)
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    const id = await freeNode(page, box)
    const at = () => nodePoint(page, id)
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

  // Fix round 3: while a drag on empty space was held, the viewport took the wheel from the page (Lenis prevention
  // and the camera's wheel zoom switched on). The wheel is the page's, always; + and - zoom.
  test('the wheel scrolls the page while a drag on empty space is held, and it never zooms', async ({ page }) => {
    await cameraProbe(page)
    await openGraph(page)
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    const start = emptyPoint(box, await labelPoints(page))
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    for (let i = 1; i <= 45; i++) await page.mouse.move(start.x + start.dx * i, start.y)
    await expect(shell(page)).toHaveAttribute('data-explore', 'true')
    // held: nothing takes the wheel
    expect(await viewport(page).getAttribute('data-lenis-prevent'), 'no scroll prevention while the drag is held').toBeNull()
    const pose0 = await cameraPose(page)
    const y0 = await scrollY(page)
    await page.mouse.wheel(0, 400)
    await expect.poll(() => scrollY(page), { message: 'the page scrolls while the drag is held' }).toBeGreaterThan(y0 + 100)
    await page.waitForTimeout(400)
    const pose1 = await cameraPose(page)
    if (!pose0 || !pose1) throw new Error('camera probe lost')
    expect(Math.abs(pose1.distance - pose0.distance), `camera distance ${pose0.distance.toFixed(2)} -> ${pose1.distance.toFixed(2)}: the wheel did not zoom`).toBeLessThan(0.5)
    await page.mouse.up()
    await expect(shell(page)).not.toHaveAttribute('data-explore', 'true')
    // and with the button up: the same
    const y1 = await scrollY(page)
    await page.mouse.wheel(0, -300)
    await expect.poll(() => scrollY(page)).toBeLessThan(y1 - 100)
    await page.waitForTimeout(400)
    const pose2 = await cameraPose(page)
    expect(Math.abs((pose2?.distance ?? 0) - pose0.distance), 'no zoom after the drag either').toBeLessThan(0.5)
  })

  // Fix round 3: the physics a node drag starts may run for 5 s after the release at most, also on a device that
  // draws a few frames a second (there the tick budget alone took 6 s and more).
  test('a node drag at a few frames a second: 5 s after the release the graph asks for no more frames', async ({ page }) => {
    test.setTimeout(60_000)
    await slowFrames(page)
    // (?debug=magic: the frame counter of the shared canvas, window.__magic.frames)
    await openGraph(page, '/?debug=magic')
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    const id = await freeNode(page, box)
    const p0 = await nodePoint(page, id)
    await page.mouse.move(box.x + p0.x, box.y + p0.y)
    await page.waitForTimeout(250)
    const p1 = await nodePoint(page, id)
    await page.mouse.down()
    // about 8 frames a second from here on
    await page.evaluate(() => {
      ;(window as unknown as { __slowFrames: number }).__slowFrames = 110
    })
    for (let i = 1; i <= 45; i++) await page.mouse.move(box.x + p1.x + i, box.y + p1.y)
    await page.waitForTimeout(600)
    const held = await nodePoint(page, id)
    expect(held.x - p1.x, 'the node follows the pointer: the drag is live').toBeGreaterThan(30)
    await page.mouse.up()
    const frames = await page.evaluate(
      () =>
        new Promise<{ early: number; late: number }>((done) => {
          const count = (): number => (window as unknown as { __magic: { frames: number } }).__magic.frames
          const from = count()
          setTimeout(() => {
            const at5 = count()
            setTimeout(() => {
              done({ early: at5 - from, late: count() - at5 })
            }, 1500)
          }, 5000)
        }),
    )
    expect(frames.early, 'the neighbours settle after the release: physics was live').toBeGreaterThan(5)
    expect(frames.late, 'frames asked for from 5 s to 6.5 s after the release').toBe(0)
  })

  // Fix round 4: the camera's own glide after a drag was eased per frame, so on a device that draws a few frames a
  // second it went on for about 15 s. It is eased by the clock now: the same short glide at any frame rate.
  test('a drag on empty space at a few frames a second: 5 s after the release the camera is still and no frame is asked for', async ({ page }) => {
    test.setTimeout(60_000)
    await slowFrames(page)
    await cameraProbe(page)
    await openGraph(page, '/?debug=magic')
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    const start = emptyPoint(box, await labelPoints(page))
    const pose0 = await cameraPose(page)
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    // about 8 frames a second from here on
    await page.evaluate(() => {
      ;(window as unknown as { __slowFrames: number }).__slowFrames = 110
    })
    for (let i = 1; i <= 60; i++) await page.mouse.move(start.x + start.dx * i * 3, start.y)
    await page.mouse.up()
    const after = await page.evaluate(
      () =>
        new Promise<{ early: number; late: number; az5: number; az6: number }>((done) => {
          const w = window as unknown as { __magic: { frames: number }; __orbit?: { getAzimuthalAngle: () => number } }
          const az = (): number => w.__orbit?.getAzimuthalAngle() ?? Number.NaN
          const from = w.__magic.frames
          setTimeout(() => {
            const at5 = w.__magic.frames
            const az5 = az()
            setTimeout(() => {
              done({ early: at5 - from, late: w.__magic.frames - at5, az5, az6: az() })
            }, 1500)
          }, 5000)
        }),
    )
    if (!pose0) throw new Error('camera probe lost')
    const turned = Math.abs(Math.atan2(Math.sin(after.az5 - pose0.az), Math.cos(after.az5 - pose0.az)))
    expect(turned, 'the drag turned the camera').toBeGreaterThan(0.3)
    expect(after.early, 'it glides on after the release: the damping is live').toBeGreaterThan(2)
    expect(after.late, 'frames asked for from 5 s to 6.5 s after the release').toBe(0)
    expect(Math.abs(after.az6 - after.az5), 'the camera is still from 5 s after the release').toBeLessThan(1e-6)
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

  test('keyboard focus on the graph draws its ring on the top layer, above the white edge fade', async ({ page }) => {
    // (the fade's edges are opaque white: a ring drawn on the viewport under it could not be seen)
    await openGraph(page)
    await page.keyboard.press('Tab')
    await viewport(page).focus()
    const ring = await viewport(page).evaluate((el) => {
      const fade = el.querySelector(':scope > .graph-fade')
      return {
        focusVisible: el.matches(':focus-visible'),
        onTop: fade !== null && fade === el.lastElementChild?.previousElementSibling,
        shadow: fade ? getComputedStyle(fade).boxShadow : '',
      }
    })
    expect(ring.focusVisible, 'the viewport has keyboard focus').toBe(true)
    expect(ring.shadow, 'the ring is on the fade').toMatch(/^rgb\(38, 65, 158\) 0px 0px 0px 2px inset$/)
    expect(ring.onTop, 'the fade is the last drawn layer of the viewport (only the hidden live region follows it)').toBe(true)
    await page.mouse.click(5, 5)
    await expect.poll(() => viewport(page).evaluate((el) => getComputedStyle(el.querySelector(':scope > .graph-fade') ?? el).boxShadow)).toBe('none')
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
    await openTopic(page, 'docker')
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
    // the topic's tile is the focus-return target (it was the search box before the bars left)
    const box = page.locator('[data-graph-node="docker"]')
    await openTopic(page, 'docker')
    const sheet = page.getByTestId('graph-panel-sheet')
    await expect(sheet).toBeVisible()
    // the selection eases the stage under the header: let it finish, then park the tile under the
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
      const input = document.querySelector('[data-graph-node="docker"]')
      if (input) window.scrollTo({ top: window.scrollY + input.getBoundingClientRect().top - 15, behavior: 'instant' })
    })
    await settle()
    const parked = await box.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), header: Math.round(header), covered: !!hit && !el.contains(hit) }
    })
    expect(parked.top > 0 && parked.top < parked.header && parked.covered, `the tile parked under the header: ${JSON.stringify(parked)}`).toBe(true)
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
      // the topic's tile is the focus-return target
      await openTopic(page, 'docker')
      const sheet = page.getByTestId('graph-panel-sheet')
      await expect(sheet).toBeVisible()
      let last = -1
      const still = () =>
        expect
          .poll(
            async () => {
              const now = await scrollY(page)
              const same = now === last
              last = now
              return same
            },
            { timeout: 15_000, intervals: [300] },
          )
          .toBe(true)
      // The selection eases the stage under the header with the browser's own smooth scroll, and wheel input
      // that arrives during that ease loses to it. So the wheel waits for the page to stand still (fix round 3:
      // the topic lists are a little taller on phones, the ease from the tile is longer, and the wheel no longer
      // happens to come after it).
      await still()
      // back to the top of the page: the tile is now thousands of px below the viewport
      await page.mouse.move(195, 120)
      for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -1200)
      await expect
        .poll(async () => page.evaluate(() => document.querySelector('[data-graph-stage]')?.getBoundingClientRect().top ?? 0), { timeout: 15_000 })
        .toBeGreaterThan(844)
      // Lenis eases the wheel for a while: take the baseline once the page has stopped moving
      await still()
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
    await openTopic(page, 'docker')
    const sheet = page.getByTestId('graph-panel-sheet')
    await expect(sheet).toBeVisible()
    // the heading of the panel has focus on open; scrolling away used to unmount the sheet and drop focus to body
    await expect(page.locator('#graph-panel-title-sheet')).toBeFocused()
    // (the selection eases the stage under the header first; wheel input during that ease loses to it, so the
    // wheel waits for the page to stand still. Fix round 3: same reason as in the test above.)
    let last = -1
    await expect
      .poll(
        async () => {
          const now = await scrollY(page)
          const same = now === last
          last = now
          return same
        },
        { timeout: 15_000, intervals: [300] },
      )
      .toBe(true)
    // back up to the top of the page with real wheel input (Lenis owns the scroll): the stage leaves the viewport
    await page.mouse.move(195, 120)
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -1200)
    await expect
      .poll(async () => page.evaluate(() => document.querySelector('[data-graph-stage]')?.getBoundingClientRect().top ?? 0), { timeout: 15_000 })
      .toBeGreaterThan(844)
    await expect(sheet).toBeVisible()
    expect(await page.evaluate(() => document.activeElement?.tagName ?? '')).toBe('H3')
  })

  test('touch over the graph leaves the page to scroll (touch-action pan-y), and nothing can switch that off', async ({ page }) => {
    await openGraph(page)
    const ta = await viewport(page).evaluate((el) => getComputedStyle(el).touchAction)
    expect(ta).toMatch(/pan-y/)
    // (there was an Explore button that set touch-action: none; no control is left that can take the scroll)
    await expect(page.locator('[data-graph-stage]').getByRole('button')).toHaveCount(0)
  })

  // Fix round 3 (coordinator decision): with touch-action pan-y a finger moving sideways turns the graph, and a
  // finger moving up or down scrolls the page. Real touch input through the browser's own pipeline (CDP).
  test('a finger moving sideways turns the graph; a finger moving up scrolls the page', async ({ page }) => {
    await cameraProbe(page)
    await openGraph(page)
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    const cdp = await page.context().newCDPSession(page)
    const swipe = async (from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
      for (let i = 1; i <= 16; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * i) / 16, y: from.y + ((to.y - from.y) * i) / 16 }] })
        await page.waitForTimeout(16)
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    const pose0 = await cameraPose(page)
    expect(pose0, 'the probe found the live OrbitControls').not.toBeNull()
    const y0 = await scrollY(page)
    await swipe({ x: cx - 110, y: cy }, { x: cx + 110, y: cy })
    await page.waitForTimeout(500)
    const pose1 = await cameraPose(page)
    if (!pose0 || !pose1) throw new Error('camera probe lost')
    const turned = Math.abs(Math.atan2(Math.sin(pose1.az - pose0.az), Math.cos(pose1.az - pose0.az)))
    expect(turned, `the camera turned about the upright axis (az ${pose0.az.toFixed(3)} -> ${pose1.az.toFixed(3)})`).toBeGreaterThan(0.3)
    expect(Math.abs(pose1.polar - pose0.polar), 'it did not tip').toBeLessThan(0.02)
    expect(Math.abs(pose1.distance - pose0.distance), 'it did not zoom').toBeLessThan(0.5)
    expect(Math.abs((await scrollY(page)) - y0), 'the page did not move').toBeLessThan(2)
    // a swipe is not a tap: nothing was opened
    await expect(page.getByTestId('graph-panel-sheet')).toHaveCount(0)
    // up and down is the page's: it scrolls, and the graph stays as it is
    await swipe({ x: cx, y: cy + 160 }, { x: cx, y: cy - 160 })
    await expect.poll(() => scrollY(page), { message: 'a finger moving up scrolls the page down' }).toBeGreaterThan(y0 + 100)
    await page.waitForTimeout(300)
    const pose2 = await cameraPose(page)
    if (!pose2) throw new Error('camera probe lost')
    expect(Math.abs(Math.atan2(Math.sin(pose2.az - pose1.az), Math.cos(pose2.az - pose1.az))), 'the graph did not turn with the scroll').toBeLessThan(0.05)
    await expect(page.getByTestId('graph-panel-sheet')).toHaveCount(0)
  })

  // Fix round 4: one record was kept for "the pointer that is down", so a second finger replaced the first one's.
  // Lifting the first finger then opened the topic under the second, and a move of the first was measured from
  // where the second came down (the graph jumped round). Only the finger that started a gesture drives it, and a
  // second finger ends it: no turn, no tap.
  test('a second finger down while the first turns the graph: lifting them opens nothing', async ({ page }) => {
    await cameraProbe(page)
    await openGraph(page)
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    const touch = await fingers(page)
    const start = emptyPoint(box, await labelPoints(page))
    const pose0 = await cameraPose(page)
    const first: Finger = { id: 0, x: start.x, y: start.y }
    await touch('touchStart', [first])
    for (let i = 1; i <= 10; i++) {
      first.x += start.dx * 6
      await touch('touchMove', [first])
      await page.waitForTimeout(16)
    }
    await page.waitForTimeout(300)
    const pose1 = await cameraPose(page)
    if (!pose0 || !pose1) throw new Error('camera probe lost')
    expect(turnedBy(pose0.az, pose1.az), 'one finger turns the graph').toBeGreaterThan(0.2)
    // the second finger comes down on a topic (its label or its node: a tap on either opens it), well away from the first
    const topic = [...(await labelPoints(page))].find(([, p]) => p.x > 40 && p.x < box.width - 40 && p.y > 40 && p.y < box.height - 40 && Math.hypot(box.x + p.x - first.x, box.y + p.y - first.y) > 90)
    if (!topic) throw new Error('no labelled topic away from the first finger')
    const second: Finger = { id: 1, x: box.x + topic[1].x, y: box.y + topic[1].y }
    await touch('touchStart', [first, second])
    await page.waitForTimeout(80)
    // both fingers leave without another move: before the fix this opened the second finger's topic
    await touch('touchEnd', [])
    await page.waitForTimeout(600)
    await expect(page.getByTestId('graph-panel-sheet'), `no topic opened (the second finger was on ${topic[0]})`).toHaveCount(0)
    expect(new URL(page.url()).searchParams.get('node')).toBeNull()
    // a plain tap on that topic still opens it
    const again = await nodePoint(page, topic[0])
    await page.touchscreen.tap(box.x + again.x, box.y + again.y)
    await expect(page.getByTestId('graph-panel-sheet')).toBeVisible()
    expect(new URL(page.url()).searchParams.get('node')).toBe(topic[0])
  })

  for (const where of ['on the stage', 'under the stage, on the page'] as const)
  test(`a second finger down ${where} while the first turns the graph: nothing turns it further, whichever finger moves`, async ({ page }) => {
    await cameraProbe(page)
    await openGraph(page)
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    const touch = await fingers(page)
    const start = emptyPoint(box, await labelPoints(page))
    const pose0 = await cameraPose(page)
    const first: Finger = { id: 0, x: start.x, y: start.y }
    await touch('touchStart', [first])
    for (let i = 1; i <= 10; i++) {
      first.x += start.dx * 6
      await touch('touchMove', [first])
      await page.waitForTimeout(16)
    }
    await page.waitForTimeout(300)
    const pose1 = await cameraPose(page)
    if (!pose0 || !pose1) throw new Error('camera probe lost')
    expect(turnedBy(pose0.az, pose1.az), 'one finger turns the graph').toBeGreaterThan(0.2)
    // the second finger comes down toward the other side: on the stage (70 px above or below the first), or on the page just under it
    const inStage = start.y + 70 < box.y + box.height - 20 ? start.y + 70 : start.y - 70
    const second: Finger = { id: 1, x: box.x + box.width / 2 + start.dx * 120, y: where === 'on the stage' ? inStage : box.y + box.height + 40 }
    const under = await page.evaluate(([x, y]) => document.elementFromPoint(x ?? 0, y ?? 0)?.closest('[data-testid="graph-viewport"]') !== null, [second.x, second.y])
    expect(under, `the second finger lands ${where}`).toBe(where === 'on the stage')
    await touch('touchStart', [first, second])
    await page.waitForTimeout(80)
    // the first finger moves on: before the fix it went on turning the graph
    for (let i = 1; i <= 6; i++) {
      first.x += start.dx * 4
      await touch('touchMove', [first, second])
      await page.waitForTimeout(16)
    }
    await page.waitForTimeout(300)
    const pose2 = await cameraPose(page)
    if (!pose2) throw new Error('camera probe lost')
    expect(turnedBy(pose1.az, pose2.az), `the first finger moves on with a second one down (az ${pose1.az.toFixed(3)} -> ${pose2.az.toFixed(3)})`).toBeLessThan(0.01)
    // nor does the second finger turn it
    for (let i = 1; i <= 6; i++) {
      second.x -= start.dx * 5
      await touch('touchMove', [first, second])
      await page.waitForTimeout(16)
    }
    await page.waitForTimeout(300)
    const pose3 = await cameraPose(page)
    if (!pose3) throw new Error('camera probe lost')
    expect(turnedBy(pose1.az, pose3.az), `the second finger moves (az ${pose1.az.toFixed(3)} -> ${pose3.az.toFixed(3)})`).toBeLessThan(0.01)
    await touch('touchEnd', [])
    await page.waitForTimeout(400)
    await expect(page.getByTestId('graph-panel-sheet')).toHaveCount(0)
    // and the next single finger turns it as before
    const third: Finger = { id: 0, x: start.x, y: start.y }
    await touch('touchStart', [third])
    for (let i = 1; i <= 10; i++) {
      third.x += start.dx * 6
      await touch('touchMove', [third])
      await page.waitForTimeout(16)
    }
    await touch('touchEnd', [])
    await page.waitForTimeout(300)
    const pose4 = await cameraPose(page)
    if (!pose4) throw new Error('camera probe lost')
    expect(turnedBy(pose3.az, pose4.az), 'a new single finger turns it again').toBeGreaterThan(0.2)
  })

  // Fix round 4: the turn began as soon as the finger had gone 14 px any way, so a scroll that set off a little
  // askew nudged the graph round before the browser took the gesture. The turn waits for the finger to set off
  // sideways; a finger that sets off up or down never turns it, whatever it does next.
  test('a finger that sets off up or down never turns the graph, also when it goes sideways after that', async ({ page }) => {
    await cameraProbe(page)
    await openGraph(page)
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    const touch = await fingers(page)
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    const pose0 = await cameraPose(page)
    if (!pose0) throw new Error('camera probe lost')
    // 12 px up, then across the stage
    const finger: Finger = { id: 0, x: cx - 100, y: cy }
    await touch('touchStart', [finger])
    finger.y -= 12
    await touch('touchMove', [finger])
    await page.waitForTimeout(16)
    for (let i = 1; i <= 12; i++) {
      finger.x += 8
      await touch('touchMove', [finger])
      await page.waitForTimeout(16)
    }
    await touch('touchEnd', [])
    await page.waitForTimeout(300)
    const pose1 = await cameraPose(page)
    if (!pose1) throw new Error('camera probe lost')
    expect(turnedBy(pose0.az, pose1.az), `up first, then sideways (az ${pose0.az.toFixed(3)} -> ${pose1.az.toFixed(3)})`).toBeLessThan(0.005)
    // a scroll that leans to the side: the page scrolls, the graph stays as it is
    const y0 = await scrollY(page)
    const lean: Finger = { id: 0, x: cx, y: cy + 150 }
    await touch('touchStart', [lean])
    for (let i = 1; i <= 16; i++) {
      lean.x += 7
      lean.y -= 20
      await touch('touchMove', [lean])
      await page.waitForTimeout(16)
    }
    await touch('touchEnd', [])
    await expect.poll(() => scrollY(page), { message: 'the leaning swipe scrolls the page' }).toBeGreaterThan(y0 + 100)
    await page.waitForTimeout(300)
    const pose2 = await cameraPose(page)
    if (!pose2) throw new Error('camera probe lost')
    expect(turnedBy(pose1.az, pose2.az), `a scroll that leans to the side (az ${pose1.az.toFixed(3)} -> ${pose2.az.toFixed(3)})`).toBeLessThan(0.005)
    await expect(page.getByTestId('graph-panel-sheet')).toHaveCount(0)
  })

  // Fix round 4: the tall stage was framed for the view it opens with only. Turned a quarter of the way round, the
  // cloud's long side lay across the narrow stage and its ends reached into the white fade at the stage's edges.
  // The overview is now taken from far enough to hold all the way round (framing.ts, fitTurn): a turn stays a
  // turn, with no move in or out (the round 3 test above checks that: "it did not zoom").
  test('turned all the way round in eight steps, every topic stays inside the clear part of the tall stage', async ({ page }) => {
    test.setTimeout(60_000)
    await cameraProbe(page)
    await openGraph(page)
    await holdStill(page)
    const box = await viewport(page).boundingBox()
    if (!box) throw new Error('no viewport box')
    const touch = await fingers(page)
    const y = box.y + box.height / 2
    const pose0 = await cameraPose(page)
    const seen0 = await cloudOnStage(page)
    if (!pose0 || !seen0) throw new Error('camera probe lost')
    expect(seen0.outside, `the opening view holds every topic (${JSON.stringify(seen0)})`).toBe(0)
    let total = 0
    let last = pose0.az
    for (let stop = 1; stop <= 8; stop++) {
      // about an eighth of a turn: 105 px of a 591 px tall stage, after the few px in which the finger sets off
      const finger: Finger = { id: 0, x: box.x + 60, y }
      await touch('touchStart', [finger])
      for (let i = 1; i <= 23; i++) {
        finger.x += 5
        await touch('touchMove', [finger])
        await page.waitForTimeout(12)
      }
      await touch('touchEnd', [])
      await page.waitForTimeout(350)
      const pose = await cameraPose(page)
      const seen = await cloudOnStage(page)
      if (!pose || !seen) throw new Error('camera probe lost')
      total += turnedBy(last, pose.az)
      last = pose.az
      const at = `after ${String(stop)} swipes, turned ${total.toFixed(2)} rad: ${JSON.stringify(seen, (_k, v: unknown) => (typeof v === 'number' ? Number(v.toFixed(2)) : v))}`
      expect(seen.outside, `topics outside the stage ${at}`).toBe(0)
      // inside means in the clear part of the stage: its outer 9% (8% top and bottom) fades into the page's white
      // (.graph-fade), and the opening view keeps every topic within 0.88 of the way to an edge. Turned, the
      // outermost topics used to sit at 0.97 and more, deep in that fade.
      expect(Math.max(-seen.x0, seen.x1, -seen.y0, seen.y1), `how far toward an edge the outermost topic reaches ${at}`).toBeLessThanOrEqual(0.92)
      // and it is not shrunk to a dot to get there: it still reaches most of the way across or up the stage
      expect(Math.max(seen.x1 - seen.x0, seen.y1 - seen.y0) / 2, `the cloud fills the stage one way ${at}`).toBeGreaterThan(0.6)
      if (stop === 2) expect(total, 'a quarter of the way round by the second stop').toBeGreaterThan(1.2)
    }
    expect(total, 'all the way round').toBeGreaterThan(5)
    await expect(page.getByTestId('graph-panel-sheet')).toHaveCount(0)
  })

  // Fix round 4: the camera was fitted once, for the shape the stage had when the graph came up. A phone turned
  // on its side (or a window resized) kept that fit: cut off in the narrow shape, small in the wide one.
  test('the phone turned upright and back on its side: the camera is fitted to the new shape each time', async ({ page }) => {
    test.setTimeout(60_000)
    await cameraProbe(page)
    await page.setViewportSize({ width: 844, height: 390 })
    await openGraph(page)
    await holdStill(page)
    const centre = async (): Promise<void> => {
      await page.locator('[data-graph-stage]').evaluate((el) => {
        el.scrollIntoView({ block: 'center', behavior: 'instant' })
      })
      await page.waitForTimeout(900)
    }
    const round = (b: unknown): string => JSON.stringify(b, (_k, v: unknown) => (typeof v === 'number' ? Number(v.toFixed(2)) : v))
    const wide0 = await cloudOnStage(page)
    if (!wide0) throw new Error('camera probe lost')
    expect(wide0.outside, `on its side, as it opened (${round(wide0)})`).toBe(0)
    // upright
    await page.setViewportSize({ width: 390, height: 844 })
    await centre()
    const tall = await cloudOnStage(page)
    if (!tall) throw new Error('camera probe lost')
    expect(tall.outside, `topics outside the stage once upright (${round(tall)})`).toBe(0)
    expect((tall.y1 - tall.y0) / 2, `upright it fills most of the height (${round(tall)})`).toBeGreaterThan(0.55)
    // and on its side again
    await page.setViewportSize({ width: 844, height: 390 })
    await centre()
    const wide = await cloudOnStage(page)
    if (!wide) throw new Error('camera probe lost')
    expect(wide.outside, `topics outside the stage on its side again (${round(wide)})`).toBe(0)
    expect((wide.x1 - wide.x0) / 2, `on its side it is as wide as when it opened that way (${round(wide)} against ${round(wide0)})`).toBeGreaterThan(((wide0.x1 - wide0.x0) / 2) * 0.9)
  })
})

test.describe('mobile, still (reduced motion: no settle-in turn)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })

  // Fix round 3: the tall phone stage showed the cloud in its lower two thirds, under an empty band. The picture is
  // read back from a screenshot of the stage: where the drawn nodes and labels are.
  test('the cloud is framed for the tall stage: centred, and it fills most of the height', async ({ page }) => {
    await openGraph(page)
    await page.waitForTimeout(1500)
    const stage = await page.locator('[data-graph-stage]').boundingBox()
    if (!stage) throw new Error('no stage box')
    const shot = await page.screenshot({ clip: stage })
    const ink = await page.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('no 2d context')
      ctx.drawImage(bitmap, 0, 0)
      const { data, width, height } = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
      // a drawn pixel: clearly darker than the white page in some channel (nodes, label text; the faint edge
      // lines and the white fade do not count). Rows and columns with only a stray pixel or two are skipped.
      const rows = new Array<number>(height).fill(0)
      const cols = new Array<number>(width).fill(0)
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4
          if (Math.min(data[i] ?? 255, data[i + 1] ?? 255, data[i + 2] ?? 255) < 200) {
            rows[y] = (rows[y] ?? 0) + 1
            cols[x] = (cols[x] ?? 0) + 1
          }
        }
      }
      const first = (a: number[]): number => a.findIndex((n) => n >= 3)
      const last = (a: number[]): number => a.length - 1 - [...a].reverse().findIndex((n) => n >= 3)
      return { top: first(rows) / height, bottom: (last(rows) + 1) / height, left: first(cols) / width, right: (last(cols) + 1) / width }
    }, shot.toString('base64'))
    const seen = `drawn from ${ink.top.toFixed(2)} to ${ink.bottom.toFixed(2)} of the stage height, ${ink.left.toFixed(2)} to ${ink.right.toFixed(2)} of its width`
    expect(ink.bottom - ink.top, `fills most of the height (${seen})`).toBeGreaterThanOrEqual(0.55)
    expect(Math.abs((ink.top + ink.bottom) / 2 - 0.5), `centred top to bottom (${seen})`).toBeLessThanOrEqual(0.06)
    expect(Math.abs((ink.left + ink.right) / 2 - 0.5), `centred side to side (${seen})`).toBeLessThanOrEqual(0.08)
    // and the stage kept its height: 70svh of the 844 px screen
    expect(stage.height).toBeGreaterThan(580)
    expect(stage.height).toBeLessThan(600)
  })
})

test.describe('reduced motion', () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })

  test('no settle-in (the graph never turns by itself) and selection still works', async ({ page }) => {
    await openGraph(page)
    await expect(shell(page)).toHaveAttribute('data-settle', 'done')
    const a = await labelPoints(page)
    await page.waitForTimeout(1500)
    const b = await labelPoints(page)
    expect(a.size).toBeGreaterThan(3)
    for (const [id, p] of a) {
      const q = b.get(id)
      if (q) expect(Math.hypot(q.x - p.x, q.y - p.y), `${id} moved under reduced motion`).toBeLessThan(0.5)
    }
    const id = await clickSomeNode(page)
    await expect(page).toHaveURL(new RegExp(`\\?node=${id}#star-map$`))
  })
})

test.describe('no WebGL', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('falls back to the static summary and the topic tiles', async ({ page }) => {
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
    await expect(shell(page)).not.toHaveAttribute('data-ready', 'true')
    await expect(page.locator('canvas.persistent-canvas, .persistent-canvas canvas')).toHaveCount(0)
    await openTopic(page, 'redis')
    await expect(page.getByRole('complementary', { name: 'Redis' })).toBeVisible()
    expect(errors).toEqual([])
  })
})
