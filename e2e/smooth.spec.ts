/**
 * Frame times of the page's animations, measured in a real (headed) Edge: the intro at rest, the summoning, a
 * scroll from the top of the page to its end (Frosty's flights between the sections), the knowledge graph
 * settling and two potions opened by hand. Desktop at 1440x900, and a phone at 390x844 with touch and the CPU
 * slowed four times. A second test per screen (fix round 1, 2026-12-08) measures what a visitor meets first, with
 * nothing warmed: a cold load to the intro at rest, then the first untouched scroll (the graph not visited before).
 *
 * Headed only: headless Edge has no GPU here and the 3D layer falls back. So it is skipped unless asked for, and
 * always in CI:
 *
 *   npm run build
 *   SMOOTH=1 npx playwright test e2e/smooth.spec.ts --workers=1
 *   SMOOTH=after ...   (the label goes into the file names: test-results/smooth-after-desktop.json)
 *
 * What is recorded: the time between two requestAnimationFrame callbacks (p50, p95, the longest, and how many
 * were over 50 ms), from the second second of each scenario on (its first second holds the scenario's own start:
 * a chunk that loads, a shader that compiles), and the Long Animation Frames the browser reports, with the script
 * that took the longest in each. The numbers are printed and written to test-results/. The targets are guides for
 * the report (docs/revamp/reports/redesign-mobile-intro-report.md), not assertions: the phone numbers come from an
 * emulated phone, and the machine's own load moves all of them.
 */
import { expect, type Browser, type BrowserContextOptions, type CDPSession, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { test, WITH_INTRO } from './helpers.ts'

const LABEL = process.env.SMOOTH && process.env.SMOOTH !== '1' ? process.env.SMOOTH : 'run'

test.skip(!process.env.SMOOTH || Boolean(process.env.CI), 'a headed measuring run: SMOOTH=1 npx playwright test e2e/smooth.spec.ts --workers=1')
test.use({ headless: false })
test.describe.configure({ mode: 'serial' })

interface Stats {
  scenario: string
  frames: number
  p50: number
  p95: number
  max: number
  over50: number
  /** long animation frames in the same window: how many, the longest (ms), and the script that took the longest in it */
  loaf: number
  loafMax: number
  loafTop: string
  /** every frame over 50 ms: ms after the scenario began, its length, and where the page was scrolled to */
  slow: string[]
  /** every long animation frame: ms after the scenario began, its length and its longest script */
  loafs: string[]
}

interface Recorder {
  /** the frame's time, its distance to the one before, and the scroll position */
  frames: [number, number, number][]
  loafs: { at: number; duration: number; top: string }[]
}

/** Records every frame's distance to the one before it, and the long animation frames, from before the page's own scripts run. */
async function record(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const rec: Recorder = { frames: [], loafs: [] }
    ;(window as unknown as { __smooth: Recorder }).__smooth = rec
    let last = 0
    const tick = (t: number): void => {
      if (last) rec.frames.push([t, t - last, Math.round(window.scrollY)])
      last = t
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    interface Script {
      duration: number
      sourceURL: string
      sourceFunctionName: string
      invoker: string
      forcedStyleAndLayoutDuration: number
    }
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const scripts = [...((entry as unknown as { scripts?: Script[] }).scripts ?? [])].sort((a, b) => b.duration - a.duration)
          const s = scripts[0]
          const top = s
            ? `${String(Math.round(s.duration))}ms ${s.sourceURL.split('/').pop() ?? ''} ${s.sourceFunctionName || s.invoker} (layout ${String(Math.round(s.forcedStyleAndLayoutDuration))}ms)`
            : 'no script (style, layout or paint)'
          rec.loafs.push({ at: entry.startTime, duration: entry.duration, top })
        }
      }).observe({ type: 'long-animation-frame', buffered: true })
    } catch {
      // no Long Animation Frames API: the frame distances alone
    }
  })
}

/** The frames between `start` + `lead` and now. */
const read = (page: Page, scenario: string, start: number, lead: number): Promise<Stats> =>
  page.evaluate(
    ({ name, from, began }) => {
      const rec = (window as unknown as { __smooth: Recorder }).__smooth
      const end = performance.now()
      const seen = rec.frames.filter(([t]) => t >= from && t <= end)
      const gaps = seen.map(([, d]) => d).sort((a, b) => a - b)
      const at = (p: number): number => Math.round((gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * p))] ?? 0) * 10) / 10
      const loafs = rec.loafs.filter((l) => l.at >= from && l.at <= end).sort((a, b) => b.duration - a.duration)
      return {
        scenario: name,
        frames: gaps.length,
        p50: at(0.5),
        p95: at(0.95),
        max: Math.round((gaps[gaps.length - 1] ?? 0) * 10) / 10,
        over50: gaps.filter((d) => d > 50).length,
        loaf: loafs.length,
        loafMax: Math.round(loafs[0]?.duration ?? 0),
        loafTop: loafs[0]?.top ?? '',
        slow: seen.filter(([, d]) => d > 50).map(([t, d, y]) => `+${String(Math.round(t - began))}ms ${String(Math.round(d))}ms y=${String(y)}`),
        loafs: loafs.map((l) => `+${String(Math.round(l.at - began))}ms ${String(Math.round(l.duration))}ms ${l.top}`),
      }
    },
    { name: scenario, from: start + lead, began: start },
  )

/**
 * Runs `act` and reads the frames it produced, from its second second on. With `whole`, a second row counts its
 * first second too (the summoning: on a phone that second is the wizard's jump).
 */
async function measure(page: Page, scenario: string, act: () => Promise<void>, whole = false): Promise<Stats[]> {
  const start = await page.evaluate(() => performance.now())
  await act()
  const rows = [await read(page, scenario, start, 1000)]
  if (whole) rows.push(await read(page, `${scenario}, first second too`, start, 0))
  return rows
}

const phase = (page: Page): Promise<string> => page.evaluate(() => (window as unknown as { __magic: { phase: string } }).__magic.phase)
const atEnd = (page: Page): Promise<boolean> => page.evaluate(() => Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 4)

/** A scroll from where the page is to its end: a thumb's touch scroll on a phone, the mouse wheel on a desktop. */
async function scrollToEnd(page: Page, cdp: CDPSession, phone: boolean, width: number, height: number): Promise<void> {
  if (phone) {
    // a real touch scroll on the compositor, a screen at a time, as a thumb does
    for (let i = 0; i < 60 && !(await atEnd(page)); i++) {
      await cdp.send('Input.synthesizeScrollGesture', { x: width / 2, y: height * 0.7, yDistance: -Math.round(height * 0.55), speed: 900, gestureSourceType: 'touch' })
      await page.waitForTimeout(120)
    }
  } else {
    await page.mouse.move(width / 2, height / 2)
    for (let i = 0; i < 400 && !(await atEnd(page)); i++) {
      await page.mouse.wheel(0, 100)
      await page.waitForTimeout(80)
    }
  }
}

/** Prints the rows and writes them to test-results/smooth-<label>-<profile><suffix>.json. */
function report(profile: Profile, suffix: string, tier: { tier: string; canvas: string }, out: Stats[]): void {
  console.log(`\n${LABEL} / ${profile.name}${suffix} (cpu x${String(profile.cpu)}, tier ${tier.tier}, canvas ${tier.canvas})`)
  console.table(out.map(({ loafTop, slow, loafs, ...row }) => ({ ...row, loafTop: loafTop.slice(0, 60), slow: slow.length, loafs: loafs.length })))
  for (const row of out) {
    if (row.slow.length) console.log(`  ${row.scenario}: frames over 50 ms: ${row.slow.join('; ')}`)
    if (row.loafs.length) console.log(`  ${row.scenario}: long animation frames: ${row.loafs.slice(0, 6).join('; ')}`)
  }
  mkdirSync('test-results', { recursive: true })
  writeFileSync(`test-results/smooth-${LABEL}-${profile.name}${suffix}.json`, `${JSON.stringify({ label: LABEL, profile: profile.name, cpu: profile.cpu, tier: tier.tier, canvas: tier.canvas, scenarios: out }, null, 2)}\n`)
}

interface Profile {
  name: 'desktop' | 'phone'
  context: BrowserContextOptions
  /** how much slower the CPU is made (Emulation.setCPUThrottlingRate) */
  cpu: number
}

const PROFILES: Profile[] = [
  { name: 'desktop', context: { viewport: { width: 1440, height: 900 } }, cpu: 1 },
  { name: 'phone', context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }, cpu: 4 },
]

async function open(browser: Browser, profile: Profile): Promise<{ page: Page; cdp: CDPSession; close: () => Promise<void> }> {
  const context = await browser.newContext({ ...profile.context, storageState: WITH_INTRO })
  const page = await context.newPage()
  await record(page)
  const cdp = await context.newCDPSession(page)
  if (profile.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu })
  return { page, cdp, close: () => context.close() }
}

for (const profile of PROFILES) {
  test(`frame times, ${profile.name}`, async ({ browser }) => {
    test.setTimeout(240_000)
    const { page, cdp, close } = await open(browser, profile)
    const phone = profile.name === 'phone'
    const { width, height } = profile.context.viewport ?? { width: 1440, height: 900 }
    const press = (x: number, y: number): Promise<void> => (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
    const out: Stats[] = []

    await page.goto('/?debug=magic')
    await expect(page.locator('html')).toHaveAttribute('data-intro', /shown|none/)
    const hint = page.getByText('Click to begin the magic.')
    if ((await page.locator('html').getAttribute('data-intro')) !== 'shown') {
      // a build whose phones have no intro on a load: the visitor's first touch starts the layer, Replay shows the intro
      await press(width / 2, height / 2)
      await expect.poll(() => phase(page), { timeout: 60_000 }).toBe('live')
      const replay = page.getByRole('button', { name: 'Replay the magic' })
      await replay.scrollIntoViewIfNeeded()
      await replay.click()
    }
    await expect(hint).toBeVisible({ timeout: 60_000 })

    out.push(...(await measure(page, 'intro at rest', () => page.waitForTimeout(4500))))

    out.push(
      ...(await measure(page, 'summoning', async () => {
        const box = await page.locator('[data-magic-wizard]').boundingBox()
        if (!box) throw new Error('no wizard button')
        await press(box.x + box.width / 2, box.y + box.height / 2)
        await expect.poll(() => phase(page), { timeout: 30_000 }).toBe('live')
        await page.waitForTimeout(1500)
      }, true)),
    )

    out.push(
      ...(await measure(page, 'graph settling', async () => {
        await page.evaluate(() => {
          const el = document.getElementById('star-map')
          if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80, behavior: 'instant' })
        })
        await page.waitForTimeout(6000)
      })),
    )

    await page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: 'instant' })
    })
    await page.waitForTimeout(2500)

    out.push(
      ...(await measure(page, 'scroll, top to end', async () => {
        await scrollToEnd(page, cdp, phone, width, height)
        await page.waitForTimeout(1500)
      })),
    )

    out.push(
      ...(await measure(page, 'two potions', async () => {
        const potions = page.locator('#skills [data-potion-shake]')
        for (const i of [0, 1]) {
          const potion = potions.nth(i)
          await potion.evaluate((el) => {
            el.scrollIntoView({ block: 'center', behavior: 'instant' })
          })
          await page.waitForTimeout(i === 0 ? 1200 : 300)
          await potion.click()
          await page.waitForTimeout(2200)
        }
      })),
    )

    const tier = await page.evaluate(() => (window as unknown as { __magic: { tier: string; canvas: string } }).__magic)
    report(profile, '', tier, out)
    // the run is a measurement; what it must show is that the 3D layer really ran (a real GPU, not the fallback)
    expect(tier.canvas, 'the 3D layer ran').toBe('ready')
    await close()
  })

  /*
   * Fix round 1 (2026-12-08): what a visitor meets first, with nothing warmed by an earlier scenario. A cold load
   * (a new context: empty cache, the CPU already slowed on the phone) from navigation to the intro waiting, then 3 s
   * of it at rest; then Skip, and the first scroll of the page from the top to its end, untouched: the graph has
   * not been visited, so its first draw falls inside this scroll.
   */
  test(`frame times, ${profile.name}, cold load and first untouched scroll`, async ({ browser }) => {
    test.setTimeout(240_000)
    const { page, cdp, close } = await open(browser, profile)
    const phone = profile.name === 'phone'
    const { width, height } = profile.context.viewport ?? { width: 1440, height: 900 }
    const out: Stats[] = []

    await page.goto('/?debug=magic')
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'shown')
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 60_000 })
    const ready = await page.evaluate(() => Math.round(performance.now()))
    await page.waitForTimeout(3000)
    // from navigation (time 0) on, the first second included: that second is the load
    const cold = await read(page, 'cold load to the intro at rest', 0, 0)
    cold.scenario = `cold load to the intro at rest (waiting at ${String(ready)} ms)`
    out.push(cold)

    const skip = page.getByRole('button', { name: 'Skip intro' })
    if (phone) await skip.tap()
    else await skip.click()
    await expect.poll(() => phase(page), { timeout: 30_000 }).toBe('live')
    await page.waitForTimeout(2500)

    out.push(
      ...(await measure(
        page,
        'first scroll, top to end, untouched',
        async () => {
          await scrollToEnd(page, cdp, phone, width, height)
          await page.waitForTimeout(1500)
        },
        true,
      )),
    )

    const tier = await page.evaluate(() => (window as unknown as { __magic: { tier: string; canvas: string } }).__magic)
    report(profile, '-cold', tier, out)
    expect(tier.canvas, 'the 3D layer ran').toBe('ready')
    await close()
  })
}
