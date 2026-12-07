/**
 * Screenshots and box numbers for the phone intro (owner, 2026-12-07: the wizard waits in the middle of the screen
 * and jumps down to the hero on the tap) and the desktop intro, into docs/revamp/redesign/mobile-intro/.
 * Headed Edge (headless has no GPU here, so the 3D wizard would be missing), on demand only:
 *
 *   npm run build
 *   SHOTS=1 npx playwright test e2e/mobile-intro-shots.spec.ts --workers=1
 *   SHOTS=before ... (the desktop intro only, named desktop-before.png: run it on the build before a change)
 *
 * The numbers (the wizard's box against the screen's centre, the box at the end of the jump against the hero's
 * own) are printed and written to test-results/mobile-intro-boxes.json for the report.
 */
import { expect, test, type Browser, type Page } from '@playwright/test'
import { readGhosts, watchGhosts } from './helpers.ts'
import { mkdirSync, writeFileSync } from 'node:fs'

const OUT = 'docs/revamp/redesign/mobile-intro'
const MODE = process.env.SHOTS
test.skip(!MODE || Boolean(process.env.CI), 'screenshots on demand: SHOTS=1 npx playwright test e2e/mobile-intro-shots.spec.ts --workers=1')
test.use({ headless: false })
test.describe.configure({ mode: 'serial' })

interface Box {
  x: number
  y: number
  width: number
  height: number
}
const round = (b: Box | null): Box | null => (b ? { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) } : null)
const results: Record<string, unknown> = {}

/** The logos and stars of the intro layer that can be seen (owner, 2026-12-07: none before the click). */
const seenWords = (page: Page): Promise<number> =>
  page.evaluate(() => [...document.querySelectorAll('.magic-intro-bg [data-hero-word]')].filter((el) => getComputedStyle(el).display !== 'none' && Number(getComputedStyle(el).opacity) > 0.01).length)

async function open(browser: Browser, width: number, height: number, dark = false): Promise<Page> {
  const phone = width < 1024
  const context = await browser.newContext({ viewport: { width, height }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) })
  if (dark) {
    await context.addInitScript(() => {
      localStorage.setItem('theme', 'dark')
    })
  }
  const page = await context.newPage()
  await page.goto('/?debug=magic')
  await expect(page.locator('html')).toHaveAttribute('data-intro', 'shown')
  await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 60_000 })
  // the wizard is drawn and has had a moment to stand still
  await expect.poll(() => page.evaluate(() => (window as unknown as { __magic: { wizard: { visible: boolean } } }).__magic.wizard.visible)).toBe(true)
  await page.waitForTimeout(1200)
  return page
}

if (MODE === 'before') {
  test('desktop intro, before', async ({ browser }) => {
    mkdirSync(OUT, { recursive: true })
    const page = await open(browser, 1440, 900)
    await page.screenshot({ path: `${OUT}/desktop-before.png` })
    await page.context().close()
  })
} else {
  for (const [width, height] of [
    [390, 844],
    [360, 780],
    [430, 932],
  ] as const) {
    test(`phone ${String(width)}: the wizard waits centred`, async ({ browser }) => {
      mkdirSync(OUT, { recursive: true })
      const page = await open(browser, width, height)
      const wizard = round(await page.locator('[data-magic-wizard]').boundingBox())
      const hint = round(await page.locator('#magic-intro-hint').boundingBox())
      const skip = round(await page.getByRole('button', { name: 'Skip intro' }).boundingBox())
      if (!wizard || !hint || !skip) throw new Error('no box')
      const off = { x: (wizard.x + wizard.width / 2 - width / 2) / width, y: (wizard.y + wizard.height / 2 - height / 2) / height }
      results[`intro-${String(width)}`] = { wizard, hint, skip, centreOffset: { x: Math.round(off.x * 1000) / 10, y: Math.round(off.y * 1000) / 10 } }
      expect(Math.abs(off.x), 'centred across').toBeLessThanOrEqual(0.08)
      expect(Math.abs(off.y), 'centred down').toBeLessThanOrEqual(0.08)
      expect(hint.y, 'the label under him, not over him').toBeGreaterThanOrEqual(wizard.y + wizard.height - 2)
      expect(hint.x).toBeGreaterThanOrEqual(0)
      expect(hint.x + hint.width).toBeLessThanOrEqual(width)
      expect(hint.y + hint.height).toBeLessThanOrEqual(height)
      expect(skip.x + skip.width / 2, 'Skip on the right').toBeGreaterThan(width / 2)
      expect(skip.y, 'Skip at the top').toBeLessThan(80)
      expect(await seenWords(page), 'no logos before the tap').toBe(0)
      await page.screenshot({ path: `${OUT}/phone-${String(width)}-intro.png` })
      await page.context().close()
    })
  }

  test('phone 390, dark: the wizard waits centred', async ({ browser }) => {
    const page = await open(browser, 390, 844, true)
    await page.screenshot({ path: `${OUT}/phone-390-intro-dark.png` })
    await page.context().close()
  })

  test('phone 390: the spell where he waits, then the jump, frame by frame, ends on the hero place', async ({ browser }) => {
    const page = await open(browser, 390, 844)
    const button = page.locator('[data-magic-wizard]')
    const box = await button.boundingBox()
    if (!box) throw new Error('no wizard')
    // his box every frame from the moment the jump begins (the canvas draws him in it), and that moment
    await page.evaluate(() => {
      const w = window as unknown as { __jump: [number, number, number, number, number][]; __jumpAt: number }
      w.__jump = []
      w.__jumpAt = 0
      const el = document.querySelector('[data-magic-wizard]')
      const tick = (): void => {
        const now = performance.now()
        if (!w.__jumpAt && el?.closest('.is-jumping')) w.__jumpAt = now
        const r = w.__jumpAt && el?.isConnected ? el.getBoundingClientRect() : null
        if (r) w.__jump.push([Math.round(now - w.__jumpAt), Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)])
        if (!w.__jumpAt || now - w.__jumpAt < 1500) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    // first the spell, where he waits: the staff up, the stars and the logos out of the orb
    await expect(page.locator('.magic-intro-bg.is-cast')).toHaveCount(1, { timeout: 10_000 })
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${OUT}/phone-390-spell.png`, scale: 'css' })
    expect(await page.locator('.magic-intro-ui.is-jumping').count(), 'he casts before he jumps').toBe(0)
    const frames: number[] = []
    // then the jump (JUMP_MS 900: the crouch, the take-off, the top of the arc, the fall, the landing, settled)
    for (const [i, due] of [20, 110, 220, 380, 560, 700, 860, 1150].entries()) {
      await page.waitForFunction(
        (d) => {
          const t = (window as unknown as { __jumpAt: number }).__jumpAt
          return t > 0 && performance.now() - t >= d
        },
        due,
        { timeout: 15_000, polling: 'raf' },
      )
      frames.push(await page.evaluate(() => Math.round(performance.now() - (window as unknown as { __jumpAt: number }).__jumpAt)))
      await page.screenshot({ path: `${OUT}/phone-390-jump-${String(i + 1)}.png`, scale: 'css' })
    }
    // the end of the jump, the layer still leaving: his box is the hero's own place
    const end = round(await button.boundingBox().catch(() => null))
    const slot = round(await page.locator('[data-wizard-slot]').boundingBox())
    await expect.poll(() => page.evaluate(() => (window as unknown as { __magic: { phase: string } }).__magic.phase), { timeout: 20_000 }).toBe('live')
    await page.waitForTimeout(1500)
    const live = await page.evaluate(() => (window as unknown as { __magic: { wizard: { box: { x: number; y: number; w: number; h: number } } } }).__magic.wizard.box)
    const slotLive = round(await page.locator('[data-wizard-slot]').boundingBox())
    const title = round(await page.locator('#hero-title').boundingBox())
    await page.screenshot({ path: `${OUT}/phone-390-end.png` })
    const path = await page.evaluate(() => (window as unknown as { __jump: [number, number, number, number, number][] }).__jump)
    results.jump = { frames, end, slot, slotLive, live: { x: Math.round(live.x), y: Math.round(live.y), width: Math.round(live.w), height: Math.round(live.h) }, title, path: path.filter((_, i) => i % 6 === 0) }
    if (!end || !slot || !slotLive || !title) throw new Error('no box')
    for (const k of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(end[k] - slot[k]), `end of the jump, ${k}`).toBeLessThanOrEqual(4)
      expect(Math.abs(slotLive[k] - slot[k]), `no layout jump when the layer leaves, ${k}`).toBeLessThanOrEqual(1)
    }
    expect(Math.abs(live.x - slotLive.x) + Math.abs(live.y - slotLive.y), 'the live wizard stands in the hero slot').toBeLessThanOrEqual(4)
    expect(title.y, 'the hero heading at the top').toBeLessThan(200)
    // the arc: somewhere in the jump his box rises above where it started
    const startTop = path[0]?.[2] ?? 0
    expect(Math.min(...path.map((p) => p[2])), 'he jumps up before he comes down').toBeLessThan(startTop - 10)
    await page.context().close()
  })

  test('desktop intro, after: no logos before the click, then they burst out of the orb', async ({ browser }) => {
    const page = await open(browser, 1440, 900)
    expect(await seenWords(page), 'no logos before the click').toBe(0)
    await page.screenshot({ path: `${OUT}/desktop-after.png` })
    results.desktop = { wizard: round(await page.locator('[data-magic-wizard]').boundingBox()), hint: round(await page.locator('#magic-intro-hint').boundingBox()) }
    // the cast comes after the staff is raised and charged (about a second): the page notes the moment it begins
    await page.evaluate(() => {
      const bg = document.querySelector('.magic-intro-bg')
      const w = window as unknown as { __castAt: number }
      w.__castAt = 0
      if (!bg) return
      new MutationObserver((_, watch) => {
        if (!bg.classList.contains('is-cast')) return
        watch.disconnect()
        w.__castAt = performance.now()
      }).observe(bg, { attributes: true, attributeFilter: ['class'] })
    })
    await watchGhosts(page)
    await page.locator('[data-magic-wizard]').click()
    const frames: { at: number; seen: number; leaving: boolean }[] = []
    // (fix round 1: the strip runs on through the white layer leaving, where the ghosts were)
    for (const [i, due] of [40, 200, 380, 600, 900, 1200, 1500, 2200].entries()) {
      await page.waitForFunction(
        (d) => {
          const t = (window as unknown as { __castAt: number }).__castAt
          return t > 0 && performance.now() - t >= d
        },
        due,
        { timeout: 10_000, polling: 'raf' },
      )
      const at = await page.evaluate(() => Math.round(performance.now() - (window as unknown as { __castAt: number }).__castAt))
      const leaving = await page.evaluate(() => document.documentElement.classList.contains('magic-intro-leaving'))
      frames.push({ at, seen: await seenWords(page), leaving })
      await page.screenshot({ path: `${OUT}/desktop-burst-${String(i + 1)}.png` })
    }
    results.burst = frames
    expect(frames.at(-1)?.seen ?? 0, 'the logos are out once the cast has flown').toBeGreaterThan(8)
    expect(frames.some((f) => f.leaving), 'the strip reaches the layer leaving').toBe(true)
    await expect.poll(() => page.evaluate(() => (window as unknown as { __magic: { phase: string } }).__magic.phase), { timeout: 20_000 }).toBe('live')
    const ghosts = await readGhosts(page)
    results.ghostsDesktop = { ...ghosts, twice: ghosts.twice.length, gone: ghosts.gone.length }
    expect(ghosts.twice, 'one copy of each logo at every frame').toEqual([])
    expect(ghosts.gone).toEqual([])
    await page.context().close()
  })

  test('phone 390: no logos before the tap, then the keep ones burst out; one copy of each through the jump and the leave', async ({ browser }) => {
    const page = await open(browser, 390, 844)
    expect(await seenWords(page)).toBe(0)
    await page.evaluate(() => {
      const bg = document.querySelector('.magic-intro-bg')
      const w = window as unknown as { __castAt: number }
      w.__castAt = 0
      if (!bg) return
      new MutationObserver((_, watch) => {
        if (!bg.classList.contains('is-cast')) return
        watch.disconnect()
        w.__castAt = performance.now()
      }).observe(bg, { attributes: true, attributeFilter: ['class'] })
    })
    await watchGhosts(page)
    await page.locator('[data-magic-wizard]').tap()
    const frames: { at: number; seen: number; jumping: boolean; leaving: boolean }[] = []
    for (const [i, due] of [60, 260, 600, 1000, 1500, 2100, 2800].entries()) {
      await page.waitForFunction(
        (d) => {
          const t = (window as unknown as { __castAt: number }).__castAt
          return t > 0 && performance.now() - t >= d
        },
        due,
        { timeout: 10_000, polling: 'raf' },
      )
      const at = await page.evaluate(() => Math.round(performance.now() - (window as unknown as { __castAt: number }).__castAt))
      const state = await page.evaluate(() => ({ jumping: Boolean(document.querySelector('.magic-intro-ui.is-jumping')), leaving: document.documentElement.classList.contains('magic-intro-leaving') }))
      frames.push({ at, seen: await seenWords(page), ...state })
      await page.screenshot({ path: `${OUT}/phone-390-burst-${String(i + 1)}.png` })
    }
    results.burstPhone = frames
    await expect.poll(() => page.evaluate(() => (window as unknown as { __magic: { phase: string } }).__magic.phase), { timeout: 20_000 }).toBe('live')
    const ghosts = await readGhosts(page)
    results.ghostsPhone = { ...ghosts, twice: ghosts.twice.length, gone: ghosts.gone.length }
    expect(ghosts.twice, 'one copy of each logo at every frame').toEqual([])
    expect(ghosts.gone).toEqual([])
    await page.context().close()
  })

  test('phone 844x390 (held sideways): the wizard and his label fit inside the margins', async ({ browser }) => {
    const page = await open(browser, 844, 390)
    const wizard = round(await page.locator('[data-magic-wizard]').boundingBox())
    const hint = round(await page.locator('#magic-intro-hint').boundingBox())
    if (!wizard || !hint) throw new Error('no box')
    results['intro-844x390'] = { wizard, hint }
    expect(wizard.y).toBeGreaterThanOrEqual(15)
    expect(hint.y + hint.height).toBeLessThanOrEqual(390 - 15)
    await page.screenshot({ path: `${OUT}/phone-844x390-intro.png` })
    await page.context().close()
  })

  test.afterAll(() => {
    mkdirSync('test-results', { recursive: true })
    writeFileSync('test-results/mobile-intro-boxes.json', `${JSON.stringify(results, null, 2)}\n`)
    console.log(JSON.stringify(results, null, 1))
  })
}
