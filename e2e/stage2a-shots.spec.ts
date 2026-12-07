/**
 * Stage 2a review shots and numbers: docs/revamp/redesign/stage2a/*.png and numbers.json (draw calls, particles).
 * Skipped unless STAGE2A=1.
 *
 *   npm run build && STAGE2A=1 npx playwright test e2e/stage2a-shots.spec.ts --workers=1
 *
 * Two parts need tools outside the project and are skipped without them:
 * - the Bossku layout-check and shot scripts (BOSSKU_SCRIPTS, default ../Bossku-AI/scripts);
 * - Lighthouse (STAGE2A_LH=1: `npx -y lighthouse@13.7.0`, not a project dependency; CHROME_PATH names Edge).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { test, WITH_INTRO } from './helpers.ts'

test.skip(!process.env.STAGE2A, 'set STAGE2A=1 to capture the stage 2a shots')
test.describe.configure({ mode: 'serial' })

const OUT = 'docs/revamp/redesign/stage2a'
const DESKTOP = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }

interface Hook {
  phase: string
  introOpen: boolean
  introLoading: boolean
  dragon: { state: string; stage: string; target: string; visible: boolean }
  wizard: { visible: boolean }
  calls: number
  extra: number
  frames: number
  particles: number
  alive: number
}
const hook = (page: Page): Promise<Hook> => page.evaluate(() => (window as unknown as { __magic: Hook }).__magic)
const numbers: Record<string, unknown> = {}

async function open(browser: Browser, options: Parameters<Browser['newContext']>[0], url = '/?debug=magic'): Promise<{ context: BrowserContext; page: Page }> {
  mkdirSync(OUT, { recursive: true })
  const context = await browser.newContext(options)
  const page = await context.newPage()
  await page.goto(url)
  await page.evaluate(() => document.fonts.ready)
  return { context, page }
}
const live = async (page: Page): Promise<void> => {
  await expect.poll(async () => (await hook(page)).phase, { timeout: 30_000 }).toBe('live')
}
const rests = async (page: Page, stage: string): Promise<void> => {
  await expect
    .poll(
      async () => {
        const d = (await hook(page)).dragon
        return `${d.stage}|${d.target}|${d.state === 'travel' ? 'moving' : 'still'}`
      },
      { timeout: 25_000 },
    )
    .toBe(`${stage}||still`)
}
/** Samples the hook every frame for `ms` and returns the peaks. */
const peak = (page: Page, ms: number): Promise<{ calls: number; extra: number; alive: number; frames: number }> =>
  page.evaluate(
    (span) =>
      new Promise((done) => {
        const top = { calls: 0, extra: 0, alive: 0, frames: 0 }
        const from = (window as unknown as { __magic: Hook }).__magic.frames
        const end = performance.now() + span
        const tick = (): void => {
          const m = (window as unknown as { __magic: Hook }).__magic
          top.calls = Math.max(top.calls, m.calls)
          top.extra = Math.max(top.extra, m.extra)
          top.alive = Math.max(top.alive, m.alive)
          top.frames = m.frames - from
          if (performance.now() < end) requestAnimationFrame(tick)
          else done(top)
        }
        tick()
      }),
    ms,
  )

test.afterAll(() => {
  // a run of some of the tests keeps the numbers the others wrote earlier
  const file = `${OUT}/numbers.json`
  const before = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>) : {}
  writeFileSync(file, `${JSON.stringify({ ...before, ...numbers }, null, 2)}\n`)
})

test('desktop: intro, summoning, hero, About', async ({ browser }) => {
  test.setTimeout(120_000)
  const { context, page } = await open(browser, { viewport: DESKTOP, storageState: WITH_INTRO })
  await expect.poll(async () => (await hook(page)).phase, { timeout: 30_000 }).toBe('intro')
  await expect(page.getByText('Click to begin the magic.')).toBeVisible()
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${OUT}/desktop-01-intro.png` })
  numbers.desktopIntroWaiting = await peak(page, 800)

  await page.locator('[data-magic-wizard]').click()
  const watching = peak(page, 5200)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${OUT}/desktop-02-summoning-a.png` })
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${OUT}/desktop-02-summoning-b.png` })
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${OUT}/desktop-02-summoning-c.png` })
  numbers.desktopSummoningPeak = await watching
  await live(page)
  await rests(page, 'home')
  await page.waitForTimeout(6000)
  numbers.desktopSteady = await peak(page, 1500)
  await page.screenshot({ path: `${OUT}/desktop-03-hero.png` })

  // the header mid-scroll: a solid white bar, the wizard passes under it (review 2026-12-07)
  await page.locator('#about').evaluate((el) => {
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 330, behavior: 'instant' })
  })
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${OUT}/desktop-07-header-scrolled.png` })

  // the flight to About and back. Where the About anchor lands the motto is below the fold: he takes the perch
  // on the chapter label
  const down = peak(page, 5000)
  await page.locator('#about').evaluate((el) => {
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 96 })
  })
  await rests(page, 'about')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${OUT}/desktop-04-about.png` })
  await page.locator('#about .rules').evaluate((el) => {
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 330 })
  })
  for (const n of [1, 2, 3, 4, 5, 6]) {
    await page.waitForTimeout(260)
    await page.screenshot({ path: `${OUT}/desktop-05-flight-down-${String(n)}.png` })
  }
  numbers.desktopFlightDown = await down
  await rests(page, 'about')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${OUT}/desktop-04-about-rules.png` })
  const up = peak(page, 5000)
  await page.evaluate(() => {
    window.scrollTo({ top: 0 })
  })
  for (const n of [1, 2, 3, 4, 5, 6]) {
    await page.waitForTimeout(260)
    await page.screenshot({ path: `${OUT}/desktop-05-flight-up-${String(n)}.png` })
  }
  numbers.desktopFlightUp = await up
  await rests(page, 'home')
  await context.close()
})

test('phone: hero, first touch, menu', async ({ browser }) => {
  test.setTimeout(120_000)
  const { context, page } = await open(browser, { viewport: PHONE, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${OUT}/phone-01-hero.png` })
  numbers.phoneBeforeTouch = await hook(page).then((m) => ({ phase: m.phase }))

  await page.touchscreen.tap(195, 500)
  const first = peak(page, 6000)
  await live(page)
  await rests(page, 'home')
  numbers.phoneFirstTouchPeak = await first
  await page.screenshot({ path: `${OUT}/phone-02-after-first-touch.png` })
  await page.waitForTimeout(6000)
  numbers.phoneSteady = await peak(page, 1500)

  const down = peak(page, 5000)
  await page.locator('#about .rules').evaluate((el) => {
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 220 })
  })
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${OUT}/phone-04-flight-down.png` })
  numbers.phoneFlightDown = await down
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${OUT}/phone-04-about-perch.png` })
  // where the About anchor lands on a phone: the perch on the chapter label
  await page.locator('#about').evaluate((el) => {
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80, behavior: 'instant' })
  })
  await page.waitForTimeout(3000)
  await page.screenshot({ path: `${OUT}/phone-05-about-anchor.png` })
  await page.evaluate(() => {
    window.scrollTo({ top: 0 })
  })
  await page.waitForTimeout(2500)

  // (owner, 2026-12-07: no phone menu; the bar with its four stickers takes the menu shot's place)
  await page.screenshot({ path: `${OUT}/phone-03-header.png`, clip: { x: 0, y: 0, width: 390, height: 90 } })
  await context.close()
})

test('reduced motion: hero and About are stills', async ({ browser }) => {
  const { context, page } = await open(browser, { viewport: DESKTOP, reducedMotion: 'reduce', storageState: WITH_INTRO })
  await page.waitForTimeout(800)
  expect((await hook(page)).phase).toBe('fallback')
  await expect(page.locator('canvas')).toHaveCount(0)
  await page.screenshot({ path: `${OUT}/reduced-01-hero.png` })
  await page.locator('#about').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${OUT}/reduced-02-about.png` })
  await page.locator('#about .rules').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${OUT}/reduced-03-about-rules.png` })
  await context.close()

  const phone = await open(browser, { viewport: PHONE, hasTouch: true, isMobile: true, deviceScaleFactor: 2, reducedMotion: 'reduce' })
  await phone.page.waitForTimeout(500)
  await phone.page.screenshot({ path: `${OUT}/reduced-04-phone-hero.png` })
  await phone.context.close()
})

test('all sections with the new tokens: full pages, and the header at 1024', async ({ browser }) => {
  // motion reduced, so no scroll reveal hides content in a long screenshot (and the characters are their stills)
  for (const [name, viewport] of [['desktop', DESKTOP], ['phone', PHONE]] as const) {
    const { context, page } = await open(browser, { viewport, reducedMotion: 'reduce', deviceScaleFactor: 1 }, '/')
    await page.evaluate(async () => {
      // every image loaded and decoded before the long screenshot (they are lazy and decode off the main thread)
      const imgs = [...document.images]
      for (const img of imgs) {
        img.loading = 'eager'
        img.decoding = 'sync'
      }
      await Promise.all(imgs.map((img) => img.decode().catch(() => undefined)))
    })
    const shots = await page.locator('#projects [data-project-frame] img').evaluateAll((els) => els.map((el) => (el as HTMLImageElement).naturalWidth))
    expect(shots.length).toBeGreaterThan(0)
    expect(Math.min(...shots), 'every project screenshot is a real, loaded image').toBeGreaterThan(0)
    // each section's chapter label, I to IX, in order (Languages is chapter II since 2026-12-07; the Skills
    // section, once chapter IV, is part of the Knowledge tiles since the same day)
    const chapters = await page.locator('[data-chapter] b').allTextContents()
    expect(chapters).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'])
    // Edge cannot draw one image taller than 16384px (it repeats the top of the page below that line), and the
    // phone page is taller: long pages are saved in parts
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    const PART = 10_000
    if (height <= 16_000) await page.screenshot({ path: `${OUT}/full-${name}.png`, fullPage: true })
    else {
      for (let y = 0, n = 1; y < height; y += PART, n++) {
        const clip = { x: 0, y, width: viewport.width, height: Math.min(PART, height - y) }
        await page.screenshot({ path: `${OUT}/full-${name}-${String(n)}.png`, fullPage: true, clip })
      }
    }
    await context.close()
  }
  const { context, page } = await open(browser, { viewport: { width: 1024, height: 768 } }, '/')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${OUT}/desktop-06-header-1024.png`, clip: { x: 0, y: 0, width: 1024, height: 120 } })
  const header = await page.evaluate(() => {
    const parts = [...document.querySelectorAll('.hd > *')].filter((el) => el.getClientRects().length > 0).map((el) => el.getBoundingClientRect())
    // no two parts of the header overlap, and all of it is on screen
    let overlap = false
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i]
      const b = parts[j]
      if (a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) overlap = true
    }
    return { overlap, right: Math.max(...parts.map((r) => r.right)), width: document.documentElement.clientWidth }
  })
  numbers.header1024 = header
  expect(header.overlap).toBe(false)
  expect(header.right).toBeLessThanOrEqual(header.width)
  await context.close()
})

test('in-between widths: the hero and About at 768 and 1024, no sideways scroll', async ({ browser }) => {
  const widths: Record<string, unknown> = {}
  for (const [name, viewport] of [['768', { width: 768, height: 1024 }], ['1024', { width: 1024, height: 768 }]] as const) {
    const { context, page } = await open(browser, { viewport, hasTouch: name === '768' })
    // the layer starts by itself on desktop and on first touch elsewhere: give it the touch, then time to land
    if (name === '768') await page.touchscreen.tap(380, 500)
    await page.waitForTimeout(4500)
    await page.screenshot({ path: `${OUT}/mid-${name}-hero.png` })
    await page.locator('#about .rules').scrollIntoViewIfNeeded()
    await page.waitForTimeout(3500)
    await page.screenshot({ path: `${OUT}/mid-${name}-about.png` })
    const m = await page.evaluate(() => {
      const right = (selector: string): number => Math.round(document.querySelector(selector)?.getBoundingClientRect().right ?? -1)
      return {
        phase: (window as unknown as { __magic: Hook }).__magic.phase,
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        rulesRight: right('#about .rules-list'),
        letterRight: right('#about .letter'),
      }
    })
    widths[name] = m
    expect(m.sideways, `${name}: no sideways scroll`).toBeLessThanOrEqual(0)
    // the rules keep inside the column the letter sets (at 768 the list once ran into the page gutter)
    expect(m.letterRight).toBeGreaterThan(0)
    expect(m.rulesRight, `${name}: the rules list stays inside the page column`).toBeLessThanOrEqual(m.letterRight)
    await context.close()
  }
  numbers.inBetweenWidths = widths
})

test('keyboard: the focus order runs header, hero, About; the phone menu traps focus and Escape closes it', async ({ browser }) => {
  const { context, page } = await open(browser, { viewport: DESKTOP })
  await live(page)
  await rests(page, 'home')
  const order: string[] = []
  for (let i = 0; i < 22; i++) {
    await page.keyboard.press('Tab')
    order.push(
      await page.evaluate(() => {
        const el = document.activeElement
        if (!el || el === document.body) return 'body'
        const where = el.closest('header') ? 'header' : (el.closest('section[id], footer')?.id ?? el.closest('[role="dialog"], aside')?.tagName.toLowerCase() ?? 'page')
        return `${where}: ${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}`
      }),
    )
  }
  numbers.keyboardOrder = order
  const zone = (entry: string): number => (entry.startsWith('header') ? 1 : entry.startsWith('home') ? 2 : entry.startsWith('page') ? 0 : 3)
  const zones = order.map(zone)
  expect(order[0], 'the skip link comes first').toMatch(/Skip to/)
  expect([...zones].sort((a, b) => a - b), 'header, then hero, then the sections below, never back').toEqual(zones)
  // (nine since 2026-12-07: Languages joined the bar, then Skills left it for the Knowledge tiles, owner decision)
  // (twelve since round 5: the speaker button stands beside the seal, owner decision 2026-12-07)
  // (four since round 6: the nine section links went and the dark mode button came, owner decisions 2026-12-07)
  expect(order.filter((o) => o.startsWith('header')), 'seal, speaker, dark mode, Start a project').toEqual(['header: SH, Safwan Hakim, back to top', 'header: Sound on', 'header: Dark mode', 'header: Start a project'])
  expect(order.filter((o) => o.startsWith('header'))[1], 'the speaker button follows the seal').toBe('header: Sound on')
  expect(order.filter((o) => o.startsWith('home'))).toEqual(['home: Start a project', 'home: View projects', 'home: Pet Frosty'])
  await context.close()

  const phone = await open(browser, { viewport: PHONE, hasTouch: true, isMobile: true })
  // (owner, 2026-12-07: the phone menu and its focus trap are gone; the bar's own tab order is what is left)
  await expect(phone.page.getByRole('button', { name: 'Menu' })).toHaveCount(0)
  const bar: string[] = []
  for (let i = 0; i < 5; i++) {
    await phone.page.keyboard.press('Tab')
    bar.push(await phone.page.evaluate(() => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '').trim()))
  }
  numbers.phoneHeaderOrder = bar
  expect(bar).toEqual(['Skip to content', 'SH, Safwan Hakim, back to top', 'Sound on', 'Dark mode', 'Start a project'])
  await phone.context.close()
})

/**
 * What the layout check still reports, and why each is meant. Everything else fails this test.
 * - The sections stage 2b rebuilds keep their scroll-linked start states: the Experience and Knowledge headers and
 *   the certificate rows slide in from the side, and the project screenshots sit 12% larger inside their clipped
 *   frames (src/motion/sections.ts). The page itself never scrolls sideways.
 * - On a desktop first visit the intro's Skip button stands where the header's "Start a project" is: the intro is
 *   an opaque modal layer and the header under it is inert until the layer leaves.
 */
const MEANT = [
  /^element_overflow: (h2#experience-title|h2#star-map-title|p\.mt-5\.text-lead|img\.size-full\.object-cover)$/,
  /^overlap: a\.stk\.stk-blue \/ button\.stk\.magic-skip$/,
]

test('the follow flight: frames of the scroll down and back up (1440), and two on the phone', async ({ browser }) => {
  test.setTimeout(120_000)
  const { context, page } = await open(browser, { viewport: DESKTOP })
  await live(page)
  await rests(page, 'home')
  await page.mouse.move(720, 450)
  // the owner's scroll: three wheel notches, a shot in the middle of each glide
  let n = 0
  const shot = async (dir: 'down' | 'up'): Promise<void> => {
    for (let i = 0; i < 3; i++) await page.mouse.wheel(0, dir === 'down' ? 300 : -300)
    await page.waitForTimeout(420)
    n++
    const d = (await hook(page)).dragon
    expect(d.visible, `frame ${String(n)}: Frosty is on screen`).toBe(true)
    await page.screenshot({ path: `${OUT}/flight-${String(n).padStart(2, '0')}-${dir}.png` })
    await page.waitForTimeout(500)
  }
  for (let i = 0; i < 4; i++) await shot('down')
  for (let i = 0; i < 4; i++) await shot('up')
  await context.close()

  const phone = await open(browser, { viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  await phone.page.waitForTimeout(500)
  await phone.page.touchscreen.tap(195, 500)
  await live(phone.page)
  await rests(phone.page, 'home')
  // (his landing in the hero is a scene of its own: it finishes before the scroll takes him off)
  await phone.page.waitForTimeout(3000)
  for (const [i, to] of [900, 1900].entries()) {
    await phone.page.evaluate(
      (target) =>
        new Promise<void>((done) => {
          const tick = (): void => {
            if (window.scrollY >= target) {
              done()
              return
            }
            window.scrollBy(0, 14)
            requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }),
      to,
    )
    expect((await hook(phone.page)).dragon.visible, 'phone: Frosty is on screen').toBe(true)
    await phone.page.screenshot({ path: `${OUT}/flight-phone-${String(i + 1).padStart(2, '0')}.png` })
  }
  await phone.context.close()
})

test('owner round: the hero logos, Languages, the graph alone, the topic tiles and the footer, at 1440 and 390', async ({ browser }) => {
  test.setTimeout(180_000)
  for (const [name, options] of [
    ['1440', { viewport: DESKTOP }],
    ['390', { viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ] as const) {
    // reduced motion: every section is in its end state (no scroll reveal half way), stills in place of the 3D
    // characters; the graph is drawn (it only skips its settle-in turn)
    const { context, page } = await open(browser, { ...options, reducedMotion: 'reduce' }, '/')
    // (round 4: the chat hint "Talk with my AI" is up 1.8 s after the page opened, from 640 px: the hero shows it)
    await page.waitForTimeout(2400)
    await page.screenshot({ path: `${OUT}/owner-${name}-hero-logos.png` })
    for (const [shot, selector, block] of [
      ['languages', '#languages', 'center'],
      ['knowledge', '[data-graph-stage]', 'center'],
      // (round 4: without motion the potions stand corked, a still; the popped state is in the round 4 test below)
      ['topics-still', '#group-frontend', 'top'],
      ['footer', 'footer#contact .foot-row', 'end'],
    ] as const) {
      await page.locator(selector).evaluate((el, at) => {
        // the footer row is the end of the page: the page bottom shows it whole, with the name line under it
        if (at === 'end') window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
        // the tiles start under the header, with room above the first heading
        else if (at === 'top') window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 150, behavior: 'instant' })
        else el.scrollIntoView({ block: at, behavior: 'instant' })
      }, block)
      if (shot === 'knowledge') await expect(page.locator('[data-graph-label][data-node]:not([data-node=""])').first()).toBeVisible({ timeout: 20_000 })
      await page.waitForTimeout(shot === 'knowledge' ? 2500 : 700)
      await page.screenshot({ path: `${OUT}/owner-${name}-${shot}.png` })
    }
    await context.close()
  }
})

// Fix round 4 (owner, 2026-12-07): the Skills section is part of the Knowledge tiles, each group's potion pops its
// tiles out when it comes into view (motion on), and the chat hint folds into the round button past the hero.
test('round 4: the potion pop-out mid-burst and settled, and the folded chat button, at 1440 and 390', async ({ browser }) => {
  test.setTimeout(120_000)
  for (const [name, options] of [
    ['1440', { viewport: DESKTOP }],
    ['390', { viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ] as const) {
    const { context, page } = await open(browser, options, '/')
    // the motion layer starts after idle: the groups under the fold are waiting, corked
    await expect(page.locator('#skills [data-potion="corked"]')).toHaveCount(6, { timeout: 20_000 })
    await page.locator('#group-frontend').evaluate((el) => {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 150, behavior: 'instant' })
    })
    await expect(page.locator('#skills [data-potion="bursting"]').first()).toBeVisible({ timeout: 5000 })
    await page.waitForTimeout(name === '1440' ? 620 : 380)
    if (name === '1440') await page.screenshot({ path: `${OUT}/potion-burst-1440.png` })
    await expect(page.locator('#skills [data-potion="bursting"]')).toHaveCount(0, { timeout: 8000 })
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${OUT}/owner-${name}-topics.png` })
    // mid-page: the chat widget is the round button alone
    await page.locator('#projects').evaluate((el) => {
      el.scrollIntoView({ block: 'start', behavior: 'instant' })
    })
    await expect(page.locator('.chat-hint')).toHaveAttribute('data-folded', 'true')
    await page.waitForTimeout(2500)
    await page.screenshot({ path: `${OUT}/owner-${name}-chat-folded.png` })
    await context.close()
  }
})

test('fix round 2: where he rests after a stop in the middle of About, at 1440 and 390', async ({ browser }) => {
  test.setTimeout(120_000)
  const rest: Record<string, unknown> = {}
  for (const [name, options] of [
    ['1440', { viewport: DESKTOP }],
    ['390', { viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ] as const) {
    const { context, page } = await open(browser, options)
    if (name === '390') await page.touchscreen.tap(195, 500)
    await live(page)
    await rests(page, 'home')
    await page.waitForTimeout(3000)
    // a steady scroll to the middle of the letter, where no stage box of About is on screen, then a stop
    const target = await page.locator('#about [data-letter]').evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY + el.getBoundingClientRect().height / 2 - window.innerHeight / 2))
    await page.evaluate(
      (to) =>
        new Promise<void>((done) => {
          const tick = (): void => {
            if (window.scrollY >= to) {
              done()
              return
            }
            window.scrollBy(0, Math.min(14, to - window.scrollY))
            requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }),
      target,
    )
    await expect
      .poll(
        async () => {
          const d = (await hook(page)).dragon
          const ledge = await page.evaluate(() => {
            const r = document.querySelector('[data-rest-ledge="about"]')?.getBoundingClientRect()
            return r !== undefined && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth
          })
          return `${d.stage}|${d.target}|${d.state === 'travel' ? 'moving' : 'still'}|${String(d.visible)}|${ledge ? 'on a rest in view' : 'no rest'}`
        },
        { timeout: 15_000 },
      )
      .toBe('about||still|true|on a rest in view')
    // 5 s after the stop: the page is still and so is he
    await page.waitForTimeout(5200)
    const quiet = await peak(page, 1500)
    rest[name] = { framesIn1500msAfter5s: quiet.frames, visible: (await hook(page)).dragon.visible }
    expect(quiet.frames, `${name}: calm`).toBe(0)
    await page.screenshot({ path: `${OUT}/rest-${name}-about.png` })
    await context.close()
  }
  numbers.restMidAbout = rest
})

test('the Bossku layout-check and shot scripts, at 1440x900 and 390x844', ({ baseURL }) => {
  const dir = process.env.BOSSKU_SCRIPTS ?? '../Bossku-AI/scripts'
  test.skip(!existsSync(`${dir}/layout-check.mjs`), 'the Bossku scripts are not on this machine')
  test.setTimeout(180_000)
  const url = `${baseURL ?? ''}/`
  const run = (args: string[]): { code: number | null; out: string } => {
    const r = spawnSync('node', args, { encoding: 'utf8' })
    return { code: r.status, out: `${r.stdout}${r.stderr}`.trim() }
  }
  interface Finding {
    check: string
    kind: string
    selector: string
    message: string
  }
  const check = (width: string, height: string): { code: number | null; lines: string[]; unmeant: string[]; more: Record<string, number> } => {
    const r = run([`${dir}/layout-check.mjs`, url, '--widths', width, '--height', height, '--json'])
    expect([0, 1], r.out).toContain(r.code)
    const result = (JSON.parse(r.out) as { results: { findings: Finding[]; more: Record<string, number> }[] }).results[0]
    const findings = result?.findings ?? []
    const errors = findings.filter((f) => f.kind === 'error')
    return {
      code: r.code,
      lines: findings.map((f) => `  [${f.kind}] ${f.check}: ${f.selector}: ${f.message}`),
      unmeant: errors.map((f) => `${f.check}: ${f.selector}`).filter((id) => !MEANT.some((m) => m.test(id))),
      more: result?.more ?? {},
    }
  }
  const desktop = check('1440', '900')
  const phone = check('390', '844')
  const shots = run([`${dir}/shot.mjs`, url, `${OUT}/shot`])
  writeFileSync(
    `${OUT}/layout-check.txt`,
    [
      `# layout-check 1440x900 (exit ${String(desktop.code)}; not on the meant list: ${String(desktop.unmeant.length)})`,
      ...desktop.lines,
      `  more, not listed by the script: ${JSON.stringify(desktop.more)}`,
      `# layout-check 390x844 (exit ${String(phone.code)}; not on the meant list: ${String(phone.unmeant.length)})`,
      ...phone.lines,
      `  more, not listed by the script: ${JSON.stringify(phone.more)}`,
      `# shot (exit ${String(shots.code)})`,
      shots.out,
      '',
    ].join('\n'),
  )
  numbers.layoutCheck = { desktop: desktop.code, phone: phone.code, shot: shots.code, desktopUnmeant: desktop.unmeant, phoneUnmeant: phone.unmeant }
  expect(desktop.unmeant, 'desktop: only the meant findings').toEqual([])
  expect(phone.unmeant, 'phone: only the meant findings').toEqual([])
  // the script lists ten findings per check; what it only counts must be of a meant kind
  for (const more of [desktop.more, phone.more]) expect(Object.keys(more).filter((k) => k !== 'element_overflow')).toEqual([])
  expect(shots.code, shots.out).toBe(0)
})

test('round 5: the speaker button in the header (1440) and in the phone menu (390), and Frosty in the middle of his icy breath at 1440 and 390', async ({ browser }) => {
  test.setTimeout(180_000)
  interface Drawn {
    dragon: { x: number; y: number; size: number; visible: boolean; box: { x: number; y: number; w: number; h: number } }
    alive: number
    extra: number
  }
  const drawn = (page: Page): Promise<Drawn> => page.evaluate(() => (window as unknown as { __magic: Drawn }).__magic)
  const still = async (page: Page): Promise<void> => {
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              new Promise<number>((done) => {
                const w = window as unknown as { __magic: Hook }
                const from = w.__magic.frames
                setTimeout(() => {
                  done(w.__magic.frames - from)
                }, 400)
              }),
          ),
        { timeout: 15_000 },
      )
      .toBe(0)
  }
  /** Taps him, then shoots when the frost flame is at its fullest. */
  const breathe = async (page: Page, name: string, phone: boolean): Promise<void> => {
    await still(page)
    const d = (await drawn(page)).dragon
    expect(d.visible, 'he is drawn').toBe(true)
    const top = peak(page, 3500)
    if (phone) await page.touchscreen.tap(d.x, d.y - d.size * 0.35)
    else await page.mouse.click(d.x, d.y - d.size * 0.35)
    await page.waitForFunction((least) => (window as unknown as { __magic: Hook }).__magic.alive >= least, phone ? 10 : 28, { timeout: 6000, polling: 'raf' })
    await page.screenshot({ path: `${OUT}/round5-breath-${name}.png` })
    // (the same moment closer up: him and the room his breath takes)
    const now = (await drawn(page)).dragon
    const room = Math.max(now.box.w, now.box.h, 120) * 1.3
    const view = page.viewportSize() ?? DESKTOP
    const x = Math.max(0, Math.min(view.width - 1, now.box.x + now.box.w / 2 - room))
    const y = Math.max(0, Math.min(view.height - 1, now.box.y + now.box.h / 2 - room * 0.75))
    await page.mouse.click(d.x, d.y - d.size * 0.35, { delay: 0 }).catch(() => undefined)
    await page.waitForFunction((least) => (window as unknown as { __magic: Hook }).__magic.alive >= least, phone ? 10 : 28, { timeout: 8000, polling: 'raf' }).catch(() => undefined)
    await page.screenshot({ path: `${OUT}/round5-breath-${name}-close.png`, clip: { x, y, width: Math.min(room * 2, view.width - x), height: Math.min(room * 1.5, view.height - y) } })
    numbers[`round5Breath${name}`] = await top
    await still(page)
  }

  const desktop = await open(browser, { viewport: DESKTOP })
  await live(desktop.page)
  await rests(desktop.page, 'home')
  await desktop.page.screenshot({ path: `${OUT}/round5-header-1440.png`, clip: { x: 0, y: 0, width: 1440, height: 120 } })
  await desktop.page.locator('header.hd').getByRole('button', { name: 'Sound on', exact: true }).click()
  await desktop.page.mouse.move(720, 500)
  await desktop.page.waitForTimeout(400)
  await desktop.page.screenshot({ path: `${OUT}/round5-header-1440-off.png`, clip: { x: 0, y: 0, width: 1440, height: 120 } })
  await desktop.page.locator('header.hd').getByRole('button', { name: 'Sound off', exact: true }).click()
  await desktop.page.mouse.move(720, 500)
  await breathe(desktop.page, '1440', false)
  await desktop.context.close()

  const phone = await open(browser, { viewport: PHONE, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  // (owner, 2026-12-07: no phone menu; the speaker button is in the bar)
  await expect(phone.page.locator('header.hd').getByRole('button', { name: 'Sound on', exact: true })).toBeVisible()
  await phone.page.screenshot({ path: `${OUT}/round5-header-390.png`, clip: { x: 0, y: 0, width: 390, height: 90 } })
  await live(phone.page)
  await rests(phone.page, 'home')
  await phone.page.evaluate(() => {
    const box = document.querySelector('[data-stage="home"]')?.getBoundingClientRect()
    if (box) window.scrollBy(0, box.bottom - window.innerHeight + 24)
  })
  await rests(phone.page, 'home')
  await expect.poll(async () => (await drawn(phone.page)).dragon.visible, { timeout: 10_000 }).toBe(true)
  await breathe(phone.page, '390', true)
  await phone.context.close()
})

test('Lighthouse, mobile, three runs (the preview server, not nginx)', ({ baseURL }) => {
  test.skip(!process.env.STAGE2A_LH, 'set STAGE2A_LH=1 to run Lighthouse')
  test.setTimeout(600_000)
  const runs: Record<string, number>[] = []
  const failed = new Map<string, Set<string>>()
  for (let i = 0; i < 3; i++) {
    const out = `${OUT}/lh-${String(i)}.json`
    const r = spawnSync(
      'npx',
      ['-y', 'lighthouse@13.7.0', `${baseURL ?? ''}/`, '--chrome-flags=--headless=new', '--output=json', `--output-path=${out}`, '--quiet'],
      { encoding: 'utf8', shell: true },
    )
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(0)
    const lh = JSON.parse(readFileSync(out, 'utf8')) as {
      categories: Record<string, { score: number; auditRefs?: { id: string }[] }>
      audits: Record<string, { numericValue?: number; score?: number | null; details?: { items?: { node?: { snippet?: string } }[] } }>
    }
    // which audits cost points, by category, and on which elements
    for (const [name, category] of Object.entries(lh.categories)) {
      if (name === 'performance') continue
      for (const ref of category.auditRefs ?? []) {
        const audit = lh.audits[ref.id]
        if (typeof audit?.score !== 'number' || audit.score >= 1) continue
        const key = `${name}: ${ref.id}`
        const nodes = failed.get(key) ?? new Set<string>()
        for (const item of audit.details?.items ?? []) if (item.node?.snippet) nodes.add(item.node.snippet.slice(0, 140))
        failed.set(key, nodes)
      }
    }
    const num = (id: string): number => Math.round((lh.audits[id]?.numericValue ?? 0) * 1000) / 1000
    runs.push({
      performance: Math.round((lh.categories.performance?.score ?? 0) * 100),
      accessibility: Math.round((lh.categories.accessibility?.score ?? 0) * 100),
      bestPractices: Math.round((lh.categories['best-practices']?.score ?? 0) * 100),
      seo: Math.round((lh.categories.seo?.score ?? 0) * 100),
      cls: num('cumulative-layout-shift'),
      lcpMs: Math.round(num('largest-contentful-paint')),
      tbtMs: Math.round(num('total-blocking-time')),
      transferKiB: Math.round(num('total-byte-weight') / 1024),
    })
    rmSync(out)
  }
  numbers.lighthouseMobile = runs
  numbers.lighthouseFailedAudits = Object.fromEntries([...failed].map(([key, nodes]) => [key, [...nodes]]))
})
