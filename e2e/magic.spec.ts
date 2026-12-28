/**
 * The magic layer on the production build in Edge (MASTER_BRIEF section 27 scenarios): the first-visit intro,
 * the summoning, skip, returning visitors and Replay, the persistent dragon's scroll choreography (slow, rapid,
 * reverse, skipped sections, nav jumps), resize and orientation, blink, yawn, sleep and wake, the graph never
 * covered, the keyboard path, reduced motion, no WebGL, asset failure, slow network, contact links and overflow.
 *
 * State comes from the read-only test hook window.__magic (only behind ?debug=magic, src/magic/MagicHost.tsx).
 *
 * Redesign stage 2a (2026-12-06) changed three behaviours these specs follow:
 * - the wizard stays in the hero after the intro and on every visit (one wizard, reused by Replay);
 * - reduced motion means stills: phase 'fallback', nothing 3D loads (also when it is turned on mid-visit);
 * - the hero and About are perches (a sticker Frosty lands on): he flies to a perch once it is on screen.
 * Review round (2026-12-07): About has two perches (its chapter label, on screen when the anchor lands, and its
 * motto), so a jump to About never leaves him off screen.
 * Fix round 2 (2026-12-07): with no box in view on a still page he sits on a rest, a free spot in view that
 * covers no text ([data-rest-ledge], an invisible box the director puts there); the canvas then goes calm.
 */
import { expect, type Browser, type BrowserType, type Page } from '@playwright/test'
import { axExposed, countBoneTextures, countGpuFrees, disableWebGL, readAudio, readBones, readFreed, readGhosts, readSound, slowFrames, spyAudio, test, throttleFrames, watchGhosts, WITH_INTRO } from './helpers.ts'

interface Box {
  x: number
  y: number
  w: number
  h: number
}
interface MagicHook {
  phase: string
  introOpen: boolean
  introLoading: boolean
  dragon: { state: string; clip: string; stage: string; target: string; cruising: boolean; x: number; y: number; size: number; visible: boolean; box: Box; meshBox: Box; nose: { x: number; y: number }; counts: Record<string, number> }
  wizard: { clip: string; visible: boolean; box: Box; instances: number }
  frames: number
  particles: number
}

const URL_DEBUG = '/?debug=magic'

const hook = (page: Page): Promise<MagicHook> => page.evaluate(() => (window as unknown as { __magic: MagicHook }).__magic)
const phase = async (page: Page): Promise<string> => (await hook(page)).phase
const count = async (page: Page, name: string): Promise<number> => (await hook(page)).dragon.counts[name] ?? 0

async function waitLive(page: Page, timeout = 25_000): Promise<void> {
  await expect.poll(() => phase(page), { timeout, message: 'magic layer goes live' }).toBe('live')
}

/** The dragon rests at `stage`: arrived (no target) and its own activity finished. */
async function settledAt(page: Page, stage: string, timeout = 20_000): Promise<void> {
  await expect
    .poll(
      async () => {
        const d = (await hook(page)).dragon
        return `${d.stage}|${d.target}|${d.state === 'travel' ? 'moving' : 'still'}`
      },
      { timeout, message: `dragon rests at ${stage}` },
    )
    .toBe(`${stage}||still`)
}

/**
 * Where the dragon is drawn, checked with its rendered box (the posed bones projected this frame, window.__magic
 * dragon.box), not the stage anchor:
 * - drawn: the whole box is inside the viewport and below the sticky header (never cut by an edge), it touches
 *   no visible text on the page, and its feet are inside the stage box of the stage it rests at;
 * - not drawn (docked while its box would not fit): fine, `visible` says which.
 */
async function insideStage(page: Page): Promise<{ ok: boolean; visible: boolean; detail: string }> {
  return page.evaluate(async () => {
    // read after the next drawn frame, so the rendered box and the layout are from the same frame
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    const d = (window as unknown as { __magic: MagicHook }).__magic.dragon
    if (!d.visible) return { ok: true, visible: false, detail: `${d.stage} hidden` }
    const b = d.box
    const t = 1
    const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
    const inView = b.w > 0 && b.x >= -t && b.y >= header - t && b.x + b.w <= window.innerWidth + t && b.y + b.h <= window.innerHeight + t
    // a section may offer more than one perch box (About: its chapter label and its motto): the feet are in one,
    // or in the rest it holds for that section when none of them is in view
    const stages = [...document.querySelectorAll(`[data-stage="${d.stage}"], [data-rest-ledge="${d.stage}"]`)].map((el) => el.getBoundingClientRect())
    // (while it travels it is between stages: only the drawn box rules apply)
    const feet = d.target !== '' || d.cruising || stages.some((stage) => d.x >= stage.left - 2 && d.x <= stage.right + 2 && d.y <= stage.bottom + 2 && d.y >= stage.top - 2)
    // every visible text run on the page (sr-only and aria-hidden content excluded)
    const overText: string[] = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent?.trim()
      const el = n.parentElement
      if (!text || !el || el.closest('[aria-hidden="true"], .sr-only, script, style, [role="dialog"]')) continue
      // not rendered: display none, visibility hidden, or a closed <details> body (content-visibility hidden; its
      // text still reports layout rects)
      if (!el.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })) continue
      // effective opacity (scroll choreography start states hide whole blocks through an ancestor)
      let alpha = 1
      for (let a: Element | null = el; a; a = a.parentElement) alpha *= Number(getComputedStyle(a).opacity)
      if (alpha < 0.05) continue
      const range = document.createRange()
      range.selectNodeContents(n)
      for (const r of range.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue
        if (r.left < b.x + b.w && r.right > b.x && r.top < b.y + b.h && r.bottom > b.y) overText.push(text.slice(0, 30))
      }
    }
    // flying along with the scroll (the cruise, owner 2026-12-07) it is in the air beside the page, where its lane
    // may pass over text: whole, on screen and under the header is the rule there. At rest it never touches text.
    const ok = inView && feet && (d.cruising || overText.length === 0)
    const r = (v: number): string => String(Math.round(v))
    return {
      ok,
      visible: true,
      detail: `${d.stage} box ${r(b.x)},${r(b.y)} ${r(b.w)}x${r(b.h)} viewport ${r(window.innerWidth)}x${r(window.innerHeight)} header ${r(header)} inView ${String(inView)} feet ${String(feet)} over [${overText.join(' | ')}]`,
    }
  })
}

/** A stage's dragon is drawn and placed right (after `settledAt`): it fades in once its box fits. */
async function shownAt(page: Page): Promise<void> {
  await expect
    .poll(async () => {
      const p = await insideStage(page)
      return p.visible && p.ok ? 'ok' : p.detail
    }, { timeout: 5000 })
    .toBe('ok')
}

const scrollToSection = (page: Page, id: string): Promise<void> =>
  page.evaluate((target) => {
    const el = document.getElementById(target)
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80, behavior: 'instant' })
  }, id)

/**
 * Scrolls a section's perch (the sticker Frosty lands on, its [data-stage] box) to the middle of the screen. He
 * sets off for a perch only once the whole of it is on screen (src/magic/ScrollDirector.ts), so the top of a tall
 * section is not enough. A section's main perch: About's is the motto (its spare one is on the chapter label).
 */
const scrollToPerch = (page: Page, id: string): Promise<void> =>
  page.evaluate((target) => {
    const r = document.querySelector(`[data-stage="${target}"]:not([data-perch="spare"])`)?.getBoundingClientRect()
    if (r) window.scrollTo({ top: r.top + window.scrollY - (window.innerHeight - r.height) / 2, behavior: 'instant' })
  }, id)

/** The page has stopped scrolling (an anchor glide has landed). */
const scrollSettled = async (page: Page): Promise<void> => {
  let last = -1
  await expect
    .poll(
      async () => {
        const y = await page.evaluate(() => Math.round(window.scrollY))
        const same = y === last
        last = y
        return same
      },
      { timeout: 8000, intervals: [250] },
    )
    .toBe(true)
}

/** A still render (the wizard's or Frosty's) is on the page and shown. */
const stillShown = async (page: Page, selector: string): Promise<void> => {
  const img = page.locator(selector)
  await expect(img).toBeVisible()
  await expect.poll(() => img.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
}

/** Phones load the 3D layer on the first scroll, touch or key press (src/magic/MagicHost.tsx): a small real scroll. */
const firstTouch = async (page: Page): Promise<void> => {
  // the listener attaches after hydration: scroll again until the layer has started
  await expect(async () => {
    await page.evaluate(() => window.scrollBy(0, 40))
    await page.waitForTimeout(150)
    await page.evaluate(() => window.scrollTo(0, 0))
    expect(await phase(page)).not.toBe('off')
  }).toPass({ timeout: 15_000 })
}

/** The intro layer's logos and stars that can be seen (owner, 2026-12-07: none before the click, then they burst out). */
const seenWords = (page: Page): Promise<number> =>
  page.evaluate(() => [...document.querySelectorAll('.magic-intro-bg [data-hero-word]')].filter((el) => getComputedStyle(el).display !== 'none' && Number(getComputedStyle(el).opacity) > 0.01).length)

const intersects = (a: Box, b: { x: number; y: number; width: number; height: number }): boolean =>
  a.w > 0 && a.x < b.x + b.width && a.x + a.w > b.x && a.y < b.y + b.height && a.y + a.h > b.y

test.describe('first visit: the intro', () => {
  test.use({ storageState: WITH_INTRO, viewport: { width: 1440, height: 900 } })

  test('shows the wizard on a white layer, idle and alive, over a page that is already rendered', async ({ page }) => {
    await page.goto(URL_DEBUG)
    const dialog = page.getByRole('dialog', { name: /wizard summons Frosty/ })
    await expect(dialog).toBeVisible()
    // the page underneath is real, prerendered content; the layer is a modal dialog while it is open
    expect(await page.locator('h1').first().textContent()).toMatch(/Safwan Hakim/)
    expect(await dialog.getAttribute('aria-modal')).toBe('true')
    const skip = page.getByRole('button', { name: 'Skip intro' })
    await expect(skip).toBeVisible()
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    expect(await phase(page)).toBe('intro')
    // only the wizard, the label and Skip before the click (owner, 2026-12-07): no logo or star of the hero's stack
    expect(await page.locator('.magic-intro-bg [data-hero-word]').count(), 'the copy is there, waiting').toBeGreaterThan(0)
    expect(await seenWords(page), 'none of it seen').toBe(0)
    // idle life: within a few seconds the wizard does something besides standing (reading, a tilt, a look)
    const clips = new Set<string>()
    await expect
      .poll(
        async () => {
          const w = (await hook(page)).wizard
          if (w.visible) clips.add(w.clip)
          return [...clips].some((c) => c !== 'Idle')
        },
        { timeout: 15_000, intervals: [250] },
      )
      .toBe(true)
  })

  test('keyboard focus stays in the intro: Tab and Shift+Tab cycle Skip and the wizard; closing returns focus', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    const where = () =>
      page.evaluate(() => {
        const el = document.activeElement
        if (!el || el === document.body) return 'body'
        if (!el.closest('[role="dialog"]')) return `outside:${el.tagName.toLowerCase()}:${(el.textContent ?? '').trim().slice(0, 20)}`
        if (el.hasAttribute('data-magic-wizard')) return 'wizard'
        return (el.textContent ?? '').trim() === 'Skip intro' ? 'skip' : `dialog:${el.tagName.toLowerCase()}`
      })
    const forward: string[] = []
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab')
      forward.push(await where())
    }
    expect(forward).toEqual(['skip', 'wizard', 'skip', 'wizard', 'skip', 'wizard'])
    const back: string[] = []
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Shift+Tab')
      back.push(await where())
    }
    expect(back).toEqual(['skip', 'wizard', 'skip', 'wizard'])
    // closing hands focus back to the page (its first stop, the skip link: round 7), not to nothing
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  })

  test('clicking the wizard plays the summoning, which ends with the dragon landed in the hero', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    expect(await seenWords(page)).toBe(0)
    await page.locator('[data-magic-wizard]').click()
    await expect.poll(() => phase(page)).toBe('summoning')
    // on the cast the logos burst out of the staff's orb (each one's way from it is written as the cast begins)
    await expect(page.locator('.magic-intro-bg.is-cast')).toHaveCount(1, { timeout: 8000 })
    const ways = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.magic-intro-bg [data-hero-word]')].filter((el) => getComputedStyle(el).display !== 'none').map((el) => el.style.getPropertyValue('--ox')))
    expect(ways.length).toBeGreaterThan(8)
    expect(ways.every((w) => /^-?\d+px$/.test(w)), 'every logo flies from the orb').toBe(true)
    expect(await page.evaluate(() => (window as unknown as { __magic: MagicHook & { wizard: { orb: unknown } } }).__magic.wizard.orb)).not.toBeNull()
    await expect.poll(() => seenWords(page)).toBeGreaterThan(8)
    // the staff casts and the dragon rises, flying
    await expect.poll(async () => (await hook(page)).dragon.counts.TakeOff ?? 0, { timeout: 8000 }).toBeGreaterThan(0)
    await waitLive(page, 15_000)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await settledAt(page, 'home')
    const d = (await hook(page)).dragon
    expect(d.counts.Land ?? 0).toBeGreaterThan(0)
    expect(['SitIdle', 'Idle', 'StandToSit']).toContain(d.clip)
    await shownAt(page)
    // nothing remembers that it played (owner, 2026-12-07: the intro is on every load)
    expect(await page.evaluate(() => localStorage.getItem('magic:intro-seen'))).toBeNull()
    expect(await page.evaluate(() => document.documentElement.className)).not.toMatch(/magic-intro/)
    // the wizard stays where he stood: he is part of the hero (one wizard, never a second)
    const w = (await hook(page)).wizard
    expect(w.visible).toBe(true)
    expect(w.instances).toBe(1)
  })

  test('the keyboard starts it too: Enter on the focused intro, or Space on the wizard button', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    // focus moved into the layer when it opened
    expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('dialog')
    await page.keyboard.press('Enter')
    await expect.poll(() => phase(page)).toBe('summoning')
  })

  test('Space on the wizard button begins the summoning', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    await page.locator('[data-magic-wizard]').focus()
    await page.keyboard.press('Space')
    await expect.poll(() => phase(page)).toBe('summoning')
  })

  test('Skip works while it loads, while the wizard waits, mid-summoning (a click anywhere) and with Escape', async ({ page }) => {
    // 1. while loading: the button is there at once
    await page.goto(URL_DEBUG)
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') ?? null)).toBeNull()
    await waitLive(page)
    await settledAt(page, 'home')

    // 2. while the wizard waits: Escape
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await waitLive(page)

    // 3. mid-summoning: one click anywhere jumps to the end state
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    await page.locator('[data-magic-wizard]').click()
    await expect.poll(() => phase(page)).toBe('summoning')
    await page.waitForTimeout(1800)
    await page.mouse.click(200, 450)
    await expect.poll(() => phase(page), { timeout: 2000 }).toBe('live')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await settledAt(page, 'home', 5000)
  })
})

test.describe('after the intro is skipped', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('the dragon lands in the hero; "Replay the magic" brings the intro back', async ({ page }) => {
    // the suite's page.goto leaves the intro with the wheel (e2e/helpers.ts), as a visitor in a hurry does
    await page.goto(URL_DEBUG)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await waitLive(page)
    await settledAt(page, 'home')
    await shownAt(page)
    // the static image gave way to the 3D dragon (it fades out: read once the fade is over; a single read caught
    // it at 0.01 on main as well, 2026-12-07)
    await expect.poll(() => page.locator('[data-stage="home"] > img').evaluate((el) => getComputedStyle(el).opacity)).toBe('0')

    const replay = page.getByRole('button', { name: 'Replay the magic' })
    await replay.scrollIntoViewIfNeeded()
    await replay.click()
    await expect(page.getByRole('dialog', { name: /wizard summons Frosty/ })).toBeVisible()
    await expect.poll(() => phase(page), { timeout: 15_000 }).toBe('intro')
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await waitLive(page)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})

test.describe('the intro on every load (owner, 2026-12-07)', () => {
  test.use({ storageState: WITH_INTRO, viewport: { width: 1440, height: 900 } })

  const introOpen = async (page: Page): Promise<void> => {
    await expect(page.getByRole('dialog', { name: /wizard summons Frosty/ })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'shown')
    expect(await page.evaluate(() => Math.round(window.scrollY)), 'the page stands at the top under the intro').toBe(0)
  }

  test('a second load in the same context shows the intro again, and a refresh too; nothing is stored about it', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await introOpen(page)
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await waitLive(page)
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /intro/i.test(k)))).toEqual([])

    // the same visitor, the same storage: a new load
    await page.goto(URL_DEBUG)
    await introOpen(page)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    // watched to the end this time, then a refresh
    await page.locator('[data-magic-wizard]').click()
    await waitLive(page, 15_000)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.reload()
    await introOpen(page)
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /intro/i.test(k)))).toEqual([])
  })

  test('the flag an earlier version stored is deleted on load and does not hold the intro back', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      storageState: { cookies: [], origins: [{ origin: new URL(baseURL ?? '').origin, localStorage: [{ name: 'magic:intro-seen', value: '1' }] }] },
    })
    const page = await ctx.newPage()
    // (this context is not WITH_INTRO, so the suite has left the intro by now; the page's decision stays on <html>)
    await page.goto(URL_DEBUG)
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'shown')
    expect(await page.evaluate(() => localStorage.getItem('magic:intro-seen'))).toBeNull()
    // and with the flag gone the next load opens it too
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'shown')
    await ctx.close()
  })

  test('a refresh after scrolling to Contact starts at the top, with the intro', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await introOpen(page)
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await waitLive(page)
    await page.evaluate(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
    })
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(3000)
    await settledAt(page, 'contact', 20_000)
    await page.reload()
    await introOpen(page)
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await waitLive(page)
    await settledAt(page, 'home')
    expect(await page.evaluate(() => Math.round(window.scrollY)), 'still at the top once the intro is gone').toBe(0)
    // (round 7: the top is held only while the page loads; then the browser has its scroll restoration back)
    await expect.poll(() => page.evaluate(() => history.scrollRestoration), { message: 'handed back to the browser once the load is over' }).toBe('auto')
  })

  /**
   * Round 7 (coordinator, 2026-12-07): the intro and the start at the top belong to a fresh load and a refresh
   * (navigation type navigate or reload, no hash). Back and Forward, a hash deep link, a phone, reduced motion,
   * Save-Data and no WebGL keep the browser's own scroll restoration and show no intro.
   */
  test('Back from a topic page: no intro, and the page stands where it was left (Projects); a refresh there shows the intro at the top again', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await introOpen(page)
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await waitLive(page)
    await scrollToSection(page, 'projects')
    await scrollSettled(page)
    const left = await page.evaluate(() => Math.round(window.scrollY))
    expect(left, 'down the page, at Projects').toBeGreaterThan(1000)
    await page.goto('/knowledge/laravel/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/\?debug=magic$/)
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'none')
    for (let i = 0; i < 5; i++) {
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.waitForTimeout(300)
    }
    expect(await page.evaluate(() => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).type), 'a real load, not the back/forward cache').toBe('back_forward')
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY)), { message: 'the scroll position is restored' }).toBe(left)
    expect(await page.evaluate(() => history.scrollRestoration)).toBe('auto')
    await waitLive(page)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await page.evaluate(() => Math.round(window.scrollY)), 'and the layer going live does not move the page').toBe(left)
    // Forward and Back once more: still no intro
    await page.goForward()
    await expect(page).toHaveURL(/\/knowledge\/laravel\/$/)
    await page.goBack()
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'none')
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(left)
    // a refresh is a load: the intro, at the top
    await page.reload()
    await introOpen(page)
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await waitLive(page)
    expect(await page.evaluate(() => Math.round(window.scrollY)), 'still at the top once the intro is gone').toBe(0)
  })

  // (until 2026-12-07 a phone was in this list too: phones had no intro. Now they follow the desktop rule, below)
  for (const who of ['reduced motion', 'no WebGL', 'a phone at 390 with reduced motion'] as const) {
    test(`${who}: a refresh down the page shows no intro and the browser puts the scroll position back`, async ({ browser }) => {
      const ctx = await browser.newContext({
        storageState: WITH_INTRO,
        ...(who.startsWith('a phone') ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } }),
        ...(who.includes('reduced motion') ? { reducedMotion: 'reduce' as const } : {}),
      })
      const page = await ctx.newPage()
      if (who === 'no WebGL') await disableWebGL(page)
      await page.goto(URL_DEBUG)
      await expect(page.locator('html')).toHaveAttribute('data-intro', 'none')
      expect(await page.evaluate(() => history.scrollRestoration), 'left to the browser').toBe('auto')
      await page.evaluate(() => {
        window.scrollTo({ top: 1500, behavior: 'instant' })
      })
      await scrollSettled(page)
      const left = await page.evaluate(() => Math.round(window.scrollY))
      expect(left).toBeGreaterThan(1000)
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('data-intro', 'none')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect.poll(() => page.evaluate(() => Math.round(window.scrollY)), { message: 'the scroll position is restored' }).toBe(left)
      expect(await page.evaluate(() => history.scrollRestoration)).toBe('auto')
      await ctx.close()
    })
  }

  test('#home and #main are the top itself: a refresh after the seal or "Back to top" (/#home) still shows the intro', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await introOpen(page)
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await waitLive(page)
    await page.evaluate(() => {
      window.scrollTo({ top: 2400, behavior: 'instant' })
    })
    await page.getByRole('link', { name: 'SH, Safwan Hakim, back to top', exact: true }).click()
    await expect(page).toHaveURL(/#home$/)
    await page.reload()
    await introOpen(page)
    // the skip link's target, the same way (a new hash on the same page is not a load, so: set it, then refresh)
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await page.evaluate(() => {
      history.replaceState(null, '', '#main')
    })
    await page.reload()
    await introOpen(page)
  })

  // (the Knowledge section's anchor is #star-map, kept from the previous site; there never was a #knowledge)
  for (const id of ['about', 'star-map', 'skills', 'contact']) {
    test(`/#${id} skips the intro and lands on that section`, async ({ page }) => {
      await page.goto(`/?debug=magic#${id}`)
      await expect(page.locator('html')).toHaveAttribute('data-intro', 'none')
      expect(await page.evaluate(() => history.scrollRestoration), 'a deep link: left to the browser').toBe('auto')
      for (let i = 0; i < 5; i++) {
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await page.waitForTimeout(300)
      }
      await scrollSettled(page)
      const top = await page.locator(`#${id}`).evaluate((el) => Math.round(el.getBoundingClientRect().top))
      // under the header's clearance (scroll-margin-top), or the page end for the last section
      const atEnd = await page.evaluate(() => Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 2)
      expect(atEnd || (top >= 0 && top <= 160), `#${id} top at ${top}`).toBe(true)
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300)
      await waitLive(page)
      await expect(page.getByRole('dialog')).toHaveCount(0)
    })
  }

  // owner, 2026-12-07: phones and tablets get the intro on every fresh load and refresh, the same rule as desktop
  for (const device of [
    { name: 'a phone at 390', viewport: { width: 390, height: 844 } },
    { name: 'a touch tablet at 768', viewport: { width: 768, height: 1024 } },
  ]) {
    test(`${device.name}: the intro on the first load and on a refresh down the page (at the top); Back and /#about show none`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: device.viewport, isMobile: true, hasTouch: true, storageState: WITH_INTRO })
      const page = await ctx.newPage()
      await page.goto(URL_DEBUG)
      await introOpen(page)
      await page.getByRole('button', { name: 'Skip intro' }).tap()
      await waitLive(page)
      await page.evaluate(() => {
        window.scrollTo({ top: 2400, behavior: 'instant' })
      })
      await scrollSettled(page)
      expect(await page.evaluate(() => Math.round(window.scrollY))).toBeGreaterThan(1000)
      await page.reload()
      await introOpen(page)
      await page.getByRole('button', { name: 'Skip intro' }).tap()
      await waitLive(page)
      expect(await page.evaluate(() => Math.round(window.scrollY)), 'still at the top once the intro is gone').toBe(0)
      await expect.poll(() => page.evaluate(() => history.scrollRestoration)).toBe('auto')
      // to a topic page and Back: no intro
      await page.goto('/knowledge/laravel/')
      await page.goBack()
      await expect(page.locator('html')).toHaveAttribute('data-intro', 'none')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      // a deep link: no intro
      await page.goto('/?debug=magic#about')
      await expect(page.locator('html')).toHaveAttribute('data-intro', 'none')
      for (let i = 0; i < 4; i++) {
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await page.waitForTimeout(250)
      }
      await ctx.close()
    })
  }
})

test.describe('the persistent dragon on desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('slow scrolling: it moves stage to stage with no jump between frames and ends at the right stage', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await page.evaluate(() => {
      const w = window as unknown as { __samples: { x: number; y: number; v: boolean }[]; __magic: MagicHook }
      w.__samples = []
      const tick = (): void => {
        const d = w.__magic.dragon
        w.__samples.push({ x: d.x, y: d.y, v: d.visible })
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    await page.mouse.move(720, 450)
    const target = await page.locator('#experience').evaluate((el) => el.getBoundingClientRect().top + window.scrollY - 120)
    while ((await page.evaluate(() => window.scrollY)) < target) {
      await page.mouse.wheel(0, 90)
      await page.waitForTimeout(110)
    }
    await settledAt(page, 'experience')
    const steps = await page.evaluate(() => {
      const s = (window as unknown as { __samples: { x: number; y: number; v: boolean }[] }).__samples
      let max = 0
      for (let i = 1; i < s.length; i++) {
        const a = s[i - 1]
        const b = s[i]
        if (a && b && a.v && b.v) max = Math.max(max, Math.hypot(b.x - a.x, b.y - a.y))
      }
      return { max, n: s.length }
    })
    expect(steps.n).toBeGreaterThan(30)
    expect(steps.max, 'largest frame-to-frame move in px').toBeLessThan(140)
    await shownAt(page)
  })

  test('rapid scrolling to the bottom skips the sections in between; it sleeps at Contact and wakes on the way back up', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    const takeOffs = await count(page, 'TakeOff')
    await page.locator('body').click({ position: { x: 5, y: 300 } })
    await page.keyboard.press('End')
    await settledAt(page, 'contact')
    // one flight to the end, not one per section
    expect((await count(page, 'TakeOff')) - takeOffs).toBeLessThanOrEqual(2)
    await expect.poll(async () => (await hook(page)).dragon.clip, { timeout: 15_000, message: 'falls asleep' }).toBe('SleepIdle')
    expect(await count(page, 'SleepEnter')).toBeGreaterThan(0)
    // reverse: back up to About wakes it and it travels back
    const wakes = await count(page, 'WakeUp')
    await scrollToPerch(page, 'about')
    await settledAt(page, 'about')
    expect(await count(page, 'WakeUp')).toBeGreaterThan(wakes)
    await shownAt(page)
  })

  test('in-page anchors jump straight to their section (the hero links; there is no section menu)', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    // the hero's own link to #projects, then a jump to #about as a deep link in the address bar makes it
    await page.getByRole('link', { name: 'View projects', exact: true }).click()
    await settledAt(page, 'projects')
    await shownAt(page)
    await page.evaluate(() => {
      window.location.hash = '#about'
    })
    await expect(page).toHaveURL(/#about$/)
    await scrollSettled(page)
    // About's motto is below the fold when the anchor lands: he takes the perch that is on screen (the chapter
    // label), with no further scroll from the visitor
    const landed = await page.evaluate(() => Math.round(window.scrollY))
    await settledAt(page, 'about')
    await shownAt(page)
    expect(await page.evaluate(() => Math.round(window.scrollY)), 'nothing scrolled after the anchor landed').toBe(landed)
  })

  test('blinks on its own, and yawns (forced through the test knob), at About', async ({ page }) => {
    await page.goto(`${URL_DEBUG}&idle=Yawn`)
    await waitLive(page)
    const blinks = await count(page, 'Blink')
    await expect.poll(() => count(page, 'Blink'), { timeout: 12_000 }).toBeGreaterThan(blinks)
    await scrollToPerch(page, 'about')
    await settledAt(page, 'about')
    await expect.poll(() => count(page, 'Yawn'), { timeout: 20_000 }).toBeGreaterThan(0)
  })

  test('resize and orientation change recompute its place: it stays inside its stage box', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    for (const vp of [
      { width: 1024, height: 768 },
      { width: 1920, height: 1080 },
      { width: 390, height: 844 },
      { width: 844, height: 390 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(vp)
      await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')))
      await page.waitForTimeout(900)
      await expect.poll(async () => (await insideStage(page)).ok, { timeout: 8000, message: `${String(vp.width)}x${String(vp.height)}` }).toBe(true)
    }
  })

  test('the graph: the dragon never covers the panel or the graph', async ({ page }) => {
    // (Owner, 2026-12-07: the graph lost its bars, so the search box, Explore and Fullscreen this test drove are
    // gone, and with them the two modes that hid the dragon. The topic opens from its tile instead.)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await page.locator('[data-graph-stage]').scrollIntoViewIfNeeded()
    await scrollToSection(page, 'star-map')
    await settledAt(page, 'star-map')
    await page.locator('[data-graph-node="laravel"]').click()
    const panel = page.getByTestId('graph-panel-side')
    await expect(panel).toBeVisible()
    await page.waitForTimeout(1500)
    const d = (await hook(page)).dragon
    for (const el of [panel, page.getByTestId('graph-viewport')]) {
      const r = await el.boundingBox()
      if (r) expect(intersects(d.box, r), `dragon ${JSON.stringify(d.box)} vs ${JSON.stringify(r)}`).toBe(false)
    }
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
  })

  test('keyboard: "Pet Frosty" follows the hero links in the tab order and makes it react', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await page.locator('#home').getByRole('link', { name: 'View projects' }).focus()
    await page.keyboard.press('Tab')
    const pet = page.getByRole('button', { name: 'Pet Frosty' })
    await expect(pet).toBeFocused()
    await expect.poll(() => pet.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
    const before = await count(page, 'reaction')
    await page.keyboard.press('Enter')
    await expect.poll(() => count(page, 'reaction')).toBeGreaterThan(before)
  })

  test('clicking the dragon gets a reaction; page clicks around it still work', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await page.waitForTimeout(1500)
    const d = (await hook(page)).dragon
    const before = (await count(page, 'reaction')) + (await count(page, 'Sneeze'))
    // the chest: below the head, above the feet
    await page.mouse.click(d.x, d.y - d.size * 0.35)
    await expect.poll(async () => (await count(page, 'reaction')) + (await count(page, 'Sneeze'))).toBeGreaterThan(before)
    // a link next to it still works
    await page.getByRole('link', { name: 'View projects' }).click()
    await expect(page).toHaveURL(/#projects$/)
  })

  test('contact links act immediately, even while it sleeps (hover wakes it for a happy moment)', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await scrollToSection(page, 'contact')
    await settledAt(page, 'contact')
    await expect.poll(async () => (await hook(page)).dragon.clip, { timeout: 15_000 }).toBe('SleepIdle')
    await page.evaluate(() => {
      const w = window as unknown as { __clicks: boolean[] }
      w.__clicks = []
      // record whether anything prevented the click, then stop the navigation itself (WhatsApp, mail)
      window.addEventListener('click', (e) => {
        w.__clicks.push(e.defaultPrevented)
        e.preventDefault()
      })
    })
    const reactions = await count(page, 'reaction')
    // (the footer's text link "Email" went with the link lists, owner 2026-12-07: the section's own email button)
    const email = page.locator('#contact').getByRole('link', { name: 'Email instead', exact: true })
    await email.hover()
    await expect.poll(() => count(page, 'reaction')).toBeGreaterThan(reactions)
    await email.click()
    expect(await page.evaluate(() => (window as unknown as { __clicks: boolean[] }).__clicks)).toEqual([false])
  })
})

test.describe('phones', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  // Until 2026-12-07 it popped between the section boxes on phones (no flight across text). The owner asked for
  // the same follow flight as on desktop, smaller: a jump to a section takes it off its box, and it lands on the
  // new one. So this walk takes longer, and it does take off.
  test('a smaller dragon flies along to every section box, lands there and at rest never covers text or the header', async ({ page }) => {
    test.setTimeout(120_000)
    await page.goto(URL_DEBUG)
    await firstTouch(page)
    await waitLive(page)
    // (eight boxes since 2026-12-07: the Skills section and its box are gone, its list is part of the Knowledge tiles)
    for (const id of ['about', 'experience', 'star-map', 'projects', 'services', 'pricing', 'certificates', 'contact']) {
      if (id === 'about') await scrollToPerch(page, id)
      else await scrollToSection(page, id)
      await settledAt(page, id)
      // hero to About is a flight between two perches (he comes in over the screen edge, already flying)
      if (id === 'about') expect((await count(page, 'Fly')) + (await count(page, 'Glide'))).toBeGreaterThan(0)
      // drawn, whole box on screen under the header, touching no text (rendered box, src/magic/MagicRig.ts)
      await shownAt(page)
      expect((await hook(page)).dragon.size).toBeLessThanOrEqual(100)
    }
    expect(await count(page, 'Land')).toBeGreaterThanOrEqual(8)
  })

  test('the hero dragon is never cut by the screen edge: hidden while its box is below the fold, drawn whole once it fits', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await firstTouch(page)
    await waitLive(page)
    await settledAt(page, 'home')
    // top of the page: the hero stage starts near the bottom edge (the copy fills the first screen)
    const samples: string[] = []
    for (let i = 0; i < 8; i++) {
      const p = await insideStage(page)
      if (!p.ok) samples.push(p.detail)
      await page.waitForTimeout(150)
    }
    expect(samples, 'never drawn across the bottom edge').toEqual([])
    // scroll until the whole stage box is on screen: now it is drawn, whole
    await page.evaluate(() => {
      const box = document.querySelector('[data-stage="home"]')?.getBoundingClientRect()
      if (box) window.scrollBy(0, box.bottom - window.innerHeight + 24)
    })
    await settledAt(page, 'home')
    await shownAt(page)
    // and every frame of a slow scroll keeps it whole or hidden, never cut
    for (let i = 0; i < 12; i++) {
      await page.evaluate(() => window.scrollBy(0, 40))
      const p = await insideStage(page)
      expect(p.ok, p.detail).toBe(true)
    }
  })

  test('a fresh load: the wizard waits big in the middle with no logos, the label under him and Skip top right; the tap: the spell there, then the jump down to his hero place', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: WITH_INTRO })
    const page = await ctx.newPage()
    await page.goto(URL_DEBUG)
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'shown')
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 20_000 })
    const button = page.locator('[data-magic-wizard]')
    const wizard = await button.boundingBox()
    const hint = await page.locator('#magic-intro-hint').boundingBox()
    const skip = await page.getByRole('button', { name: 'Skip intro' }).boundingBox()
    if (!wizard || !hint || !skip) throw new Error('no box')
    expect(Math.abs(wizard.x + wizard.width / 2 - 195), 'centred across').toBeLessThanOrEqual(390 * 0.08)
    expect(Math.abs(wizard.y + wizard.height / 2 - 422), 'centred down').toBeLessThanOrEqual(844 * 0.08)
    const slot = await page.locator('[data-wizard-slot]').boundingBox()
    if (!slot) throw new Error('no slot')
    expect(wizard.height, 'bigger than in the hero').toBeGreaterThan(slot.height * 1.1)
    expect(hint.y, 'the label under him').toBeGreaterThanOrEqual(wizard.y + wizard.height - 2)
    expect(hint.x).toBeGreaterThanOrEqual(0)
    expect(hint.x + hint.width).toBeLessThanOrEqual(390)
    expect(skip.x, 'Skip on the right').toBeGreaterThan(195)
    expect(skip.y, 'Skip at the top').toBeLessThan(80)
    expect(await seenWords(page), 'no logos before the tap').toBe(0)
    // the 3D wizard stands in that box
    await expect.poll(async () => Math.round((await hook(page)).wizard.box.h)).toBe(Math.round(wizard.height))
    // the tap (owner, 2026-12-07): first the spell where he waits, then he jumps (up first, then down) to the hero
    // place, and the layer leaves as he lands
    await page.evaluate(() => {
      const w = window as unknown as { __tops: number[] }
      w.__tops = []
      const el = document.querySelector('[data-magic-wizard]')
      let from = 0
      const tick = (): void => {
        if (!from && el?.closest('.is-jumping')) from = performance.now()
        if (from && el?.isConnected) w.__tops.push(el.getBoundingClientRect().top)
        if (!from || performance.now() - from < 1400) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    await button.tap()
    await expect.poll(() => phase(page)).toBe('summoning')
    await expect(page.locator('.magic-intro-bg.is-cast')).toHaveCount(1, { timeout: 10_000 })
    expect(await page.locator('.magic-intro-ui.is-jumping').count(), 'the spell comes before the jump').toBe(0)
    const still = await button.boundingBox()
    expect(still && Math.abs(still.y - wizard.y), 'he casts where he waits').toBeLessThanOrEqual(2)
    await expect(page.locator('.magic-intro-ui.is-jumping')).toHaveCount(1, { timeout: 10_000 })
    await expect(page.locator('html')).toHaveClass(/magic-intro-leaving/, { timeout: 3000 })
    await page.waitForTimeout(1500)
    const tops = await page.evaluate(() => (window as unknown as { __tops: number[] }).__tops)
    expect(Math.min(...tops), 'an arc: he rises before he comes down').toBeLessThan(wizard.y - 10)
    const end = await button.boundingBox().catch(() => null)
    const now = await page.locator('[data-wizard-slot]').boundingBox()
    if (end && now) {
      for (const k of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(end[k] - now[k]), `landed on the hero place, ${k}`).toBeLessThanOrEqual(4)
    }
    await waitLive(page, 20_000)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const after = await page.locator('[data-wizard-slot]').boundingBox()
    if (!after || !now) throw new Error('no slot')
    expect(Math.abs(after.y - now.y), 'nothing moves when the layer leaves').toBeLessThanOrEqual(1)
    const live = (await hook(page)).wizard.box
    expect(Math.abs(live.y - after.y) + Math.abs(live.x - after.x), 'the live wizard stands in the hero slot').toBeLessThanOrEqual(4)
    expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(0)
    await ctx.close()
  })

  // (until 2026-12-07 this was the phone's first visit, which had no intro and loaded nothing 3D before the first
  // touch. A deep link's own jump to its section is a scroll, so the layer starts there with no touch.)
  test('a deep link (/#about): no intro, the layer starts there; Replay plays the intro, which fits', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: WITH_INTRO })
    const page = await ctx.newPage()
    await page.goto(`${URL_DEBUG}#about`)
    await page.waitForLoadState('load')
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'none')
    for (let i = 0; i < 6; i++) {
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.waitForTimeout(300)
    }
    // (a key, not firstTouch: that one scrolls back to the top)
    await expect(async () => {
      await page.keyboard.press('Shift')
      expect(await phase(page)).not.toBe('off')
    }).toPass({ timeout: 15_000 })
    await waitLive(page)
    // (the hero dragon below the fold, whole or hidden, is the test above)
    await settledAt(page, 'about')

    const replay = page.getByRole('button', { name: 'Replay the magic' })
    await replay.scrollIntoViewIfNeeded()
    await replay.tap()
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    // the phone intro again: the wizard whole on screen, in the middle
    await expect.poll(async () => (await hook(page)).wizard.box.h, { timeout: 10_000 }).toBeGreaterThan(0)
    const w = (await hook(page)).wizard.box
    expect(w.x).toBeGreaterThanOrEqual(0)
    expect(w.x + w.w).toBeLessThanOrEqual(390)
    expect(w.y).toBeGreaterThanOrEqual(0)
    expect(w.y + w.h).toBeLessThanOrEqual(844)
    expect(Math.abs(w.x + w.w / 2 - 195)).toBeLessThanOrEqual(390 * 0.08)
    await page.locator('[data-magic-wizard]').tap()
    await waitLive(page, 15_000)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await ctx.close()
  })
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce', storageState: WITH_INTRO, viewport: { width: 1440, height: 900 } })

  test('no intro and no 3D: the hero and About are stills, and nothing 3D downloads', async ({ page }) => {
    const heavy: string[] = []
    page.on('request', (r) => {
      if (/\.glb($|\?)|\/assets\/(registry|MagicScene)-/.test(r.url())) heavy.push(r.url())
    })
    await page.goto(URL_DEBUG)
    await expect.poll(() => phase(page)).toBe('fallback')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.waitForTimeout(1500)
    expect(heavy, 'three.js and the models are not asked for').toEqual([])
    await expect(page.locator('canvas')).toHaveCount(0)
    await stillShown(page, '[data-wizard-slot] > img')
    await stillShown(page, '[data-stage="home"] > img')
    await scrollToPerch(page, 'about')
    await stillShown(page, '[data-stage="about"] > img')
    expect(await phase(page)).toBe('fallback')
  })
})

test.describe('fallbacks', () => {
  test.use({ storageState: WITH_INTRO, viewport: { width: 1440, height: 900 } })

  test('no WebGL: the static dragon image, no intro, every section and the graph list still there', async ({ page }) => {
    await disableWebGL(page)
    await page.goto(URL_DEBUG)
    await expect.poll(() => phase(page)).toBe('fallback')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const img = page.locator('[data-stage="home"] > img')
    await expect(img).toBeVisible()
    expect(await img.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
    await expect(page.locator('[data-graph-node]').first()).toBeAttached()
    await expect(page.getByRole('button', { name: 'Replay the magic' })).toHaveCount(0)
  })

  test('the models fail to load (404): the intro closes, the static image stays, the page works', async ({ page }) => {
    await page.route('**/*.glb*', (route) => route.fulfill({ status: 404, body: 'missing' }))
    await page.goto(URL_DEBUG)
    await expect.poll(() => phase(page), { timeout: 15_000 }).toBe('fallback')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await page.locator('[data-stage="home"] > img').evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
    await page.getByRole('link', { name: 'View projects' }).click()
    await expect(page).toHaveURL(/#projects$/)
  })

  test('slow network: the intro gives up gracefully and lets the visitor in', async ({ page }) => {
    await page.route('**/*.glb*', async (route) => {
      await new Promise((r) => setTimeout(r, 15_000))
      await route.continue().catch(() => undefined)
    })
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Preparing the magic')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 12_000 })
    await page.getByRole('link', { name: 'View projects' }).click()
    await expect(page).toHaveURL(/#projects$/)
  })
})

test.describe('no horizontal overflow with the dragon live', () => {
  for (const width of [320, 375, 768, 1024, 1920]) {
    test(`at ${String(width)}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(URL_DEBUG)
      await firstTouch(page)
      await waitLive(page)
      await page.waitForTimeout(800)
      const o = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
      expect(o.scroll).toBeLessThanOrEqual(o.client)
    })
  }
})

test.describe('review fixes (Kimi K3.1 Pro, 2026-12-06)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('reduced motion turned on after load: the 3D layer steps down to the stills; turned off again: it comes back and flies', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect.poll(() => phase(page)).toBe('fallback')
    // the stills are back, in the hero and at About's perch; nothing is drawn by the 3D layer any more
    await stillShown(page, '[data-wizard-slot] > img')
    await stillShown(page, '[data-stage="home"] > img')
    const frames = (await hook(page)).frames
    await scrollToPerch(page, 'about')
    await stillShown(page, '[data-stage="about"] > img')
    await page.waitForTimeout(600)
    expect((await hook(page)).frames, 'no 3D frames under reduced motion').toBe(frames)
    // back on: the layer starts again, and the next cross-screen move is a flight
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await waitLive(page)
    const takeOffs = await count(page, 'TakeOff')
    await scrollToSection(page, 'star-map')
    await settledAt(page, 'star-map')
    expect(await count(page, 'TakeOff')).toBeGreaterThan(takeOffs)
  })

  test('reduced motion: "Replay the magic" is not offered (it would do nothing), and comes back when motion is allowed', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    const replay = page.getByRole('button', { name: 'Replay the magic' })
    await expect(replay).toBeEnabled()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(replay).toHaveCount(0)
    const hidden = page.locator('#contact button', { hasText: 'Replay the magic' })
    await expect(hidden).toBeDisabled()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(replay).toBeEnabled()
  })

  test('a lost WebGL context: static fallback, Replay withdrawn, and the magic layer frees its GPU resources', async ({ page }) => {
    await countGpuFrees(page)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await expect(page.getByRole('button', { name: 'Replay the magic' })).toBeEnabled()
    const before = await readFreed(page)
    // at the top of the page the graph is not mounted: only the magic layer owns GPU resources here
    await page.evaluate(() => {
      const canvas = document.querySelector('.persistent-canvas canvas, canvas')
      const gl = (canvas as HTMLCanvasElement | null)?.getContext('webgl2')
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    })
    await expect.poll(() => phase(page)).toBe('fallback')
    await expect(page.getByRole('button', { name: 'Replay the magic' })).toHaveCount(0)
    await expect.poll(() => page.locator('[data-stage="home"] > img').evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
    const freed = await readFreed(page)
    // freed by the layer's own dispose() calls, of what was alive on the GPU (created minus already freed). Measured
    // 2026-12-06: 32 of 33 buffers and 6-7 textures; without the dragon release in MagicRig.dispose only 9 buffers and
    // 2 textures (the renderer teardown frees the rest later, which e2e/helpers.ts does not count; 4 textures are the
    // renderer's own and 3 are three.js internals only that teardown frees)
    const liveBuffers = before.madeBuffers - before.buffers
    expect(liveBuffers).toBeGreaterThan(10)
    expect(freed.buffers - before.buffers, 'vertex and index buffers freed').toBeGreaterThanOrEqual(Math.ceil(liveBuffers * 0.9))
    expect(freed.textures - before.textures, 'textures freed').toBeGreaterThanOrEqual(5)
  })

  // Two windows: early, while the staff is still rising (the Skip button), and late, about 1.5 s in, when the
  // dragon is about to fly or already does (the layer fades from then on and Skip with it, so the late way out is
  // Escape, which works at every point of the summoning).
  for (const cut of [{ at: 300, by: 'the Skip button' }, { at: 1500, by: 'Escape' }] as const) {
    test(`Skip during the summoning (${String(cut.at)} ms in, ${cut.by}) stops its timers and fades: nothing changes after the end state`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: WITH_INTRO })
      const page = await ctx.newPage()
      await page.goto(URL_DEBUG)
      await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
      await page.locator('[data-magic-wizard]').click()
      await expect.poll(() => phase(page)).toBe('summoning')
      await page.waitForTimeout(cut.at)
      expect(await phase(page), 'still summoning when it is cut').toBe('summoning')
      if (cut.by === 'Escape') await page.keyboard.press('Escape')
      else await page.getByRole('button', { name: 'Skip intro' }).click()
      await waitLive(page)
      await settledAt(page, 'home')
      const after = await hook(page)
      // the cast, the rise and the landing watch would each have changed something within the next seconds
      await page.waitForTimeout(3000)
      const later = await hook(page)
      expect(later.phase).toBe('live')
      expect(later.dragon.counts.Land ?? 0).toBe(after.dragon.counts.Land ?? 0)
      expect(later.dragon.counts.TakeOff ?? 0).toBe(after.dragon.counts.TakeOff ?? 0)
      // the wizard stays in the hero, at rest
      expect(later.wizard.visible).toBe(true)
      await ctx.close()
    })
  }

  /**
   * First visit on desktop with the wizard model held back 2.5 s, so the intro stays in its loading state. Resolves
   * once the wizard request is in flight (the 3D side is past the dragon and is loading the wizard).
   */
  const slowWizard = async (page: Page): Promise<() => Promise<void>> => {
    let asked: () => void = () => undefined
    const requested = new Promise<void>((done) => {
      asked = done
    })
    await page.route('**/models/wizard*.glb*', async (route) => {
      asked()
      await new Promise((r) => setTimeout(r, 2500))
      await route.continue().catch(() => undefined)
    })
    return () => requested
  }

  test('Skip while the wizard still loads: the intro never comes back; the wizard joins the hero once he arrives', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: WITH_INTRO })
    const page = await ctx.newPage()
    const wizardRequested = await slowWizard(page)
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Preparing the magic')).toBeVisible()
    await wizardRequested()
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await waitLive(page)
    // until the held-back model arrives (2.5 s) the hero keeps his still render
    await stillShown(page, '[data-wizard-slot] > img')
    await expect.poll(async () => (await hook(page)).wizard.visible, { timeout: 10_000 }).toBe(true)
    const h = await hook(page)
    expect(h.introOpen).toBe(false)
    expect(h.phase).toBe('live')
    expect(h.wizard.instances).toBe(1)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await ctx.close()
  })

  test('reduced motion turned on while the intro loads: the intro closes, no wizard arrives, the stills take over', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: WITH_INTRO })
    const page = await ctx.newPage()
    const wizardRequested = await slowWizard(page)
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Preparing the magic')).toBeVisible()
    await wizardRequested()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect.poll(() => phase(page)).toBe('fallback')
    await page.waitForTimeout(4000)
    const h = await hook(page)
    expect(h.phase).toBe('fallback')
    expect(h.introOpen).toBe(false)
    expect(h.wizard.visible).toBe(false)
    expect(h.wizard.instances).toBe(0)
    await stillShown(page, '[data-wizard-slot] > img')
    await ctx.close()
  })
})

test.describe('review round 2 (GPT-6.2 Sol, 2026-12-06)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  /** First visit with the wizard model held back 2.5 s; resolves once its request is in flight. */
  const holdWizard = async (page: Page): Promise<() => Promise<void>> => {
    let asked: () => void = () => undefined
    const requested = new Promise<void>((done) => {
      asked = done
    })
    await page.route('**/models/wizard*.glb*', async (route) => {
      asked()
      await new Promise((r) => setTimeout(r, 2500))
      await route.continue().catch(() => undefined)
    })
    return () => requested
  }

  test('A. the intro is modal exactly while it is open: page inert, then released together at the start of the fade', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: WITH_INTRO })
    const page = await ctx.newPage()
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    // modal: Edge's accessibility tree has the dialog, not the page underneath; the page is inert
    expect(await axExposed(page, 'Skip intro')).toBe(true)
    expect(await axExposed(page, 'View projects'), 'page hidden from assistive tech while modal').toBe(false)
    expect(await page.locator('#main').evaluate((el) => (el as HTMLElement).inert)).toBe(true)

    await page.locator('[data-magic-wizard]').click()
    // the fade starts (the dragon flies to the hero): read everything in the same frame
    await page.waitForFunction(() => document.documentElement.classList.contains('magic-intro-leaving'), undefined, { polling: 'raf', timeout: 15_000 })
    const atFade = await page.evaluate(() => {
      const dialog = document.querySelector('[data-magic-intro]')
      return {
        mounted: !!dialog,
        ariaModal: dialog?.getAttribute('aria-modal') ?? null,
        dialogInert: dialog instanceof HTMLElement && dialog.inert,
        mainInert: document.getElementById('main')?.inert ?? null,
        focusInDialog: !!dialog && dialog.contains(document.activeElement),
      }
    })
    expect(atFade).toEqual({ mounted: true, ariaModal: null, dialogInert: true, mainInert: false, focusInDialog: false })
    // the keyboard is back on the page: Tab never lands on the fading Skip button
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-magic-intro]'))).toBe(false)
    expect(await axExposed(page, 'View projects'), 'page exposed again during the fade').toBe(true)
    expect(await axExposed(page, 'Skip intro'), 'the fading dialog is out of the tree').toBe(false)
    // all of that happened while the layer was still fading, not after it
    expect(await page.locator('[data-magic-intro]').count()).toBe(1)
    await waitLive(page, 15_000)
    expect(await page.locator('#main').evaluate((el) => (el as HTMLElement).inert)).toBe(false)
    await ctx.close()
  })

  test('B. motion that starts reduced: particles come back when reduced motion is turned off', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await page.goto(URL_DEBUG)
    // reduced motion: stills, the 3D layer never starts
    await expect.poll(() => phase(page)).toBe('fallback')
    await scrollToSection(page, 'star-map')
    await page.waitForTimeout(1200)
    expect((await hook(page)).particles, 'no particles under reduced motion').toBe(0)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await waitLive(page)
    await scrollToSection(page, 'projects')
    await settledAt(page, 'projects')
    await scrollToSection(page, 'star-map')
    await settledAt(page, 'star-map')
    // the arrival sparkles and the ice-breath puff over the graph
    await expect.poll(async () => (await hook(page)).particles, { timeout: 5000 }).toBeGreaterThan(0)
    await ctx.close()
  })

  test('C. Replay then Skip, three times: the one wizard is reused, no new bone textures and none leaked', async ({ page }) => {
    await countBoneTextures(page)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    // the wizard stands in the hero and has been drawn (the renderer allocates bone textures on first draw)
    await expect.poll(async () => (await hook(page)).wizard.visible, { timeout: 15_000 }).toBe(true)
    await page.waitForTimeout(500)
    const start = await readBones(page)
    expect(start.made, 'the wizard and the dragon were drawn (bone textures made)').toBeGreaterThan(0)
    const replay = page.getByRole('button', { name: 'Replay the magic' })
    for (let i = 0; i < 3; i++) {
      await expect(replay).toBeEnabled({ timeout: 15_000 })
      await replay.click()
      await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
      // drawn a few frames (the renderer allocates bone textures on first draw)
      await page.waitForTimeout(500)
      await page.getByRole('button', { name: 'Skip intro' }).click()
      await waitLive(page)
    }
    const end = await readBones(page)
    // Replay shows the same wizard again: nothing new is made, so nothing can leak
    expect(end.made - start.made, 'no bone texture made by a Replay').toBe(0)
    expect(end.freed - start.freed, 'none freed either: the wizard stays').toBe(0)
    expect((await hook(page)).wizard.instances).toBe(1)
  })

  test('E. Skip, then Replay while the first wizard load is still in flight: exactly one wizard', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: WITH_INTRO })
    const page = await ctx.newPage()
    const wizardRequested = await holdWizard(page)
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Preparing the magic')).toBeVisible()
    await wizardRequested()
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await waitLive(page)
    const replay = page.getByRole('button', { name: 'Replay the magic' })
    await expect(replay).toBeEnabled()
    await replay.click()
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    await page.waitForTimeout(500)
    expect((await hook(page)).wizard.instances, 'one wizard owns the loaded scene').toBe(1)
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await waitLive(page)
    // still exactly one: he stays in the hero
    expect((await hook(page)).wizard.instances).toBe(1)
    await ctx.close()
  })
})

test.describe('stage 2a review fixes (GPT-6.2 Sol and the coordinator, 2026-12-07)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  const flights = async (page: Page): Promise<number> => {
    const c = (await hook(page)).dragon.counts
    return (c.TakeOff ?? 0) + (c.Fly ?? 0) + (c.Glide ?? 0) + (c.Land ?? 0)
  }

  test('1. the layer starting on a page that already stands at About shows Frosty on the perch that is on screen', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    // the 3D layer steps down, the page goes to where the About anchor lands, and the layer starts again there:
    // what a reload or a deep link at About gives it (the motto is below the fold, the chapter label is not)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect.poll(() => phase(page)).toBe('fallback')
    await page.locator('#about').evaluate((el) => {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 96, behavior: 'instant' })
    })
    const landed = await page.evaluate(() => Math.round(window.scrollY))
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await waitLive(page)
    await settledAt(page, 'about')
    await shownAt(page)
    expect(await page.evaluate(() => Math.round(window.scrollY)), 'nothing scrolled').toBe(landed)
  })

  test('1. About offers two perches: he takes the one on screen, and moves to the motto once it is', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    const perches = page.locator('[data-stage="about"]')
    await expect(perches).toHaveCount(2)
    const feetIn = (index: number): Promise<boolean> =>
      perches.nth(index).evaluate((el) => {
        const d = (window as unknown as { __magic: MagicHook }).__magic.dragon
        const r = el.getBoundingClientRect()
        return d.visible && d.target === '' && d.x >= r.left - 2 && d.x <= r.right + 2 && d.y >= r.top - 2 && d.y <= r.bottom + 2
      })
    // (there is no section menu since 2026-12-07: the jump is the deep link's)
    await page.evaluate(() => {
      window.location.hash = '#about'
    })
    await scrollSettled(page)
    await settledAt(page, 'about')
    await expect.poll(() => feetIn(0), { message: 'on the chapter label' }).toBe(true)
    // the motto comes on screen and the label leaves: he flies over, still inside About
    await scrollToPerch(page, 'about')
    await expect.poll(() => feetIn(1), { timeout: 10_000, message: 'on the motto' }).toBe(true)
    await shownAt(page)
    // only the motto carries the still render (one Frosty per section without 3D)
    await expect(page.locator('[data-stage="about"] > img')).toHaveCount(1)
  })

  test('2. a flight reversed in the air ends at the earlier perch, and nothing sets off afterwards', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await scrollToPerch(page, 'about')
    // in the air, on the way down
    await expect.poll(async () => (await hook(page)).dragon.target, { timeout: 5000, intervals: [50] }).toBe('about')
    await page.waitForTimeout(350)
    expect((await hook(page)).dragon.target, 'still flying when the visitor turns back').toBe('about')
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await settledAt(page, 'home')
    await shownAt(page)
    const after = await flights(page)
    await page.waitForTimeout(2500)
    const d = (await hook(page)).dragon
    expect(`${d.stage}|${d.target}`).toBe('home|')
    expect(await flights(page), 'no flight after he is back').toBe(after)
  })

  // Before the follow flight he waited off screen for a perch, and that wait could fire late (finding 2). Since
  // fix round 2 he rests on a free spot in view when no perch is. The stale-target check: of two jumps in a row
  // only the later one may land, and it is that section he ends in (not just any).
  test('2. no perch in view: he rests in view; of two jumps in a row the later section is where he lands, and nothing sets off later', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    // the middle of the letter: About is the active section, and neither of its perches is on screen
    await page.locator('#about [data-letter]').evaluate((el) => {
      const r = el.getBoundingClientRect()
      window.scrollTo({ top: r.top + window.scrollY + r.height / 2 - window.innerHeight / 2, behavior: 'instant' })
    })
    const waiting = await page.evaluate(() => {
      const fits = (el: Element): boolean => {
        const r = el.getBoundingClientRect()
        return r.top >= 0 && r.bottom <= window.innerHeight
      }
      return [...document.querySelectorAll('[data-stage="about"]')].some(fits)
    })
    expect(waiting, 'no About perch is on screen in the middle of the letter').toBe(false)
    await settledAt(page, 'about')
    await shownAt(page)
    expect(await page.locator('[data-rest-ledge="about"]').count(), 'he sits on a rest').toBe(1)
    // two jumps, the second before he can have landed at the first: Projects, then the Languages perch
    await scrollToSection(page, 'projects')
    await expect.poll(async () => (await hook(page)).dragon.cruising, { timeout: 3000, intervals: [30] }).toBe(true)
    await scrollToPerch(page, 'languages')
    await expect
      .poll(async () => {
        const d = (await hook(page)).dragon
        return `${d.stage}|${d.target}|${String(d.cruising)}|${d.state === 'travel' ? 'moving' : 'still'}`
      }, { timeout: 10_000 })
      .toBe('languages||false|still')
    await shownAt(page)
    const after = await flights(page)
    await page.waitForTimeout(2500)
    const d = (await hook(page)).dragon
    expect(`${d.stage}|${d.target}|${String(d.cruising)}`, 'he stays at the later section').toBe('languages||false')
    expect(await flights(page), 'no flight sets off afterwards').toBe(after)
  })

  test('3. the wizard off screen in the middle of an idle beat: the canvas still goes calm', async ({ page }) => {
    test.setTimeout(90_000)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await expect.poll(async () => (await hook(page)).wizard.visible, { timeout: 15_000 }).toBe(true)
    // the moment he starts an idle beat, the page jumps to About's motto in the same frame: he leaves view mid-clip
    const left = page.evaluate(
      () =>
        new Promise<string>((done) => {
          const tick = (): void => {
            const w = (window as unknown as { __magic: MagicHook }).__magic.wizard
            const r = document.querySelector('[data-motto] [data-stage="about"]')?.getBoundingClientRect()
            if (w.visible && w.clip !== 'Idle' && r) {
              window.scrollTo({ top: r.top + window.scrollY - (window.innerHeight - r.height) / 2, behavior: 'instant' })
              done(w.clip)
            } else requestAnimationFrame(tick)
          }
          tick()
        }),
    )
    let clip = ''
    void left.then((c) => {
      clip = c
    })
    // the pointer near him stirs him; idle beats start early in a burst
    const box = (await hook(page)).wizard.box
    for (let i = 0; i < 150 && !clip; i++) {
      await page.mouse.move(box.x + box.w + 60 + (i % 2) * 30, box.y + box.h / 2 + (i % 3) * 20)
      await page.waitForTimeout(200)
    }
    expect(clip, 'the wizard began an idle beat').not.toBe('')
    // the pointer rests far from Frosty's perch, so nothing stirs the layer again
    await page.mouse.move(1400, 450)
    await settledAt(page, 'about')
    await shownAt(page)
    const w = (await hook(page)).wizard
    expect(w.visible, 'the wizard is out of view').toBe(false)
    expect(w.clip, 'and was cut off mid-beat').not.toBe('Idle')
    // past the burst window (5 s) no frame is asked for, with Frosty on screen
    await page.waitForTimeout(7000)
    const frames = (await hook(page)).frames
    await page.waitForTimeout(1500)
    expect((await hook(page)).frames - frames, 'frames drawn in 1.5 s at rest').toBe(0)
    expect((await hook(page)).dragon.visible).toBe(true)
  })

  test('5. phones: no screen pass. At rest nothing is drawn beyond the characters, and a flight stays within 3 extra calls', async ({ browser }) => {
    test.setTimeout(60_000)
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
    const page = await ctx.newPage()
    await page.goto(URL_DEBUG)
    await firstTouch(page)
    await waitLive(page)
    interface Calls { calls: number; extra: number; alive: number }
    const read = (): Promise<Calls> => page.evaluate(() => (window as unknown as { __magic: Calls }).__magic).then((m) => ({ calls: m.calls, extra: m.extra, alive: m.alive }))
    // the peak over the flight to About's motto, every frame
    const peak = page.evaluate(
      () =>
        new Promise<number>((done) => {
          let top = 0
          const end = performance.now() + 4000
          const tick = (): void => {
            top = Math.max(top, (window as unknown as { __magic: Calls }).__magic.extra)
            if (performance.now() < end) requestAnimationFrame(tick)
            else done(top)
          }
          tick()
        }),
    )
    await scrollToPerch(page, 'about')
    await settledAt(page, 'about')
    await shownAt(page)
    expect(await peak, 'extra draw calls at the peak of a phone flight').toBeLessThanOrEqual(3)
    // at rest, the characters' own meshes only (the die-cut quad was one extra call on every frame)
    await expect.poll(async () => {
      const m = await read()
      return m.alive === 0 && m.calls > 0 ? m.extra : -1
    }, { timeout: 10_000 }).toBe(0)
    await ctx.close()
  })

  test('6. every colour the 3D layer reads is a palette token on the page', async ({ page }) => {
    await page.goto('/')
    const missing = await page.evaluate(() => {
      const css = getComputedStyle(document.documentElement)
      return ['white', 'panel', 'on-blue', 'ink', 'blue', 'tone', 'on-blue-2', 'word-2', 'light', 'light-rim'].filter((t) => !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(css.getPropertyValue(`--color-${t}`).trim()))
    })
    expect(missing).toEqual([])
  })
})

/**
 * Samples every animation frame (requestAnimationFrame) while the page is driven, and checks each drawn frame of
 * the dragon with its exact mesh box (window.__magic dragon.meshBox: every skinned vertex projected, ?debug=magic):
 * - inside the viewport and below the header;
 * - inside the box the placement uses (dragon.box), so the cheaper hull estimate never misses a part;
 * - over visible text: counted per frame, at rest or moving. At rest means the dragon is not travelling and the
 *   page did not scroll since the last frame (while the page scrolls, the canvas can be one frame behind the DOM).
 */
async function startFrameSampler(page: Page): Promise<void> {
  await page.evaluate(() => {
    interface Sample { frames: number; moving: number; bad: string[]; textStill: number; textMoving: number; overText: string[] }
    const w = window as unknown as { __magic: MagicHook; __frames: Sample }
    const s: Sample = { frames: 0, moving: 0, bad: [], textStill: 0, textMoving: 0, overText: [] }
    w.__frames = s
    let lastScroll = window.scrollY
    const textUnder = (b: Box): string => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement
        if (!n.textContent?.trim() || !el || el.closest('[aria-hidden="true"], .sr-only, script, style, [data-magic-intro]')) continue
        const er = el.getBoundingClientRect()
        if (er.right < b.x || er.left > b.x + b.w || er.bottom < b.y || er.top > b.y + b.h) continue
        if (!el.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })) continue
        let alpha = 1
        for (let a: Element | null = el; a; a = a.parentElement) alpha *= Number(getComputedStyle(a).opacity)
        if (alpha < 0.05) continue
        const range = document.createRange()
        range.selectNodeContents(n)
        for (const r of range.getClientRects()) {
          if (r.width >= 1 && r.left < b.x + b.w && r.right > b.x && r.top < b.y + b.h && r.bottom > b.y) return n.textContent.trim().slice(0, 30)
        }
      }
      return ''
    }
    const tick = (): void => {
      const d = w.__magic.dragon
      const m = d.meshBox
      if (d.visible && m.w > 0) {
        s.frames++
        const moving = d.target !== '' || d.state === 'travel' || window.scrollY !== lastScroll
        if (moving) s.moving++
        const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
        const e = d.box
        const problems: string[] = []
        if (m.x < -1 || m.x + m.w > window.innerWidth + 1 || m.y + m.h > window.innerHeight + 1) problems.push('edge')
        if (m.y < header - 1) problems.push('header')
        if (m.x < e.x - 1 || m.y < e.y - 1 || m.x + m.w > e.x + e.w + 1 || m.y + m.h > e.y + e.h + 1) problems.push('outside its placement box')
        const r = (v: number): number => Math.round(v)
        if (problems.length && s.bad.length < 8) s.bad.push(`${problems.join('+')}: ${d.stage}->${d.target} ${d.state}/${d.clip} mesh ${r(m.x)},${r(m.y)} ${r(m.w)}x${r(m.h)} box ${r(e.x)},${r(e.y)} ${r(e.w)}x${r(e.h)}`)
        const text = textUnder(m)
        if (text) {
          if (moving) s.textMoving++
          else s.textStill++
          if (s.overText.length < 8) s.overText.push(`${moving ? 'moving' : 'still'} ${d.stage}->${d.target} [${text}]`)
        }
      }
      lastScroll = window.scrollY
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

const readFrames = (page: Page): Promise<{ frames: number; moving: number; bad: string[]; textStill: number; textMoving: number; overText: string[] }> =>
  page.evaluate(() => (window as unknown as { __frames: { frames: number; moving: number; bad: string[]; textStill: number; textMoving: number; overText: string[] } }).__frames)

test.describe('D. every frame of every move, with the exact mesh box', () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    test(`at ${String(viewport.width)}x${String(viewport.height)}: never cut by an edge, never under the header, never outside its placement box, never resting on text`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize(viewport)
      await page.goto(URL_DEBUG)
      await firstTouch(page)
      await waitLive(page)
      await startFrameSampler(page)
      // smooth scrolls down and back up: walks and flights between neighbours, longer jumps, and the way home
      for (const id of ['about', 'experience', 'star-map', 'skills', 'projects', 'services', 'pricing', 'certificates', 'contact', 'pricing', 'about', 'home']) {
        await page.evaluate((target) => {
          const el = document.getElementById(target)
          if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80, behavior: 'smooth' })
        }, id)
        await page.waitForTimeout(3200)
      }
      const f = await readFrames(page)
      expect(f.frames, 'frames sampled').toBeGreaterThan(500)
      expect(f.moving, 'frames sampled while travelling').toBeGreaterThan(100)
      expect(f.bad).toEqual([])
      expect(f.textStill, f.overText.join(' | ')).toBe(0)
      // Owner decision 2026-12-06 (finding D, option 1): the approved flights stay. Never over text applies at rest;
      // in motion the dragon still never crosses the viewport edge or the header (f.bad, every frame). The frames
      // over text while moving are recorded, not asserted.
      test.info().annotations.push({ type: 'frames over text while moving', description: `${String(f.textMoving)} of ${String(f.moving)}` })
    })
  }
})

/**
 * Owner bug, 2026-12-07: scrolling carried Frosty off screen with his perch, and the flight started only after the
 * scroll had stopped, out of sight. Now he takes off when his box is about to leave and flies along in screen
 * space (src/magic/ScrollDirector.ts, the cruise), so he is on screen at every frame while the page scrolls.
 */
test.describe('the follow flight: scrolling never carries Frosty off screen (owner, 2026-12-07)', () => {
  interface Sample {
    y: number
    v: boolean
    cruising: boolean
    box: Box
    top: number
    at: string
  }
  /** Records every frame drawn while the page is scrolling (the scroll position changed in the last 120 ms). */
  const startSampler = (page: Page): Promise<void> =>
    page.evaluate(() => {
      const w = window as unknown as { __flight: Sample[]; __magic: MagicHook }
      w.__flight = []
      let last = window.scrollY
      let movedAt = -1e9
      const tick = (): void => {
        const now = performance.now()
        if (window.scrollY !== last) movedAt = now
        last = window.scrollY
        if (now - movedAt < 120) {
          const d = w.__magic.dragon
          w.__flight.push({ y: Math.round(last), v: d.visible, cruising: d.cruising, box: { ...d.box }, top: document.querySelector('header')?.getBoundingClientRect().bottom ?? 0, at: `${d.stage}>${d.target} ${d.state} ${d.clip} feet ${String(Math.round(d.x))},${String(Math.round(d.y))} size ${String(Math.round(d.size))}` })
        }
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
  /** Reads and clears the samples; lists the frames where he was not drawn whole below the header. */
  const readFlight = (page: Page): Promise<{ frames: number; cruising: number; bad: string[] }> =>
    page.evaluate(() => {
      const w = window as unknown as { __flight: Sample[] }
      const s = w.__flight
      w.__flight = []
      const bad: string[] = []
      for (const f of s) {
        const b = f.box
        const inside = f.v && b.w > 0 && b.x >= 0 && b.x + b.w <= window.innerWidth && b.y >= f.top && b.y + b.h <= window.innerHeight
        if (!inside) bad.push(`scrollY ${String(f.y)} ${f.cruising ? "cruising" : "not cruising"} visible ${String(f.v)} box ${[b.x, b.y, b.w, b.h].map(Math.round).join(',')} (${f.at})`)
      }
      return { frames: s.length, cruising: s.filter((f) => f.cruising).length, bad }
    })
  const topOf = (page: Page, id: string): Promise<number> => page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top + window.scrollY)

  test.describe('desktop', () => {
    test.use({ viewport: { width: 1440, height: 900 } })

    test('wheel down through four sections and back up: he is drawn whole, below the header, at every frame of the scroll', async ({ page }) => {
      test.setTimeout(120_000)
      await page.goto(URL_DEBUG)
      await waitLive(page)
      await settledAt(page, 'home')
      await shownAt(page)
      await page.mouse.move(720, 450)
      await startSampler(page)
      // down: Home, About, Experience and into the Star Map, three wheel notches at a time (the owner's scroll)
      const end = (await topOf(page, 'star-map')) + 200
      let turns = 0
      while ((await page.evaluate(() => window.scrollY)) < end && turns++ < 80) {
        for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 300)
        await page.waitForTimeout(turns % 3 === 0 ? 1600 : 350)
      }
      const down = await readFlight(page)
      expect(down.frames, 'frames sampled going down').toBeGreaterThan(200)
      expect(down.cruising, 'he flew along with the scroll').toBeGreaterThan(60)
      expect(down.bad.slice(0, 8), `${String(down.bad.length)} of ${String(down.frames)} frames going down`).toEqual([])
      expect(['experience', 'star-map']).toContain((await hook(page)).dragon.stage)

      // and back up to the top
      turns = 0
      while ((await page.evaluate(() => window.scrollY)) > 0 && turns++ < 80) {
        for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -300)
        await page.waitForTimeout(turns % 3 === 0 ? 1600 : 350)
      }
      const up = await readFlight(page)
      expect(up.frames, 'frames sampled going up').toBeGreaterThan(200)
      expect(up.cruising).toBeGreaterThan(60)
      expect(up.bad.slice(0, 8), `${String(up.bad.length)} of ${String(up.frames)} frames going up`).toEqual([])
      // the scroll is over: he lands on the hero perch again and rests
      await settledAt(page, 'home')
      await shownAt(page)
      expect((await hook(page)).dragon.cruising).toBe(false)
    })
  })

  test.describe('phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

    test('a finger scroll down through four sections and back: the same, smaller', async ({ page }) => {
      test.setTimeout(120_000)
      await page.goto(URL_DEBUG)
      await firstTouch(page)
      await waitLive(page)
      // a touch scroll is the browser's own: steps of a few px every frame, with a pause now and then
      const drag = (to: number, step: number): Promise<void> =>
        page.evaluate(
          ([target, by]) =>
            new Promise<void>((done) => {
              let n = 0
              const tick = (): void => {
                const y = window.scrollY
                const at = by > 0 ? y >= target || y + window.innerHeight >= document.documentElement.scrollHeight - 1 : y <= target
                if (at) {
                  done()
                  return
                }
                // every 90 frames the finger rests for a moment (no scroll for half a second)
                if (++n % 90 < 60) window.scrollBy(0, by)
                requestAnimationFrame(tick)
              }
              requestAnimationFrame(tick)
            }),
          [to, step] as const,
        )
      // from the very first scroll (fix round 2: no skipped start): he sits on the hero perch, in view
      await settledAt(page, 'home')
      await shownAt(page)
      await startSampler(page)
      await drag(160, 8)
      await drag((await topOf(page, 'star-map')) + 100, 14)
      const down = await readFlight(page)
      expect(down.frames).toBeGreaterThan(200)
      expect(down.cruising).toBeGreaterThan(60)
      expect(down.bad.slice(0, 8), `${String(down.bad.length)} of ${String(down.frames)} frames going down`).toEqual([])
      await drag(200, -14)
      const up = await readFlight(page)
      expect(up.frames).toBeGreaterThan(200)
      expect(up.bad.slice(0, 8), `${String(up.bad.length)} of ${String(up.frames)} frames going up`).toEqual([])
      expect((await hook(page)).dragon.size).toBeLessThanOrEqual(100)
    })

    // Round 1 let him fly on, out of sight, once the scroll had stopped (he never rests on text). Owner, 2026-12-07:
    // he stays in sight. So when the scroll stops he sits down on a free spot in view, and a hidden dragon no
    // longer counts as right here.
    test('narrow screens: when the scroll stops with no box in view he sits down in view, on no text; the next scroll takes him along', async ({ page }) => {
      test.setTimeout(90_000)
      await page.goto(URL_DEBUG)
      await firstTouch(page)
      await waitLive(page)
      await settledAt(page, 'home')
      await shownAt(page)
      // a finger scroll into the middle of the letter: no perch is on screen there, so he flies along, over the words
      const scrollBy = (px: number): Promise<void> =>
        page.evaluate(
          (total) =>
            new Promise<void>((done) => {
              let left = total
              const tick = (): void => {
                if (left <= 0) {
                  done()
                  return
                }
                window.scrollBy(0, 12)
                left -= 12
                requestAnimationFrame(tick)
              }
              requestAnimationFrame(tick)
            }),
          px,
        )
      const middle = await page.locator('#about [data-letter]').evaluate((el) => {
        const r = el.getBoundingClientRect()
        return r.top + window.scrollY + r.height / 2 - window.innerHeight / 2
      })
      await scrollBy(middle)
      expect((await hook(page)).dragon.cruising, 'he flies along while the page scrolls').toBe(true)
      // the scroll has stopped: he lands, and he is drawn, whole, in view, on no text (hidden is not ok here)
      await expect.poll(async () => (await hook(page)).dragon.cruising, { timeout: 8000 }).toBe(false)
      await expect
        .poll(async () => {
          const d = (await hook(page)).dragon
          const p = await insideStage(page)
          return d.target === '' && d.state !== 'travel' && p.visible && p.ok ? 'ok' : `${d.target}|${d.state}|${p.detail}`
        }, { timeout: 8000 })
        .toBe('ok')
      // and he stays there, in view, for as long as the page stands still
      await page.waitForTimeout(3000)
      const still = await insideStage(page)
      expect(still.visible && still.ok, still.detail).toBe(true)
      // the next scroll carries his spot away: he takes off and flies along again, in view
      const offs = await count(page, 'TakeOff')
      await scrollBy(600)
      expect(await count(page, 'TakeOff'), 'he took off with the next scroll').toBeGreaterThan(offs)
      expect((await hook(page)).dragon.visible, 'and is in view').toBe(true)
    })
  })
})

/** A finger-like scroll (a few px every frame) to a page position; resolves when it is there. */
const glide = (page: Page, to: number, step = 14): Promise<void> =>
  page.evaluate(
    ([target, by]) =>
      new Promise<void>((done) => {
        const tick = (): void => {
          const y = window.scrollY
          const left = target - y
          if (Math.abs(left) < 1 || (left > 0 && y + window.innerHeight >= document.documentElement.scrollHeight - 1)) {
            done()
            return
          }
          window.scrollBy(0, Math.sign(left) * Math.min(by, Math.abs(left)))
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      }),
    [to, step] as const,
  )
/** The page position that puts the middle of an element in the middle of the screen. */
const middleOf = (page: Page, selector: string): Promise<number> =>
  page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect()
    return Math.round(r.top + window.scrollY + r.height / 2 - window.innerHeight / 2)
  })
/** He rests: no flight, no target, drawn whole in view, his feet in a box or on a rest, on no text. */
const restsInView = async (page: Page, where: string): Promise<void> => {
  await expect
    .poll(async () => {
      const d = (await hook(page)).dragon
      const p = await insideStage(page)
      return !d.cruising && d.target === '' && d.state !== 'travel' && p.visible && p.ok ? 'ok' : `${String(d.cruising)}|${d.target}|${d.state}|${p.detail}`
    }, { timeout: 8000, message: `rests in view ${where}` })
    .toBe('ok')
}

/** Frames the magic layer rendered over the next `ms` (0 when the canvas is calm). */
const framesOver = (page: Page, ms: number): Promise<number> =>
  page.evaluate(
    (span) =>
      new Promise<number>((done) => {
        const w = window as unknown as { __magic: MagicHook }
        const from = w.__magic.frames
        setTimeout(() => {
          done(w.__magic.frames - from)
        }, span)
      }),
    ms,
  )

/**
 * Fix round 2 (GPT-6.2 Sol and the coordinator, 2026-12-07): in sight whenever the page stands still, calm within
 * the burst, never hidden because a clip owns him, and the phone rules after a resize.
 */
test.describe('fix round 2: in sight on a still page, and calm', () => {
  interface Frame {
    t: number
    still: boolean
    v: boolean
    cruising: boolean
    box: Box
    top: number
    at: string
  }
  /** Records every animation frame from now on: is he drawn, where, and does the page stand still. */
  const startAll = (page: Page): Promise<void> =>
    page.evaluate(() => {
      const w = window as unknown as { __all: Frame[]; __magic: MagicHook }
      w.__all = []
      let last = window.scrollY
      let movedAt = -1e9
      const tick = (): void => {
        const now = performance.now()
        if (window.scrollY !== last) movedAt = now
        last = window.scrollY
        const d = w.__magic.dragon
        w.__all.push({ t: now, still: now - movedAt > 120, v: d.visible, cruising: d.cruising, box: { ...d.box }, top: document.querySelector('header')?.getBoundingClientRect().bottom ?? 0, at: `y ${String(Math.round(last))} ${d.stage}>${d.target} ${d.state} ${d.clip} feet ${String(Math.round(d.x))},${String(Math.round(d.y))}` })
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
  /** Reads and clears the frames; lists those where he was not drawn whole, in the viewport, below the header. */
  const readAll = (page: Page): Promise<{ frames: number; still: number; cruising: number; bad: string[] }> =>
    page.evaluate(() => {
      const w = window as unknown as { __all: Frame[] }
      const s = w.__all
      w.__all = []
      const bad: string[] = []
      for (const f of s) {
        const b = f.box
        const inside = f.v && b.w > 0 && b.x >= 0 && b.x + b.w <= window.innerWidth && b.y >= f.top && b.y + b.h <= window.innerHeight
        if (!inside) bad.push(`${f.still ? 'still' : 'scrolling'} visible ${String(f.v)} box ${[b.x, b.y, b.w, b.h].map(Math.round).join(',')} (${f.at})`)
      }
      return { frames: s.length, still: s.filter((f) => f.still).length, cruising: s.filter((f) => f.cruising).length, bad }
    })
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    test(`1+2. ${String(vp.width)}px: from the first scroll, through stops of 3 s and more in the middle of sections, and through each restart, he is drawn in view at every frame`, async ({ browser }) => {
      test.setTimeout(150_000)
      const phone = vp.width < 1024
      const ctx = await browser.newContext({ viewport: vp, ...(phone ? { isMobile: true, hasTouch: true } : {}) })
      const page = await ctx.newPage()
      await page.goto(URL_DEBUG)
      await firstTouch(page)
      await waitLive(page)
      await settledAt(page, 'home')
      await shownAt(page)
      await startAll(page)
      // stops where no stage box is in view (the middle of the letter), and in the middle of later sections.
      // (On a phone the middle of Experience is not a stop: an open card fills the whole screen with text there,
      // so the screen has no free spot and he waits at the section's box. Listed in the round 2 report.)
      const stops = ['#about [data-letter]', phone ? '#languages' : '#experience', '#skills', '#projects']
      for (const stop of stops) {
        await glide(page, await middleOf(page, stop))
        // the stop itself: 3.5 s of a still page. He lands and sits; every frame of it is checked below
        await page.waitForTimeout(3500)
        await restsInView(page, `at ${stop}`)
      }
      // and back to the top, with one stop on the way
      await glide(page, await middleOf(page, '#about [data-letter]'), 18)
      await page.waitForTimeout(3500)
      await restsInView(page, 'on the way back up')
      await glide(page, 0, 18)
      await settledAt(page, 'home')
      await shownAt(page)
      const all = await readAll(page)
      expect(all.frames, 'frames sampled').toBeGreaterThan(1000)
      expect(all.still, 'frames sampled on a still page').toBeGreaterThan(600)
      expect(all.cruising, 'he flew along with the scroll').toBeGreaterThan(60)
      expect(all.bad.slice(0, 8), `${String(all.bad.length)} of ${String(all.frames)} frames`).toEqual([])
      await ctx.close()
    })
  }

  test('1. 1440px: a stop in the middle of About, no perch reachable: he lands on a rest and within 5 s of the stop no frame is asked for', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await shownAt(page)
    const target = await middleOf(page, '#about [data-letter]')
    await glide(page, target)
    // measured in the page, from the last frame the page moved: the frame counts at 5 s and at 6.5 s after it
    const calm = await page.evaluate(
      () =>
        new Promise<{ at5: number; at65: number; landedBy: number }>((done) => {
          const w = window as unknown as { __magic: MagicHook }
          let last = window.scrollY
          let stopped = performance.now()
          let at5 = -1
          let landedBy = -1
          const tick = (): void => {
            const now = performance.now()
            if (window.scrollY !== last) stopped = now
            last = window.scrollY
            const d = w.__magic.dragon
            if (landedBy < 0 && !d.cruising && d.target === '' && d.state !== 'travel') landedBy = now - stopped
            if (at5 < 0 && now - stopped >= 5000) at5 = w.__magic.frames
            if (now - stopped >= 6500) done({ at5, at65: w.__magic.frames, landedBy })
            else requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }),
    )
    expect(calm.landedBy, 'ms from the stop to the end of his landing').toBeLessThan(4000)
    expect(calm.at65 - calm.at5, 'frames asked for between 5 s and 6.5 s after the stop').toBe(0)
    const d = (await hook(page)).dragon
    expect(`${d.stage}|${String(d.cruising)}|${String(d.visible)}`).toBe('about|false|true')
    expect(await page.locator('[data-rest-ledge="about"]').count(), 'on a rest, not on a perch').toBe(1)
    await shownAt(page)
    // the next scroll carries his spot away: he takes off again
    const offs = await count(page, 'TakeOff')
    await glide(page, target + 500)
    expect(await count(page, 'TakeOff'), 'he takes off with the next scroll').toBeGreaterThan(offs)
  })

  test.describe('the intro stays inside its burst', () => {
    test.use({ storageState: WITH_INTRO, viewport: { width: 1440, height: 900 } })

    test('3. the waiting intro: the wizard makes his first idle beat at once, and 5 s after he appeared no frame is asked for', async ({ page }) => {
      await page.goto(URL_DEBUG)
      await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
      const seen = Date.now()
      // the first beat starts inside the burst (it used to start 4 to 9 s in, and the canvas was kept awake for it)
      await expect.poll(async () => (await hook(page)).wizard.clip, { timeout: 2500, intervals: [100] }).not.toBe('Idle')
      // no pointer moves: nothing stirs him again
      await page.waitForTimeout(Math.max(0, 5000 - (Date.now() - seen)))
      expect(await framesOver(page, 1500), 'frames asked for from 5 s to 6.5 s after the wizard appeared').toBe(0)
      const h = await hook(page)
      expect(`${h.phase}|${String(h.wizard.visible)}|${h.wizard.clip}`).toBe('intro|true|Idle')
    })

    test('3. after the summoning: 5 s after the intro has ended no frame is asked for', async ({ page }) => {
      await page.goto(URL_DEBUG)
      await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
      await page.locator('[data-magic-wizard]').click()
      await waitLive(page, 15_000)
      await page.waitForTimeout(5000)
      expect(await framesOver(page, 1500), 'frames asked for from 5 s to 6.5 s after the intro ended').toBe(0)
      expect((await hook(page)).dragon.visible).toBe(true)
    })
  })

  test.describe('5. never hidden because a clip owns him', () => {
    test.use({ viewport: { width: 1440, height: 900 } })

    /**
     * Jumps the page to `top` in the first frame the moment has come, then records every frame for `ms`. The
     * moment: 'startup', the landing clip of a visitor who comes back is playing; or a number, the dragon is on
     * its way to About and has started more Land clips than that (the touch-down of this flight).
     */
    const jumpAndWatch = (page: Page, when: 'startup' | number, top: number, ms: number): Promise<{ frames: number; bad: string[]; fired: boolean }> =>
      page.evaluate(
        ([moment, y, span]) =>
          new Promise<{ frames: number; bad: string[]; fired: boolean }>((done) => {
            const w = window as unknown as { __magic: MagicHook }
            const holds = (m: MagicHook): boolean =>
              moment === 'startup' ? m.phase === 'live' && m.dragon.visible && m.dragon.clip === 'Land' : m.dragon.target === 'about' && (m.dragon.counts.Land ?? 0) > moment
            let fired = -1
            let frames = 0
            const bad: string[] = []
            const started = performance.now()
            const tick = (): void => {
              const now = performance.now()
              const m = w.__magic
              if (fired < 0) {
                if (holds(m)) {
                  fired = now
                  window.scrollTo({ top: y, behavior: 'instant' })
                } else if (now - started > 20_000) {
                  done({ frames, bad, fired: false })
                  return
                }
              } else {
                frames++
                const d = m.dragon
                const b = d.box
                const top = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
                const inside = d.visible && b.w > 0 && b.x >= 0 && b.x + b.w <= window.innerWidth && b.y >= top && b.y + b.h <= window.innerHeight
                if (!inside && bad.length < 8) bad.push(`${String(Math.round(now - fired))} ms after the jump: visible ${String(d.visible)} ${d.stage}>${d.target} ${d.state} ${d.clip} cruising ${String(d.cruising)}`)
                if (now - fired > span) {
                  done({ frames, bad, fired: true })
                  return
                }
              }
              requestAnimationFrame(tick)
            }
            requestAnimationFrame(tick)
          }),
        [when, top, ms] as const,
      )

    test('a jump while the landing of a returning visitor still plays: he flies along at once, in view at every frame', async ({ page }) => {
      await page.goto(URL_DEBUG)
      const to = await middleOf(page, '#about [data-letter]')
      // the landing is a critical scene (nothing may cut its clip): the jump comes in its first frames
      const seen = await jumpAndWatch(page, 'startup', to, 3000)
      expect(seen.fired, 'the jump came during the landing').toBe(true)
      expect(seen.frames).toBeGreaterThan(60)
      expect(seen.bad, 'frames after the jump where he was not drawn whole in view').toEqual([])
      await settledAt(page, 'about')
      await shownAt(page)
    })

    test('a reversal late in a landing: the page jumps back while he touches down, and he is in view at every frame', async ({ page }) => {
      await page.goto(URL_DEBUG)
      await waitLive(page)
      await settledAt(page, 'home')
      await shownAt(page)
      const lands = await count(page, 'Land')
      await scrollToPerch(page, 'about')
      // the Land clip starts in the last fifth of the flight: that is when the page jumps back to the top
      const seen = await jumpAndWatch(page, lands, 0, 3500)
      expect(seen.fired, 'the jump came late in the landing').toBe(true)
      expect(seen.frames).toBeGreaterThan(60)
      expect(seen.bad, 'frames after the jump where he was not drawn whole in view').toEqual([])
      await settledAt(page, 'home')
      await shownAt(page)
    })
  })

  test('6. resized from 1440 to 390, the same page: the phone rules hold (no screen pass, a flight within 3 extra calls), and back again', async ({ page }) => {
    test.setTimeout(90_000)
    interface Calls { calls: number; extra: number; alive: number }
    const read = (): Promise<Calls> => page.evaluate(() => (window as unknown as { __magic: Calls }).__magic).then((m) => ({ calls: m.calls, extra: m.extra, alive: m.alive }))
    const atRest = (): Promise<number> =>
      expect
        .poll(async () => {
          const m = await read()
          return m.alive === 0 && m.calls > 0 ? m.extra : -1
        }, { timeout: 15_000 })
        .not.toBe(-1)
        .then(async () => (await read()).extra)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await shownAt(page)
    // desktop: the die-cut quad is the one extra call
    expect(await atRest(), 'extra draw calls at rest at 1440').toBe(1)
    await page.setViewportSize({ width: 390, height: 844 })
    await waitLive(page)
    await settledAt(page, 'home')
    await shownAt(page)
    expect(await atRest(), 'extra draw calls at rest after the resize to 390').toBe(0)
    expect((await hook(page)).dragon.size, 'the phone size').toBeLessThanOrEqual(100)
    const peak = page.evaluate(
      () =>
        new Promise<number>((done) => {
          let top = 0
          const end = performance.now() + 4000
          const tick = (): void => {
            top = Math.max(top, (window as unknown as { __magic: Calls }).__magic.extra)
            if (performance.now() < end) requestAnimationFrame(tick)
            else done(top)
          }
          tick()
        }),
    )
    await scrollToPerch(page, 'about')
    await settledAt(page, 'about')
    expect(await peak, 'extra draw calls at the peak of a flight after the resize').toBeLessThanOrEqual(3)
    // and back: the screen pass returns with the desktop layout
    await page.setViewportSize({ width: 1440, height: 900 })
    await waitLive(page)
    await scrollToPerch(page, 'about')
    await settledAt(page, 'about')
    await shownAt(page)
    expect(await atRest(), 'extra draw calls at rest back at 1440').toBe(1)
  })

  test('the wizard and the dragon free every bone texture when the layer is torn down', async ({ page }) => {
    await countBoneTextures(page)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await expect.poll(async () => (await hook(page)).wizard.visible, { timeout: 15_000 }).toBe(true)
    await page.waitForTimeout(500)
    const up = await readBones(page)
    expect(up.made, 'the wizard and the dragon were drawn (bone textures made)').toBeGreaterThan(1)
    expect(up.freed, 'none freed while they are up').toBe(0)
    expect((await hook(page)).wizard.instances).toBe(1)
    // the layer is torn down (reduced motion turned on: the stills take over and the rig is disposed)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect.poll(() => phase(page)).toBe('fallback')
    await expect.poll(async () => (await hook(page)).wizard.instances).toBe(0)
    await expect.poll(async () => (await readBones(page)).freed, { timeout: 5000, message: 'every bone texture that was made is freed' }).toBe(up.made)
  })
})

/**
 * Fix round 3 (GPT-6.2 Sol, 2026-12-07): calm with the graph panel open, the intro's marks keep their colour, a
 * rest that went stale or ended under the chat button is looked after, a layer that is rebuilt half way leaves no
 * model behind, and the one place where he may be out of sight on a still page is pinned.
 */
test.describe('fix round 3', () => {
  const WIDE = { width: 1440, height: 900 }
  test.use({ viewport: WIDE })

  test('1. the graph panel open at 1440: 5 s after the topic opened no frame is asked for', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await page.locator('[data-graph-stage]').scrollIntoViewIfNeeded()
    await scrollToSection(page, 'star-map')
    await settledAt(page, 'star-map')
    await expect(page.locator('[data-graph-shell]')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 })
    await page.locator('[data-graph-node="laravel"]').click()
    const panel = page.getByTestId('graph-panel-side')
    await expect(panel).toBeVisible()
    const opened = Date.now()
    await page.waitForTimeout(Math.max(0, 5000 - (Date.now() - opened)))
    // (the graph's own settle-in turn is not what this test measures: it is over, or it has not begun at this
    // scroll position and nothing here scrolls)
    await expect(page.locator('[data-graph-shell]')).not.toHaveAttribute('data-settle', 'turn', { timeout: 12_000 })
    // the panel used to stir him every 600 ms for as long as it was open
    expect(await framesOver(page, 1500), 'frames asked for from 5 s to 6.5 s after the panel opened').toBe(0)
    await expect(panel).toBeVisible()
    expect((await hook(page)).dragon.stage).toBe('star-map')
  })

  test.describe('the intro', () => {
    test.use({ storageState: WITH_INTRO })

    // Owner, 2026-12-07 (later the same day): no logo before the click at all; they burst out of the orb on the
    // cast. This was "before the cast every logo keeps its colour"; the floor now holds from the cast on.
    test('3. before the cast no logo is seen; once they have flown out of the orb every one keeps its colour: 0.85 opacity or more, no colour filter', async ({ page }) => {
      await page.goto(URL_DEBUG)
      await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
      const marks = page.locator('.magic-stage-copy [data-hero-word][data-logo]')
      await expect(marks).toHaveCount(12)
      await page.waitForTimeout(800)
      expect(await seenWords(page), 'none before the click').toBe(0)
      await page.locator('[data-magic-wizard]').click()
      await expect(page.locator('.magic-intro-bg.is-cast')).toHaveCount(1, { timeout: 10_000 })
      // read each one when its flight is over (the white layer itself fades as Frosty flies: its opacity is the
      // layer leaving, not the logo, so only the logo's own counts here)
      const seen = await marks.evaluateAll(async (els) => {
        await Promise.all(els.flatMap((el) => el.getAnimations().map((x) => x.finished.catch(() => undefined))))
        return els.map((el) => {
          const path = el.querySelector('path')
          const cs = getComputedStyle(path ?? el)
          return { logo: el.getAttribute('data-logo') ?? '', alpha: Number(getComputedStyle(el).opacity) * Number(cs.fillOpacity), fill: cs.fill, filter: getComputedStyle(el).filter, width: el.getBoundingClientRect().width }
        })
      })
      for (const m of seen) {
        expect(m.width, `${m.logo} is drawn`).toBeGreaterThan(10)
        expect(m.alpha, `${m.logo}: the owner's floor`).toBeGreaterThanOrEqual(0.85)
        expect(m.filter, `${m.logo}: softness only, no colour filter`).toMatch(/^(none|blur\([\d.]+px\))$/)
        expect(m.fill, `${m.logo}: its own colour`).not.toBe('rgb(0, 0, 0)')
      }
      expect(new Set(seen.map((m) => m.fill)).size, 'twelve brands, twelve colours').toBe(12)
    })
  })

  test('8. the layout changes under his rest (late content lands on his spot): he is looked after at once and rests in view again, on no text', async ({ page }) => {
    test.setTimeout(60_000)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await shownAt(page)
    await glide(page, await middleOf(page, '#about [data-letter]'))
    const ledge = page.locator('[data-rest-ledge="about"]')
    await expect(ledge).toHaveCount(1, { timeout: 8000 })
    await restsInView(page, 'on his rest in About')
    // the burst of his landing is over: nothing but the layout change can wake the canvas now
    await expect.poll(() => framesOver(page, 400), { timeout: 8000 }).toBe(0)
    const before = await ledge.boundingBox()
    // A block of text appears where he sits (content that arrives late), and the page re-measures as it does for
    // every layout change it knows of: a <details> that opens refreshes ScrollTrigger (src/motion/index.ts).
    await page.evaluate(() => {
      const r = document.querySelector('[data-rest-ledge]')?.getBoundingClientRect()
      if (!r) throw new Error('no rest')
      const block = document.createElement('p')
      block.dataset.testLate = ''
      block.textContent = 'Late content. '.repeat(30)
      block.style.cssText = `position:absolute;margin:0;left:${String(r.left + window.scrollX - 30)}px;top:${String(r.top + window.scrollY - 50)}px;width:${String(r.width + 60)}px`
      document.body.append(block)
      const details = document.querySelector<HTMLDetailsElement>('#experience details:not([open])')
      if (!details) throw new Error('no closed card')
      details.open = true
    })
    // he leaves the spot: drawn whole, in view, on no text (the new block counts), on a rest or a box
    await restsInView(page, 'after the layout changed under him')
    const late = await page.locator('[data-test-late]').boundingBox()
    const d = (await hook(page)).dragon
    if (!late || !before) throw new Error('no boxes')
    expect(intersects(d.box, late), `dragon ${JSON.stringify(d.box)} clear of the late content ${JSON.stringify(late)}`).toBe(false)
    const after = await ledge.boundingBox()
    expect(after && Math.hypot(after.x - before.x, after.y - before.y), 'his rest moved').toBeGreaterThan(20)
    // and then the canvas is calm again
    await expect.poll(() => framesOver(page, 400), { timeout: 8000 }).toBe(0)
  })

  test('8. a rest that ends under fixed page UI (it appears over the spot while he lands, as the chat hint does): he is not left hidden, he moves clear of it', async ({ page }) => {
    test.setTimeout(60_000)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await shownAt(page)
    // The moment the director puts his rest down, a fixed box he may never be drawn over ([data-magic-avoid], what
    // the chat widget carries) covers that very spot: it was free when it was chosen. Once only.
    await page.evaluate(() => {
      const cover = document.createElement('div')
      cover.dataset.testCover = ''
      cover.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none'
      document.body.append(cover)
      const watch = new MutationObserver(() => {
        const r = document.querySelector('[data-rest-ledge]')?.getBoundingClientRect()
        if (!r || r.width === 0) return
        watch.disconnect()
        cover.dataset.magicAvoid = ''
        cover.style.cssText = `position:fixed;pointer-events:none;left:${String(r.left)}px;top:${String(r.top)}px;width:${String(r.width)}px;height:${String(r.height)}px`
      })
      watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] })
    })
    await glide(page, await middleOf(page, '#about [data-letter]'))
    const cover = page.locator('[data-test-cover][data-magic-avoid]')
    await expect(cover, 'the cover landed on his rest').toHaveCount(1, { timeout: 8000 })
    // measured where he landed, his drawn box is over it, so he is not drawn there. He used to stay that way.
    await restsInView(page, 'clear of the cover')
    const box = await cover.boundingBox()
    const d = (await hook(page)).dragon
    if (!box) throw new Error('no cover box')
    expect(intersects(d.box, box), `dragon ${JSON.stringify(d.box)} clear of ${JSON.stringify(box)}`).toBe(false)
    expect(d.visible).toBe(true)
    // one retry, then a still: the canvas is calm again
    await expect.poll(() => framesOver(page, 400), { timeout: 8000 }).toBe(0)
  })

  test('10. the layer rebuilt in the middle of a load, a flight and the intro: no model is left behind, and the renderer holds no more than before', async ({ page }) => {
    test.setTimeout(150_000)
    const NARROW = { width: 390, height: 844 }
    const memory = (): Promise<{ geometries: number; textures: number; models: string }> =>
      page.evaluate(() => (window as unknown as { __magic: { memory: { geometries: number; textures: number; models: string } } }).__magic.memory)
    /** Live at 1440 in the hero, both characters drawn, and their burst over. */
    const settledHome = async (): Promise<void> => {
      await page.evaluate(() => {
        window.scrollTo({ top: 0, behavior: 'instant' })
      })
      await waitLive(page)
      await settledAt(page, 'home')
      await shownAt(page)
      await expect.poll(async () => (await hook(page)).wizard.visible, { timeout: 15_000 }).toBe(true)
      await expect.poll(() => framesOver(page, 400), { timeout: 12_000 }).toBe(0)
    }
    // every model takes a moment to arrive, so a resize can land in the middle of a load
    await page.route('**/models/*.glb*', async (route) => {
      await new Promise((done) => setTimeout(done, 500))
      await route.continue()
    })
    // during the load: the first rig is cancelled while its models are on their way, and the phone rig after it too
    const wide = page.waitForRequest(/\/models\/dragon\.glb/)
    await page.goto(URL_DEBUG)
    await wide
    const narrow = page.waitForRequest(/\/models\/dragon-mobile\.glb/)
    await page.setViewportSize(NARROW)
    await narrow
    await page.setViewportSize(WIDE)
    await settledHome()
    const DESKTOP = '/models/dragon.glb:1,/models/spellbook.glb:2,/models/staff.glb:1,/models/wizard.glb:1'
    // (the cancelled loads give their models back when they arrive)
    await expect.poll(async () => (await memory()).models.replace(/\?v=\w+/g, ''), { timeout: 10_000, message: 'only the models of the rig that is up, each held once (the spellbook by both characters)' }).toBe(DESKTOP)
    const base = await memory()
    expect(base.geometries, 'the characters are drawn').toBeGreaterThan(2)

    // during a flight
    const flights = await count(page, 'TakeOff')
    await scrollToPerch(page, 'about')
    await expect.poll(async () => (await hook(page)).dragon.target, { timeout: 8000, intervals: [50] }).toBe('about')
    expect(await count(page, 'TakeOff')).toBeGreaterThanOrEqual(flights)
    await page.setViewportSize(NARROW)
    await page.waitForTimeout(150)
    await page.setViewportSize(WIDE)
    await settledHome()
    await expect.poll(memory, { timeout: 10_000, message: 'after a rebuild in the middle of a flight' }).toEqual(base)

    // during the intro (Replay brings the white layer and the waiting wizard back)
    await page.getByRole('button', { name: 'Replay the magic' }).click()
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    await page.setViewportSize(NARROW)
    await page.waitForTimeout(150)
    await page.setViewportSize(WIDE)
    await settledHome()
    await expect.poll(async () => (await memory()).models.replace(/\?v=\w+/g, ''), { timeout: 10_000, message: 'after a rebuild in the middle of the intro' }).toBe(DESKTOP)
    expect((await hook(page)).wizard.instances).toBe(1)
    // The intro drew the wizard's orb glow, the page's first sprite. three.js keeps one geometry that every sprite
    // shares for the life of the page (objects/Sprite.js, a module-level `_geometry`): it is uploaded once and is
    // nobody's to dispose. So from here the count may be one geometry higher than before the intro, once, and it
    // must not move again: the same numbers after another rebuild in the middle of an intro.
    const afterIntro = await memory()
    expect(afterIntro.textures, 'no texture left behind').toBe(base.textures)
    expect(afterIntro.geometries - base.geometries, 'at most the one geometry all sprites share').toBeLessThanOrEqual(1)
    expect(afterIntro.geometries).toBeGreaterThanOrEqual(base.geometries)
    await page.getByRole('button', { name: 'Replay the magic' }).click()
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    await page.setViewportSize(NARROW)
    await page.waitForTimeout(150)
    await page.setViewportSize(WIDE)
    await settledHome()
    await expect.poll(memory, { timeout: 10_000, message: 'a second rebuild in the middle of the intro adds nothing' }).toEqual(afterIntro)
  })

  // Not a defect (round 2 report, accepted): where the screen has no free spot he waits at the section's box, out
  // of sight, and the canvas is calm. The Knowledge graph fills the screen at 1440 and is never covered. Pinned here.
  test('Knowledge at 1440, the graph filling the screen: no free spot, so he waits at the section box out of sight, calm, and is back with the next scroll', async ({ page }) => {
    test.setTimeout(60_000)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    const top = await middleOf(page, '[data-graph-stage]')
    await glide(page, top, 40)
    await page.waitForTimeout(6000)
    const d = (await hook(page)).dragon
    expect(`${d.stage}|${d.target}|${String(d.cruising)}|${String(d.visible)}`, 'at the Knowledge box, at rest, not drawn').toBe('star-map||false|false')
    // his box is the section's own, above the screen; no rest was made on the graph
    const where = await page.evaluate(() => {
      const box = document.querySelector('[data-stage="star-map"]')?.getBoundingClientRect()
      const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
      const graph = document.querySelector('[data-graph-stage]')?.getBoundingClientRect()
      return { boxTop: box?.top ?? 0, header, graph: graph ? (Math.min(graph.bottom, window.innerHeight) - Math.max(graph.top, header)) / (window.innerHeight - header) : 0, rests: document.querySelectorAll('[data-rest-ledge="star-map"]').length }
    })
    expect(where.boxTop, 'his box starts above the visible area').toBeLessThan(where.header)
    expect(where.graph, 'the graph fills the visible area').toBeGreaterThan(0.9)
    expect(where.rests, 'no rest on the graph').toBe(0)
    expect(await framesOver(page, 1500), 'calm while he waits').toBe(0)
    // the next scroll brings his box back into view, and him with it
    await glide(page, top - 520, 14)
    await restsInView(page, 'after the next scroll')
    expect((await hook(page)).dragon.stage).toBe('star-map')
  })
})

/**
 * Fix round 4 (GPT-6.2 Sol, 2026-12-07): on a calm page nothing draws, so a layout change that no resize and no
 * ScrollTrigger refresh reports left him where the last frame drew him. The boxes that matter are watched now
 * (the chat widget, his own box, the page's height) and he is looked at once more when they have settled.
 */
test.describe('fix round 4', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  /** Test-only: holds back the chat hint (the widget shows it 1.8 s after the page opens) until window.__hint() is called. */
  const holdHint = async (page: Page): Promise<void> => {
    await page.addInitScript(() => {
      const w = window as unknown as { __hint?: () => void }
      const real = window.setTimeout.bind(window)
      const held: (() => void)[] = []
      w.__hint = () => {
        for (const fn of held.splice(0)) fn()
      }
      window.setTimeout = ((fn: TimerHandler, ms?: number, ...rest: unknown[]) => {
        if (ms === 1800 && typeof fn === 'function') {
          held.push(fn as () => void)
          return 0
        }
        return real(fn, ms, ...rest)
      }) as typeof window.setTimeout
    })
  }

  test('2. the chat hint opens over him on a calm page, then folds away: he stays in view and off the widget', async ({ page }) => {
    test.setTimeout(90_000)
    await holdHint(page)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await shownAt(page)
    await expect.poll(() => framesOver(page, 400), { timeout: 12_000, message: 'the canvas is calm' }).toBe(0)
    const widget = page.locator('[data-magic-avoid]').first()
    const hint = page.getByRole('button', { name: 'Talk with my AI' })
    await expect(hint, 'the hint is held back').toHaveCount(0)
    const before = (await hook(page)).dragon
    expect(before.visible).toBe(true)
    // The widget (the round button alone so far) is put right beside him. It is fixed: moving it changes no
    // layout and no size. Its hint opens to the left of the button, which is over him.
    await widget.evaluate((el, b) => {
      const button = el.querySelector('[aria-controls="chat-panel"]')?.getBoundingClientRect()
      if (!button) throw new Error('no chat button')
      const w = el as HTMLElement
      w.style.setProperty('right', `${String(window.innerWidth - (b.x + b.w + 10 + button.width))}px`)
      w.style.setProperty('bottom', `${String(window.innerHeight - (b.y + b.h * 0.55 + button.height / 2))}px`)
    }, before.box)
    const beside = await widget.boundingBox()
    if (!beside) throw new Error('no widget box')
    expect(intersects(before.box, beside), 'the button alone is beside him, not over him').toBe(false)
    expect(await framesOver(page, 600), 'still calm: nothing has changed size').toBe(0)

    // the hint comes up, on a page where nothing else happens
    await page.evaluate(() => {
      ;(window as unknown as { __hint: () => void }).__hint()
    })
    await expect(hint).toBeVisible()
    const open = await widget.boundingBox()
    if (!open) throw new Error('no widget box')
    expect(intersects(before.box, open), `the opened hint ${JSON.stringify(open)} is over where he was drawn ${JSON.stringify(before.box)}`).toBe(true)
    // he is looked at again and moves clear: drawn whole, in view, on no text, off the widget
    await expect
      .poll(
        async () => {
          const d = (await hook(page)).dragon
          const p = await insideStage(page)
          const box = await widget.boundingBox()
          if (!box) return 'no widget box'
          return !d.cruising && d.target === '' && d.state !== 'travel' && p.visible && p.ok && !intersects(d.box, box) ? 'ok' : `${d.target}|${d.state}|${p.detail}|over the widget ${String(intersects(d.box, box))}`
        },
        { timeout: 10_000, message: 'in view and off the widget after the hint opened' },
      )
      .toBe('ok')
    await expect.poll(() => framesOver(page, 400), { timeout: 8000, message: 'calm again' }).toBe(0)

    // past the hero the hint folds into the button: he follows the page and rests in view, off the widget
    await glide(page, await middleOf(page, '#about [data-letter]'))
    await expect(hint).toBeHidden()
    await restsInView(page, 'after the hint folded')
    const folded = await widget.boundingBox()
    const after = (await hook(page)).dragon
    if (!folded) throw new Error('no widget box')
    expect(after.visible).toBe(true)
    expect(intersects(after.box, folded), `dragon ${JSON.stringify(after.box)} clear of the folded widget ${JSON.stringify(folded)}`).toBe(false)
    await expect.poll(() => framesOver(page, 400), { timeout: 8000 }).toBe(0)
  })

  test('2. the page grows above his perch with no resize and no refresh (late content): he is drawn on his perch where it is now', async ({ page }) => {
    test.setTimeout(60_000)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await shownAt(page)
    await expect.poll(() => framesOver(page, 400), { timeout: 12_000, message: 'the canvas is calm' }).toBe(0)
    /** His feet, measured from the bottom left corner of his perch. */
    const onPerch = (): Promise<{ dx: number; dy: number; top: number }> =>
      page.evaluate(() => {
        const d = (window as unknown as { __magic: MagicHook }).__magic.dragon
        const r = document.querySelector('[data-stage="home"]')?.getBoundingClientRect()
        if (!r) throw new Error('no perch')
        return { dx: Math.round(d.x - r.left), dy: Math.round(d.y - r.bottom), top: Math.round(r.top) }
      })
    const before = await onPerch()
    // a block arrives above the hero: everything under it, his perch too, moves 90 px down
    await page.evaluate(() => {
      const hero = document.getElementById('home')
      if (!hero?.parentElement) throw new Error('no hero')
      const block = document.createElement('div')
      block.dataset.testLate = ''
      block.style.setProperty('height', '90px')
      hero.parentElement.insertBefore(block, hero)
    })
    expect((await onPerch()).top - before.top, 'his perch moved down').toBe(90)
    // he goes down with it (left where he was drawn, his feet would be 90 px too high on it: dy 90 less)
    await expect
      .poll(async () => {
        const now = await onPerch()
        return Math.abs(now.dx - before.dx) <= 3 && Math.abs(now.dy - before.dy) <= 20 ? 'ok' : `feet ${JSON.stringify(now)} against ${JSON.stringify(before)}`
      }, { timeout: 6000, message: 'his feet went down with the perch' })
      .toBe('ok')
    await restsInView(page, 'on his perch after the page grew above it')
    await expect.poll(() => framesOver(page, 400), { timeout: 8000 }).toBe(0)
    // and that is the place the layout gives him: a window resize (the look that was always taken) puts him nowhere else
    const settled = await onPerch()
    await page.evaluate(() => window.dispatchEvent(new Event('resize')))
    await page.waitForTimeout(1500)
    await expect.poll(() => framesOver(page, 400), { timeout: 8000 }).toBe(0)
    const again = await onPerch()
    expect(Math.abs(again.dx - settled.dx) <= 2 && Math.abs(again.dy - settled.dy) <= 2, `a resize leaves him where the watch put him: ${JSON.stringify(again)} against ${JSON.stringify(settled)}`).toBe(true)
  })
})

/**
 * Round 5, A5 (GPT-6.2 Sol re-review, 2026-12-07): on a calm page he is looked at again also when his seat moves
 * with nothing resized, and when something he may not be drawn over appears where he sits. No per-frame watch:
 * the seat's place is observed, and the page's own layout events (a card opening, a panel, late fonts) ask once.
 */
test.describe('round 5: a calm Frosty and layout changes', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  const calm = (page: Page, message = 'the canvas is calm'): Promise<void> => expect.poll(() => framesOver(page, 400), { timeout: 12_000, message }).toBe(0)

  test('A5. an Experience card opens above him while he rests: he is looked at again and rests in view, on no text', async ({ page }) => {
    test.setTimeout(90_000)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await shownAt(page)
    // the first closed card at the top of the screen, the cards under it and his box below
    const y = await page.locator('#experience details:not([open])').first().evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY - 140))
    await glide(page, y, 40)
    await restsInView(page, 'in Experience')
    await calm(page)
    const before = await hook(page)
    // by keyboard: a pointer near him would stir him anyway
    const grew = await page.locator('#experience details:not([open])').first().evaluate((el) => {
      const d = el as HTMLDetailsElement
      d.dataset.testCard = ''
      const h = d.getBoundingClientRect().height
      d.querySelector('summary')?.focus({ preventScroll: true })
      return h
    })
    const card = page.locator('[data-test-card]')
    const scrollBefore = await page.evaluate(() => window.scrollY)
    await page.keyboard.press('Enter')
    await expect(card).toHaveAttribute('open', '')
    expect(await card.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(grew + 40)
    // he is looked at again: frames are drawn, and he ends at rest, whole, in view, on no text
    await expect.poll(async () => (await hook(page)).frames, { timeout: 3000, message: 'the canvas was woken' }).toBeGreaterThan(before.frames)
    await restsInView(page, 'after the card opened above him')
    await calm(page, 'calm again')
    expect(await page.evaluate(() => window.scrollY), 'the page was not scrolled by it').toBe(scrollBefore)
  })

  test('A5. his perch moves and nothing changes size (the page reflows around it): he is drawn on it where it is now', async ({ page }) => {
    test.setTimeout(60_000)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await shownAt(page)
    await calm(page)
    const onPerch = (): Promise<{ dx: number; dy: number; top: number; left: number }> =>
      page.evaluate(() => {
        const d = (window as unknown as { __magic: MagicHook }).__magic.dragon
        const r = document.querySelector('[data-stage="home"]')?.getBoundingClientRect()
        if (!r) throw new Error('no perch')
        return { dx: Math.round(d.x - r.left), dy: Math.round(d.y - r.bottom), top: Math.round(r.top), left: Math.round(r.left) }
      })
    const before = await onPerch()
    const sizes = (): Promise<string> =>
      page.evaluate(() => [document.body, document.querySelector('[data-stage="home"]'), document.querySelector('[data-magic-avoid]')].map((el) => (el ? `${String(el.clientWidth)}x${String(el.clientHeight)}` : '')).join(' '))
    const sizesBefore = await sizes()
    // his perch is shifted 60 px to the left and 40 px up, in place: no element changes size, the page does not
    // scroll, nothing is resized
    await page.evaluate(() => {
      const perch = document.querySelector<HTMLElement>('[data-stage="home"]')
      if (!perch) throw new Error('no perch')
      perch.style.setProperty('translate', '-60px -40px')
    })
    expect(await sizes(), 'nothing changed size').toBe(sizesBefore)
    const moved = await onPerch()
    expect({ x: moved.left - before.left, y: moved.top - before.top }, 'his perch moved').toEqual({ x: -60, y: -40 })
    await expect
      .poll(async () => {
        const now = await onPerch()
        return Math.abs(now.dx - before.dx) <= 3 && Math.abs(now.dy - before.dy) <= 3 ? 'ok' : `feet ${JSON.stringify(now)} against ${JSON.stringify(before)}`
      }, { timeout: 6000, message: 'his feet went with the perch' })
      .toBe('ok')
    await calm(page, 'calm again')
  })

  test('A5. fixed page UI that was not on the page appears over him while he sits calm: he moves clear of it', async ({ page }) => {
    test.setTimeout(60_000)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await shownAt(page)
    await calm(page)
    const start = await hook(page)
    const before = start.dragon
    expect(before.visible).toBe(true)
    // a panel he may never be drawn over ([data-magic-avoid], what the chat widget carries) mounts over his body
    await page.evaluate((b) => {
      const panel = document.createElement('div')
      panel.dataset.testPanel = ''
      panel.dataset.magicAvoid = ''
      panel.style.cssText = `position:fixed;pointer-events:none;left:${String(b.x + b.w * 0.25)}px;top:${String(b.y + b.h * 0.25)}px;width:${String(b.w * 0.5)}px;height:${String(b.h * 0.5)}px`
      document.body.append(panel)
    }, before.box)
    const panel = page.locator('[data-test-panel]')
    const box = await panel.boundingBox()
    if (!box) throw new Error('no panel box')
    expect(intersects(before.box, box), 'the panel is over where he was drawn').toBe(true)
    await expect
      .poll(
        async () => {
          const d = (await hook(page)).dragon
          const p = await insideStage(page)
          return !d.cruising && d.target === '' && d.state !== 'travel' && p.ok && !(d.visible && intersects(d.box, box)) && (await hook(page)).frames > start.frames ? 'ok' : `${d.target}|${d.state}|${p.detail}|over the panel ${String(d.visible && intersects(d.box, box))}|frames ${String((await hook(page)).frames - start.frames)}`
        },
        { timeout: 10_000, message: 'looked at again and clear of the panel' },
      )
      .toBe('ok')
    await calm(page, 'calm again')
    // and when it goes away again he is looked at once more (a still: the canvas goes calm after it)
    const frames = (await hook(page)).frames
    await panel.evaluate((el) => {
      el.remove()
    })
    await expect.poll(async () => (await hook(page)).frames, { timeout: 3000, message: 'looked at again when it went' }).toBeGreaterThan(frames)
    await restsInView(page, 'after the panel went')
    await calm(page, 'calm after the panel went')
  })
})

/**
 * Round 5, part B (owner, 2026-12-07): a tap on Frosty, or the Pet button, makes him breathe icy blue fire: the
 * IceBreath clip, a short frost flame of particles from his mouth (blue and its pale tint, MagicEffects.flame), and
 * its sound. Then he settles: the canvas is calm again within 5 s. The flame stays inside the effects budget of
 * .bossku/DESIGN.md (desktop 8 extra draw calls and 700 particles, phone 3 and 120).
 */
test.describe('round 5: Frosty breathes icy fire when he is tapped', () => {
  interface Breath {
    /** ms from the tap to the last frame the layer drew */
    lastFrame: number
    peakExtra: number
    peakAlive: number
    /** ms from the tap to the first and to the last frame with a live particle */
    flameFrom: number
    flameTo: number
  }
  const calm = (page: Page, message = 'the canvas is calm'): Promise<void> => expect.poll(() => framesOver(page, 400), { timeout: 12_000, message }).toBe(0)
  /** Starts a per-frame record of the layer (window.__breath) from now: the tap follows at once. */
  const record = (page: Page): Promise<void> =>
    page.evaluate(() => {
      interface Live {
        frames: number
        extra: number
        alive: number
      }
      const w = window as unknown as { __magic: Live; __breath: Breath }
      const t0 = performance.now()
      const out: Breath = { lastFrame: 0, peakExtra: 0, peakAlive: 0, flameFrom: -1, flameTo: -1 }
      w.__breath = out
      let frames = w.__magic.frames
      const tick = (): void => {
        const m = w.__magic
        const t = performance.now() - t0
        if (m.frames !== frames) {
          frames = m.frames
          out.lastFrame = t
          out.peakExtra = Math.max(out.peakExtra, m.extra)
          out.peakAlive = Math.max(out.peakAlive, m.alive)
          if (m.alive > 0) {
            if (out.flameFrom < 0) out.flameFrom = t
            out.flameTo = t
          }
        }
        if (t < 9000) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
  const readBreath = (page: Page): Promise<Breath> => page.evaluate(() => (window as unknown as { __breath: Breath }).__breath)
  const sideways = (page: Page): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

  test('desktop, a click on him: the IceBreath clip, a frost flame for about a second, its sound once, calm within 5 s, inside the budget (8 extra calls, 700 particles)', async ({ browser }) => {
    test.setTimeout(60_000)
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await calm(page)
    const before = await hook(page)
    expect(before.dragon.visible).toBe(true)
    expect(await readAudio(page), 'silent so far').toEqual({ contexts: 0, starts: 0 })
    await record(page)
    // the chest: below the head, above the feet
    await page.mouse.click(before.dragon.x, before.dragon.y - before.dragon.size * 0.35)
    await expect.poll(() => count(page, 'IceBreath'), { message: 'the IceBreath clip plays' }).toBe((before.dragon.counts.IceBreath ?? 0) + 1)
    await expect.poll(async () => (await hook(page)).particles, { timeout: 4000, message: 'the frost flame is emitted' }).toBeGreaterThan(before.particles + 20)
    await expect.poll(async () => (await readSound(page)).played.breath).toBe(1)
    expect((await readAudio(page)).starts).toBeGreaterThan(0)
    await page.waitForTimeout(6000)
    const b = await readBreath(page)
    expect(b.lastFrame, `the last frame was drawn ${String(Math.round(b.lastFrame))} ms after the tap`).toBeLessThanOrEqual(5000)
    expect(b.lastFrame, 'he did answer').toBeGreaterThan(1500)
    expect(await framesOver(page, 500), 'and it stays calm').toBe(0)
    expect(b.peakAlive, 'a real flame').toBeGreaterThan(15)
    expect(b.peakAlive, 'particles alive at the peak').toBeLessThanOrEqual(700)
    expect(b.peakExtra, 'extra draw calls at the peak').toBeLessThanOrEqual(8)
    expect(b.flameTo - b.flameFrom, `the flame was on screen for ${String(Math.round(b.flameTo - b.flameFrom))} ms`).toBeLessThanOrEqual(1250)
    expect(b.flameTo - b.flameFrom).toBeGreaterThan(400)
    expect((await readSound(page)).played, 'one breath sound, nothing else').toEqual({ cast: 0, potion: 0, breath: 1, sneeze: 0 })
    expect((await hook(page)).dragon.counts.IceBreath, 'one breath').toBe((before.dragon.counts.IceBreath ?? 0) + 1)
    // he is back where he sat, drawn whole, on no text
    await settledAt(page, 'home')
    await shownAt(page)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await ctx.close()
  })

  test('keyboard: Enter on "Pet Frosty" makes him breathe too, with its sound, and the canvas goes calm within 5 s', async ({ browser }) => {
    test.setTimeout(60_000)
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await calm(page)
    await page.locator('#home').getByRole('link', { name: 'View projects' }).focus()
    await page.keyboard.press('Tab')
    const pet = page.getByRole('button', { name: 'Pet Frosty' })
    await expect(pet).toBeFocused()
    await calm(page)
    const before = await hook(page)
    await record(page)
    await page.keyboard.press('Enter')
    await expect.poll(() => count(page, 'IceBreath')).toBe((before.dragon.counts.IceBreath ?? 0) + 1)
    await expect.poll(async () => (await hook(page)).particles, { timeout: 4000 }).toBeGreaterThan(before.particles + 20)
    await expect.poll(async () => (await readSound(page)).played.breath).toBe(1)
    await page.waitForTimeout(6000)
    const b = await readBreath(page)
    expect(b.lastFrame, `the last frame was drawn ${String(Math.round(b.lastFrame))} ms after Enter`).toBeLessThanOrEqual(5000)
    expect(b.peakExtra).toBeLessThanOrEqual(8)
    expect(b.peakAlive).toBeLessThanOrEqual(700)
    await ctx.close()
  })

  test('phone, a tap on him: the same breath, smaller, inside the phone budget (3 extra calls, 120 particles), calm within 5 s, no sideways scroll', async ({ browser }) => {
    test.setTimeout(60_000)
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
    const page = await ctx.newPage()
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    await firstTouch(page)
    await waitLive(page)
    await settledAt(page, 'home')
    // the hero's stage box is below the fold on a phone: bring it whole onto the screen, so he is drawn
    await page.evaluate(() => {
      const box = document.querySelector('[data-stage="home"]')?.getBoundingClientRect()
      if (box) window.scrollBy(0, box.bottom - window.innerHeight + 24)
    })
    await settledAt(page, 'home')
    await shownAt(page)
    await calm(page)
    const before = await hook(page)
    expect(before.dragon.visible).toBe(true)
    await record(page)
    await page.touchscreen.tap(before.dragon.x, before.dragon.y - before.dragon.size * 0.35)
    await expect.poll(() => count(page, 'IceBreath'), { message: 'the IceBreath clip plays' }).toBe((before.dragon.counts.IceBreath ?? 0) + 1)
    await expect.poll(async () => (await hook(page)).particles, { timeout: 4000, message: 'the frost flame is emitted' }).toBeGreaterThan(before.particles + 8)
    await expect.poll(async () => (await readSound(page)).played.breath).toBe(1)
    await page.waitForTimeout(6000)
    const b = await readBreath(page)
    expect(b.lastFrame, `the last frame was drawn ${String(Math.round(b.lastFrame))} ms after the tap`).toBeLessThanOrEqual(5000)
    expect(await framesOver(page, 500), 'and it stays calm').toBe(0)
    expect(b.peakAlive, 'a real flame').toBeGreaterThan(6)
    expect(b.peakAlive, 'particles alive at the peak').toBeLessThanOrEqual(120)
    expect(b.peakExtra, 'extra draw calls at the peak').toBeLessThanOrEqual(3)
    expect(b.flameTo - b.flameFrom, 'the flame is short').toBeLessThanOrEqual(1250)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await ctx.close()
  })

  test('muted: he still breathes, in silence', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    await spyAudio(page)
    await page.addInitScript(() => {
      window.localStorage.setItem('magic:sound', 'off')
    })
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await calm(page)
    const before = await hook(page)
    await page.mouse.click(before.dragon.x, before.dragon.y - before.dragon.size * 0.35)
    await expect.poll(async () => (await hook(page)).particles, { timeout: 5000 }).toBeGreaterThan(before.particles + 20)
    await page.waitForTimeout(1500)
    expect((await readAudio(page)).starts, 'nothing reaches the audio graph').toBe(0)
    expect((await readSound(page)).played.breath).toBe(0)
    await ctx.close()
  })
})

/**
 * Round 6, A4 (GPT review of round 5): on a slow device the breath must take the time it takes on a fast one. The
 * canvas caps a frame's step at 1/20 s, so at 8 frames a second the 2 s IceBreath clip took about 5 s and the
 * answer kept the canvas alive for about 8. A tap's answer now runs on the wall clock, with a deadline that ends
 * it whatever the frame rate. The slow device is made by holding every animation frame back (e2e/helpers.ts,
 * throttleFrames): each loop of the page, the canvas included, then runs at that rate.
 */
test.describe('round 6: the icy breath on a slow device', () => {
  interface Slow {
    /** ms from the tap to the last frame the layer drew, and how many it drew */
    lastFrame: number
    frames: number
    /** ms from the tap to the first and the last moment the IceBreath clip was the one playing */
    clipFrom: number
    clipTo: number
    /** ms from the tap to the first and the last moment a particle was alive */
    flameFrom: number
    flameTo: number
  }
  const calm = (page: Page, message = 'the canvas is calm'): Promise<void> => expect.poll(() => framesOver(page, 400), { timeout: 12_000, message }).toBe(0)
  /** Records the layer from now on a timer (the frames themselves are held back): window.__slow. */
  const record = (page: Page): Promise<void> =>
    page.evaluate(() => {
      interface Live {
        frames: number
        alive: number
        dragon: { clip: string }
      }
      const w = window as unknown as { __magic: Live; __slow: Slow }
      const t0 = performance.now()
      const out: Slow = { lastFrame: 0, frames: 0, clipFrom: -1, clipTo: -1, flameFrom: -1, flameTo: -1 }
      w.__slow = out
      let frames = w.__magic.frames
      const timer = setInterval(() => {
        const m = w.__magic
        const t = performance.now() - t0
        if (m.frames !== frames) {
          out.frames += m.frames - frames
          frames = m.frames
          out.lastFrame = t
        }
        if (m.dragon.clip === 'IceBreath') {
          if (out.clipFrom < 0) out.clipFrom = t
          out.clipTo = t
        }
        if (m.alive > 0) {
          if (out.flameFrom < 0) out.flameFrom = t
          out.flameTo = t
        }
        if (t > 9000) clearInterval(timer)
      }, 8)
    })
  const readSlow = (page: Page): Promise<Slow> => page.evaluate(() => (window as unknown as { __slow: Slow }).__slow)

  for (const { fps, gap } of [
    { fps: 8, gap: 125 },
    { fps: 2, gap: 500 },
  ]) {
    test(`at ${String(fps)} frames a second a tap on him: the breath runs on the wall clock and the canvas is calm within 5 s`, async ({ browser }) => {
      test.setTimeout(90_000)
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const page = await ctx.newPage()
      await throttleFrames(page)
      await spyAudio(page)
      await page.goto(URL_DEBUG)
      await waitLive(page)
      await settledAt(page, 'home')
      await calm(page)
      const before = await hook(page)
      expect(before.dragon.visible).toBe(true)
      await slowFrames(page, gap)
      await page.waitForTimeout(gap + 200)
      await record(page)
      await page.mouse.click(before.dragon.x, before.dragon.y - before.dragon.size * 0.35)
      await page.waitForTimeout(7500)
      const s = await readSlow(page)
      expect((await hook(page)).dragon.counts.IceBreath, 'he breathed, once').toBe((before.dragon.counts.IceBreath ?? 0) + 1)
      expect(s.frames, 'frames were drawn').toBeGreaterThan(3)
      expect(s.frames / (s.lastFrame / 1000), 'the device was slow (frames a second)').toBeLessThanOrEqual(fps * 1.35)
      expect(s.lastFrame, `the last frame was drawn ${String(Math.round(s.lastFrame))} ms after the tap`).toBeLessThanOrEqual(5000)
      if (fps >= 4) {
        // the 2 s clip (less the 0.25 s its end is blended away) and the 1.18 s flame take their own time, give or take a frame
        expect(s.clipFrom, 'the clip was played').toBeGreaterThan(0)
        expect(s.clipTo - s.clipFrom, `the IceBreath clip played for ${String(Math.round(s.clipTo - s.clipFrom))} ms`).toBeLessThanOrEqual(2000 + 2 * gap)
        expect(s.clipTo - s.clipFrom).toBeGreaterThan(1200)
        expect(s.flameFrom, 'the flame was drawn').toBeGreaterThan(0)
        expect(s.flameTo - s.flameFrom, `the flame was on screen for ${String(Math.round(s.flameTo - s.flameFrom))} ms`).toBeLessThanOrEqual(1250 + 2 * gap)
        expect((await readSound(page)).played.breath, 'its sound, once').toBe(1)
      }
      // it is over: he sits as he sat, and nothing more is drawn
      const after = await hook(page)
      expect(after.dragon.state, 'his answer is over').toBe('rest')
      expect(after.dragon.clip, 'back in his rest loop').toBe('SitIdle')
      expect(await framesOver(page, 1200), 'and it stays calm').toBe(0)
      await slowFrames(page, 0)
      await settledAt(page, 'home')
      await shownAt(page)
      await ctx.close()
    })
  }

  /**
   * Round 7 (GPT pre-deploy review): asleep at Contact his answer was WakeUp, the breath, a wait and lying down
   * again, about 7.2 s by its own clips, and the deadline followed that length (7.5 s). The answer from sleep is
   * now short enough for the burst, and the deadline is never later than 4.3 s after the tap, whatever its clips.
   */
  const asleepAtContact = async (page: Page): Promise<MagicHook> => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await page.evaluate(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
    })
    await settledAt(page, 'contact', 20_000)
    await expect.poll(async () => (await hook(page)).dragon.clip, { timeout: 15_000, message: 'he falls asleep' }).toBe('SleepIdle')
    await calm(page)
    const before = await hook(page)
    expect(before.dragon.visible).toBe(true)
    expect(before.dragon.state, 'asleep').toBe('sleep')
    return before
  }

  for (const { fps, gap } of [
    { fps: 60, gap: 0 },
    { fps: 8, gap: 125 },
    { fps: 2, gap: 500 },
  ]) {
    test(`asleep at Contact, at ${String(fps)} frames a second: a tap wakes him, he breathes and lies down again, and no frame is drawn 5 s after the tap`, async ({ browser }) => {
      test.setTimeout(120_000)
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const page = await ctx.newPage()
      await throttleFrames(page)
      await spyAudio(page)
      const before = await asleepAtContact(page)
      if (gap) {
        await slowFrames(page, gap)
        await page.waitForTimeout(gap + 200)
      }
      // (never the sneeze: the dice fall on the breath for this tap, wherever on him it lands)
      await page.evaluate(() => {
        const real = Math.random
        const t0 = performance.now()
        Math.random = () => (performance.now() < t0 + 400 ? 0.9 : real())
      })
      await record(page)
      const box = before.dragon.meshBox
      await page.mouse.click(box.x + box.w / 2, box.y + box.h / 2)
      await expect.poll(() => count(page, 'WakeUp'), { message: 'the tap wakes him' }).toBe((before.dragon.counts.WakeUp ?? 0) + 1)
      await page.waitForTimeout(7800)
      const s = await readSlow(page)
      expect(s.frames, 'frames were drawn').toBeGreaterThan(3)
      if (gap) expect(s.frames / (s.lastFrame / 1000), 'the device was slow (frames a second)').toBeLessThanOrEqual(fps * 1.35)
      expect(s.lastFrame, `the last frame was drawn ${String(Math.round(s.lastFrame))} ms after the tap`).toBeLessThanOrEqual(5000)
      if (fps >= 4) {
        // he did answer, in full: awake, the breath with its flame and its sound, each in its own time
        expect((await hook(page)).dragon.counts.IceBreath, 'he breathed, once').toBe((before.dragon.counts.IceBreath ?? 0) + 1)
        expect(s.clipFrom, 'the clip was played').toBeGreaterThan(0)
        expect(s.clipTo - s.clipFrom, `the IceBreath clip played for ${String(Math.round(s.clipTo - s.clipFrom))} ms`).toBeLessThanOrEqual(2000 + 2 * gap)
        expect(s.clipTo - s.clipFrom).toBeGreaterThan(1200)
        expect(s.flameFrom, 'the flame was drawn').toBeGreaterThan(0)
        expect(s.flameTo - s.flameFrom, `the flame was on screen for ${String(Math.round(s.flameTo - s.flameFrom))} ms`).toBeLessThanOrEqual(1250 + 2 * gap)
        expect((await readSound(page)).played.breath, 'its sound, once').toBe(1)
        expect((await hook(page)).dragon.counts.SleepEnter, 'he lay down again').toBe((before.dragon.counts.SleepEnter ?? 0) + 1)
      }
      // it is over: he sleeps as he slept, and nothing more is drawn
      const after = await hook(page)
      expect(after.dragon.state, 'asleep again').toBe('sleep')
      expect(after.dragon.clip, 'back in his sleep loop').toBe('SleepIdle')
      expect(await framesOver(page, 1200), 'and it stays calm').toBe(0)
      await ctx.close()
    })
  }

  // the same answer by its other door: a Contact link that takes focus wakes him for a moment (no breath)
  test('asleep at Contact, at 8 frames a second: a link that takes focus wakes him, and no frame is drawn 5 s after it', async ({ browser }) => {
    test.setTimeout(120_000)
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    await throttleFrames(page)
    const before = await asleepAtContact(page)
    await slowFrames(page, 125)
    await page.waitForTimeout(325)
    await record(page)
    await page.locator('#contact a').first().focus()
    await expect.poll(() => count(page, 'WakeUp'), { message: 'the link wakes him' }).toBe((before.dragon.counts.WakeUp ?? 0) + 1)
    await page.waitForTimeout(7800)
    const s = await readSlow(page)
    expect(s.frames, 'frames were drawn').toBeGreaterThan(3)
    expect(s.lastFrame, `the last frame was drawn ${String(Math.round(s.lastFrame))} ms after the link took focus`).toBeLessThanOrEqual(5000)
    const after = await hook(page)
    expect(after.dragon.counts.HeadTilt, 'he tilted his head').toBe((before.dragon.counts.HeadTilt ?? 0) + 1)
    expect(after.dragon.counts.IceBreath ?? 0, 'no breath for a link').toBe(before.dragon.counts.IceBreath ?? 0)
    expect(after.dragon.state, 'asleep again').toBe('sleep')
    expect(after.dragon.clip).toBe('SleepIdle')
    expect(await framesOver(page, 1200), 'and it stays calm').toBe(0)
    await ctx.close()
  })
})

/**
 * Round 6, A5 (owner, 2026-12-07): the nose tap keeps its sneeze. A tap on his nose may sneeze instead of
 * breathing (65 % of nose taps, at most once in 8 s); every other tap breathes. The sneeze is heard: a soft
 * "achoo" (src/magic/sound.ts), with the snow puff from his nose on the sneeze itself.
 */
test.describe('round 6: a tap on his nose', () => {
  const calm = (page: Page, message = 'the canvas is calm'): Promise<void> => expect.poll(() => framesOver(page, 400), { timeout: 12_000, message }).toBe(0)
  /**
   * The 65 % is a throw of the dice. For the next 150 ms it falls on the sneeze (the tap follows at once), and
   * the time of the last frame the layer draws from now on is kept in window.__last (ms from now).
   */
  const loadDice = (page: Page): Promise<void> =>
    page.evaluate(() => {
      const w = window as unknown as { __magic: { frames: number }; __last: number }
      const real = Math.random
      const t0 = performance.now()
      Math.random = () => (performance.now() < t0 + 150 ? 0.3 : real())
      w.__last = 0
      let frames = w.__magic.frames
      const timer = setInterval(() => {
        const t = performance.now() - t0
        if (w.__magic.frames !== frames) {
          frames = w.__magic.frames
          w.__last = t
        }
        if (t > 8000) clearInterval(timer)
      }, 8)
    })
  const lastFrame = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as { __last: number }).__last)

  test('the first one sneezes, with its sound and a snow puff and no breath; the next one, inside 8 s, breathes; calm within 5 s each time', async ({ browser }) => {
    test.setTimeout(90_000)
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await calm(page)
    const before = await hook(page)
    expect(before.dragon.visible).toBe(true)
    const nose = before.dragon.nose
    // his nose is on his face: inside his drawn box, in its upper half
    expect(nose.x).toBeGreaterThan(before.dragon.box.x)
    expect(nose.x).toBeLessThan(before.dragon.box.x + before.dragon.box.w)
    expect(nose.y).toBeGreaterThan(before.dragon.box.y)
    expect(nose.y, 'in the upper half of him').toBeLessThan(before.dragon.box.y + before.dragon.box.h * 0.5)
    await loadDice(page)
    await page.mouse.click(nose.x, nose.y)
    await expect.poll(() => count(page, 'Sneeze'), { message: 'the Sneeze clip plays' }).toBe((before.dragon.counts.Sneeze ?? 0) + 1)
    await expect.poll(async () => (await readSound(page)).played.sneeze, { timeout: 4000, message: 'the sneeze is heard' }).toBe(1)
    await expect.poll(async () => (await hook(page)).particles, { timeout: 4000, message: 'the snow puff leaves his nose' }).toBeGreaterThan(before.particles + 5)
    expect((await readAudio(page)).starts).toBeGreaterThan(0)
    await page.waitForTimeout(5200)
    const sneezeEnd = await lastFrame(page)
    expect(sneezeEnd, `the last frame was drawn ${String(Math.round(sneezeEnd))} ms after the tap`).toBeLessThanOrEqual(5000)
    expect(sneezeEnd, 'he did answer').toBeGreaterThan(1500)
    expect(await framesOver(page, 500), 'and it stays calm').toBe(0)
    const sneezed = await hook(page)
    expect((await readSound(page)).played, 'the sneeze alone, no breath').toEqual({ cast: 0, potion: 0, breath: 0, sneeze: 1 })
    expect(sneezed.dragon.counts.IceBreath ?? 0, 'he did not breathe').toBe(before.dragon.counts.IceBreath ?? 0)
    expect(sneezed.dragon.counts.reaction ?? 0, 'a sneeze, not his other reaction').toBe(before.dragon.counts.reaction ?? 0)

    // the nose again: he sneezes once in 8 s at the most (on his own clock, which stands still while he does), so
    // even with the dice on the sneeze this one is the icy breath
    const again = (await hook(page)).dragon.nose
    await loadDice(page)
    await page.mouse.click(again.x, again.y)
    await expect.poll(() => count(page, 'IceBreath'), { message: 'this time he breathes' }).toBe((before.dragon.counts.IceBreath ?? 0) + 1)
    await expect.poll(async () => (await readSound(page)).played.breath, { timeout: 4000 }).toBe(1)
    await page.waitForTimeout(5200)
    expect(await lastFrame(page), 'calm within 5 s of the second tap').toBeLessThanOrEqual(5000)
    expect((await hook(page)).dragon.counts.Sneeze, 'one sneeze').toBe((before.dragon.counts.Sneeze ?? 0) + 1)
    expect((await readSound(page)).played).toEqual({ cast: 0, potion: 0, breath: 1, sneeze: 1 })
    await ctx.close()
  })

  test('a tap on his chest never sneezes: with the dice on the sneeze it is the breath', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await calm(page)
    const before = await hook(page)
    await loadDice(page)
    await page.mouse.click(before.dragon.x, before.dragon.y - before.dragon.size * 0.35)
    await expect.poll(() => count(page, 'IceBreath')).toBe((before.dragon.counts.IceBreath ?? 0) + 1)
    await expect.poll(async () => (await readSound(page)).played.breath, { timeout: 4000 }).toBe(1)
    expect((await hook(page)).dragon.counts.Sneeze ?? 0).toBe(before.dragon.counts.Sneeze ?? 0)
    expect((await readSound(page)).played.sneeze).toBe(0)
    await ctx.close()
  })
})

/** Nothing of the intro is left: no layer, no page classes, nothing inert, the page scrolls, focus is on the page. */
const clean = async (page: Page): Promise<void> => {
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const left = await page.evaluate(() => ({
    classes: document.documentElement.className,
    inert: document.querySelectorAll('[inert]').length,
    overflow: getComputedStyle(document.documentElement).overflowY,
    focus: document.activeElement?.closest('[role="dialog"]') ? 'in the layer' : 'page',
  }))
  expect(left.classes, 'no intro classes left on <html>').not.toMatch(/magic-intro/)
  expect(left.inert, 'nothing inert').toBe(0)
  expect(left.overflow, 'no scroll lock').not.toBe('hidden')
  expect(left.focus).toBe('page')
}

test.describe('fix round 1 (GPT-6.2 Sol review, 2026-12-08)', () => {
  // fix round 2: the desktop checks run in an Edge that draws a real scrollbar, as headed Edge on Windows does
  // (headless hides scrollbars, which hid the 7.5 px logo pop when the layer's overflow lock let go: the page was
  // 1440 px wide under the layer and 1425 px after). Phones keep overlay scrollbars either way.
  const withScrollbar = (browserType: BrowserType, headless: boolean | undefined): Promise<Browser> =>
    browserType.launch({ channel: 'msedge', headless: headless ?? true, ignoreDefaultArgs: ['--hide-scrollbars'] })

  for (const shape of [
    { name: 'desktop 1440x900', viewport: { width: 1440, height: 900 }, phone: false },
    { name: 'phone 390x844', viewport: { width: 390, height: 844 }, phone: true },
  ]) {
    test(`1. ${shape.name}: one copy of each logo at every frame of the cast, the leave and the close`, async ({ browser: shared, playwright, headless }) => {
      const browser = shape.phone ? shared : await withScrollbar(playwright.chromium, headless)
      const ctx = await browser.newContext({ viewport: shape.viewport, ...(shape.phone ? { isMobile: true, hasTouch: true } : {}), storageState: WITH_INTRO })
      const page = await ctx.newPage()
      await page.goto(URL_DEBUG)
      await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 20_000 })
      await watchGhosts(page)
      const button = page.locator('[data-magic-wizard]')
      if (shape.phone) await button.tap()
      else await button.click()
      await waitLive(page, 25_000)
      const g = await readGhosts(page)
      if (!shape.phone) expect(await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth), 'this Edge draws a classic scrollbar (else the pop check proves nothing)').toBeGreaterThan(0)
      console.log(`${shape.name}: ${String(g.frames)} frames (${String(g.leaving)} leaving, ${String(g.closed)} closed), seen twice ${String(g.twice.length)}, gone ${String(g.gone.length)}, hero logos seen after ${String(g.heroSeen)}`)
      expect(g.leaving, 'frames sampled while the layer was leaving').toBeGreaterThan(5)
      expect(g.closed, 'frames sampled after it closed').toBeGreaterThan(5)
      expect(g.twice, 'never the flying copy and the hero logo of the same skill at once').toEqual([])
      expect(g.gone, 'once out, a logo never blinks away').toEqual([])
      expect(g.heroSeen, "the hero's own logos are up once the layer has closed").toBeGreaterThan(shape.phone ? 2 : 8)
      // fix round 2: the hero logo shows up exactly where its copy was last seen (no pop when the layer closes)
      console.log(`${shape.name}: compared ${String(g.compared)} logo boxes, moved ${String(g.moved.length)}: ${g.moved.join(' | ')}`)
      expect(g.compared, 'logo boxes compared at the swap').toBeGreaterThan(shape.phone ? 2 : 8)
      expect(g.moved, "each logo's last copy box is its first hero box (within 1 px)").toEqual([])
      await clean(page)
      await ctx.close()
      if (browser !== shared) await browser.close()
    })
  }

  test('1b. desktop 1440x900, Replay: the hero logos do not move when the layer closes again', async ({ playwright, headless }) => {
    const browser = await withScrollbar(playwright.chromium, headless)
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: WITH_INTRO })
    const page = await ctx.newPage()
    await page.goto(URL_DEBUG)
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await waitLive(page)
    expect(await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth), 'this Edge draws a classic scrollbar (else the check proves nothing)').toBeGreaterThan(0)
    const replay = page.getByRole('button', { name: 'Replay the magic' })
    await replay.scrollIntoViewIfNeeded()
    await replay.click()
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 20_000 })
    await watchGhosts(page)
    await page.locator('[data-magic-wizard]').click()
    await waitLive(page, 25_000)
    const g = await readGhosts(page)
    console.log(`Replay: compared ${String(g.compared)} logo boxes, moved ${String(g.moved.length)}: ${g.moved.join(' | ')}`)
    expect(g.compared, 'logo boxes compared at the swap').toBeGreaterThan(8)
    expect(g.moved, "each logo's last copy box is its first hero box (within 1 px)").toEqual([])
    expect(g.twice).toEqual([])
    await clean(page)
    await ctx.close()
    await browser.close()
  })

  for (const view of [{ width: 390, height: 130 }, { width: 160, height: 400 }]) {
    test(`2b. fix round 2: a phone screen too small for the wizard and his label (${String(view.width)}x${String(view.height)}): the intro is skipped, straight to the hero`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: view, isMobile: true, hasTouch: true, storageState: WITH_INTRO })
      const page = await ctx.newPage()
      await page.goto(URL_DEBUG)
      await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 20_000 })
      await clean(page)
      expect(await page.evaluate(() => Math.round(window.scrollY)), 'at the top of the page, on the hero').toBe(0)
      await ctx.close()
    })
  }

  test('2. a phone turned sideways before the tap: the wizard and his label fit inside 16 px margins; the intro ends clean', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: WITH_INTRO })
    const page = await ctx.newPage()
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 20_000 })
    await page.setViewportSize({ width: 844, height: 390 })
    const fits = async (): Promise<string> => {
      const w = await page.locator('[data-magic-wizard]').boundingBox()
      const h = await page.locator('#magic-intro-hint').boundingBox()
      if (!w || !h) return 'no box'
      const bad: string[] = []
      if (w.y < 16 - 1) bad.push(`hat at ${String(Math.round(w.y))}`)
      if (h.y + h.height > 390 - 16 + 1) bad.push(`label bottom at ${String(Math.round(h.y + h.height))}`)
      if (h.y < w.y + w.height - 2) bad.push('label over him')
      if (w.x < 0 || w.x + w.width > 844 || h.x < 16 - 1 || h.x + h.width > 844 - 16 + 1) bad.push('off the side')
      if (Math.abs(w.x + w.width / 2 - 422) > 4) bad.push('not centred')
      return bad.join(', ') || 'fits'
    }
    await expect.poll(fits, { timeout: 5000 }).toBe('fits')
    // the 3D wizard follows his new box
    const w = await page.locator('[data-magic-wizard]').boundingBox()
    await expect.poll(async () => Math.round((await hook(page)).wizard.box.h)).toBe(Math.round(w?.height ?? 0))
    await page.locator('[data-magic-wizard]').tap()
    await waitLive(page, 25_000)
    await clean(page)
    await ctx.close()
  })

  test('2. a phone turned sideways in the middle of the jump: no stuck or misplaced wizard, the intro ends clean in the hero', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: WITH_INTRO })
    const page = await ctx.newPage()
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 20_000 })
    await page.locator('[data-magic-wizard]').tap()
    await expect(page.locator('.magic-intro-ui.is-jumping')).toHaveCount(1, { timeout: 10_000 })
    await page.waitForTimeout(250)
    await page.setViewportSize({ width: 844, height: 390 })
    await waitLive(page, 25_000)
    await clean(page)
    // the live wizard stands on his hero place of the new layout (sideways it is below the fold: scrolled to it)
    await page.evaluate(() => {
      document.querySelector('[data-wizard-slot]')?.scrollIntoView({ block: 'center', behavior: 'instant' })
    })
    await page.waitForTimeout(800)
    const slot = await page.locator('[data-wizard-slot]').boundingBox()
    const live = (await hook(page)).wizard.box
    if (!slot) throw new Error('no slot')
    expect(Math.abs(live.x - slot.x) + Math.abs(live.y - slot.y) + Math.abs(live.w - slot.width), `the live wizard (${JSON.stringify(live)}) in the hero slot (${JSON.stringify(slot)})`).toBeLessThanOrEqual(6)
    await ctx.close()
  })
})

// A real back/forward cache restore: Playwright starts Chromium browsers with --disable-back-forward-cache, so this
// test starts its own Edge without that flag. The restore is proven by `pageshow` with `persisted` (no new load).
test.describe('fix round 1: a page put back from the back/forward cache', () => {
  test('3. left in the middle of the summoning and put back: the intro is closed, nothing inert, no scroll lock, focus on the page', async ({ playwright, baseURL }) => {
    const browser = await playwright.chromium.launch({ channel: 'msedge', ignoreDefaultArgs: ['--disable-back-forward-cache'] })
    const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    await page.addInitScript(() => {
      window.addEventListener('pageshow', (e) => {
        const w = window as unknown as { __shows: boolean[] }
        w.__shows = [...(w.__shows ?? []), e.persisted]
      })
    })
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 20_000 })
    await page.locator('[data-magic-wizard]').click()
    await expect(page.locator('.magic-intro-bg.is-cast')).toHaveCount(1, { timeout: 8000 })
    await page.goto('/robots.txt')
    // (a page put back from the cache fires no load event)
    await page.goBack({ waitUntil: 'commit' })
    await expect.poll(() => page.evaluate(() => (window as unknown as { __shows?: boolean[] }).__shows ?? []), { timeout: 10_000, message: 'put back from the back/forward cache' }).toEqual([false, true])
    await waitLive(page, 10_000)
    await clean(page)
    await page.mouse.wheel(0, 600)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100)
    await browser.close()
  })
})
