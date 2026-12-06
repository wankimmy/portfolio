/**
 * The magic layer on the production build in Edge (MASTER_BRIEF section 27 scenarios): the first-visit intro,
 * the summoning, skip, returning visitors and Replay, the persistent dragon's scroll choreography (slow, rapid,
 * reverse, skipped sections, nav jumps), resize and orientation, blink, yawn, sleep and wake, the graph never
 * covered, the keyboard path, reduced motion, no WebGL, asset failure, slow network, contact links and overflow.
 *
 * State comes from the read-only test hook window.__magic (only behind ?debug=magic, src/magic/MagicHost.tsx).
 */
import { expect, test, type Page } from '@playwright/test'
import { axExposed, countBoneTextures, countGpuFrees, disableWebGL, readBones, readFreed } from './helpers.ts'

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
  dragon: { state: string; clip: string; stage: string; target: string; x: number; y: number; size: number; visible: boolean; box: Box; meshBox: Box; counts: Record<string, number> }
  wizard: { clip: string; visible: boolean; box: Box; instances: number }
  frames: number
  particles: number
}

const URL_DEBUG = '/?debug=magic'
const FIRST_VISIT = { cookies: [], origins: [] }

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
    const stage = document.querySelector(`[data-stage="${d.stage}"]`)?.getBoundingClientRect()
    // (while it travels it is between stages: only the drawn box rules apply)
    const feet = d.target !== '' || (!!stage && d.x >= stage.left - 2 && d.x <= stage.right + 2 && d.y <= stage.bottom + 2 && d.y >= stage.top - 2)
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
    const ok = inView && feet && overText.length === 0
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

const intersects = (a: Box, b: { x: number; y: number; width: number; height: number }): boolean =>
  a.w > 0 && a.x < b.x + b.width && a.x + a.w > b.x && a.y < b.y + b.height && a.y + a.h > b.y

test.describe('first visit: the intro', () => {
  test.use({ storageState: FIRST_VISIT, viewport: { width: 1440, height: 900 } })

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
    // closing hands focus back to the page (the main landmark), not to nothing
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await page.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName)).toBe('main')
  })

  test('clicking the wizard plays the summoning, which ends with the dragon landed in the hero', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    await page.locator('[data-magic-wizard]').click()
    await expect.poll(() => phase(page)).toBe('summoning')
    // the portal opens and the dragon comes out flying
    await expect.poll(async () => (await hook(page)).dragon.counts.TakeOff ?? 0, { timeout: 8000 }).toBeGreaterThan(0)
    await waitLive(page, 15_000)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await settledAt(page, 'home')
    const d = (await hook(page)).dragon
    expect(d.counts.Land ?? 0).toBeGreaterThan(0)
    expect(['SitIdle', 'Idle', 'StandToSit']).toContain(d.clip)
    await shownAt(page)
    expect(await page.evaluate(() => localStorage.getItem('magic:intro-seen'))).toBe('1')
    expect(await page.evaluate(() => document.documentElement.className)).not.toMatch(/magic-intro/)
    // the wizard is gone and released
    expect((await hook(page)).wizard.visible).toBe(false)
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
    await page.evaluate(() => {
      localStorage.removeItem('magic:intro-seen')
    })
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await waitLive(page)

    // 3. mid-summoning: one click anywhere jumps to the end state
    await page.evaluate(() => {
      localStorage.removeItem('magic:intro-seen')
    })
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

test.describe('returning visitor', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('gets no intro; the dragon lands in the hero; "Replay the magic" brings the intro back', async ({ page }) => {
    await page.goto(URL_DEBUG)
    for (let i = 0; i < 6; i++) {
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.waitForTimeout(400)
    }
    await waitLive(page)
    await settledAt(page, 'home')
    await shownAt(page)
    // the static image gave way to the 3D dragon
    expect(await page.locator('[data-stage="home"] > img').evaluate((el) => getComputedStyle(el).opacity)).toBe('0')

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
    await scrollToSection(page, 'about')
    await settledAt(page, 'about')
    expect(await count(page, 'WakeUp')).toBeGreaterThan(wakes)
    await shownAt(page)
  })

  test('nav links jump straight to their section', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    const nav = page.getByRole('navigation', { name: 'Sections', exact: true })
    await nav.getByRole('link', { name: 'Projects', exact: true }).click()
    await settledAt(page, 'projects')
    await shownAt(page)
    await nav.getByRole('link', { name: 'About', exact: true }).click()
    await settledAt(page, 'about')
    await shownAt(page)
  })

  test('blinks on its own, and yawns (forced through the test knob), at About', async ({ page }) => {
    await page.goto(`${URL_DEBUG}&idle=Yawn`)
    await waitLive(page)
    const blinks = await count(page, 'Blink')
    await expect.poll(() => count(page, 'Blink'), { timeout: 12_000 }).toBeGreaterThan(blinks)
    await scrollToSection(page, 'about')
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

  test('the graph: the dragon never covers the panel or the controls; explore and fullscreen hide it', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await page.locator('[data-graph-stage]').scrollIntoViewIfNeeded()
    await scrollToSection(page, 'star-map')
    await settledAt(page, 'star-map')
    const search = page.getByRole('combobox', { name: 'Search topics' })
    await search.fill('Laravel')
    // the listbox renders its match before Enter can choose it (a race under parallel load)
    await expect(page.getByRole('option', { name: /^Laravel/ }).first()).toBeVisible()
    await search.press('Enter')
    const panel = page.getByTestId('graph-panel-side')
    await expect(panel).toBeVisible()
    await page.waitForTimeout(800)
    const d = (await hook(page)).dragon
    for (const el of [panel, page.locator('[data-graph-shell] > div').first(), search]) {
      const r = await el.boundingBox()
      if (r) expect(intersects(d.box, r), `dragon ${JSON.stringify(d.box)} vs ${JSON.stringify(r)}`).toBe(false)
    }
    await page.keyboard.press('Escape')
    const explore = page.getByRole('button', { name: /^(Explore|Exit)$/ })
    await expect(explore).toBeEnabled({ timeout: 20_000 })
    await explore.click()
    await expect.poll(async () => (await hook(page)).dragon.size, { message: 'hidden in explore mode' }).toBeLessThan(2)
    await explore.click()
    await expect.poll(async () => (await hook(page)).dragon.size, { message: 'back after explore' }).toBeGreaterThan(40)
    await page.getByRole('button', { name: 'Fullscreen' }).click()
    await expect.poll(async () => (await hook(page)).dragon.size, { message: 'hidden in fullscreen' }).toBeLessThan(2)
    await page.keyboard.press('Escape')
    // leaving fullscreen can leave the page scrolled elsewhere (the shell was a fixed overlay): back to the graph
    await expect(page.getByRole('button', { name: 'Fullscreen' })).toBeVisible()
    await scrollToSection(page, 'star-map')
    // fullscreen is an explore session (src/graph/store.ts): leaving it keeps explore on, so the dragon stays hidden
    await page.waitForTimeout(600)
    expect((await hook(page)).dragon.size).toBeLessThan(2)
    await expect(explore).toHaveText('Exit')
    await explore.click()
    await expect.poll(async () => (await hook(page)).dragon.size, { message: 'back after fullscreen' }).toBeGreaterThan(40)
  })

  test('keyboard: "Pet Frosty" follows the hero links in the tab order and makes it react', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    await page.getByRole('list', { name: 'Contact links' }).getByRole('link').last().focus()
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
    const email = page.locator('#contact').getByRole('link', { name: 'Email', exact: true })
    await email.hover()
    await expect.poll(() => count(page, 'reaction')).toBeGreaterThan(reactions)
    await email.click()
    expect(await page.evaluate(() => (window as unknown as { __clicks: boolean[] }).__clicks)).toEqual([false])
  })
})

test.describe('phones', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('a smaller dragon pops between the section boxes and never covers text or the header', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await firstTouch(page)
    await waitLive(page)
    for (const id of ['about', 'experience', 'tech', 'star-map', 'projects', 'services', 'pricing', 'certificates', 'contact']) {
      await scrollToSection(page, id)
      await settledAt(page, id)
      // drawn, whole box on screen under the header, touching no text (rendered box, src/magic/MagicRig.ts)
      await shownAt(page)
      expect((await hook(page)).dragon.size).toBeLessThanOrEqual(100)
    }
    expect(await count(page, 'TakeOff')).toBe(0)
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

  test('first visit: no automatic intro and nothing 3D downloads until the first touch; Replay plays the intro, which fits', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: FIRST_VISIT })
    const page = await ctx.newPage()
    const heavy: string[] = []
    page.on('request', (r) => {
      if (/\.glb($|\?)|\/assets\/(registry|MagicScene)-/.test(r.url())) heavy.push(r.url())
    })
    await page.goto(URL_DEBUG)
    await page.waitForLoadState('load')
    await page.waitForTimeout(3000)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(heavy, 'three.js and the models wait for the visitor').toEqual([])
    expect(await phase(page)).toBe('off')
    await expect(page.locator('[data-stage="home"] > img')).toBeVisible()
    await page.touchscreen.tap(195, 600)
    await waitLive(page)
    expect(heavy.length).toBeGreaterThan(0)
    await settledAt(page, 'home')
    // at the top the hero stage is below the fold: whole or hidden, never cut; drawn once the stage is on screen
    const top = await insideStage(page)
    expect(top.ok, top.detail).toBe(true)
    await page.evaluate(() => {
      const box = document.querySelector('[data-stage="home"]')?.getBoundingClientRect()
      if (box) window.scrollBy(0, box.bottom - window.innerHeight + 24)
    })
    await shownAt(page)

    const replay = page.getByRole('button', { name: 'Replay the magic' })
    await replay.scrollIntoViewIfNeeded()
    await replay.tap()
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    const w = (await hook(page)).wizard.box
    expect(w.x).toBeGreaterThanOrEqual(0)
    expect(w.x + w.w).toBeLessThanOrEqual(390)
    expect(w.y).toBeGreaterThanOrEqual(0)
    await page.locator('[data-magic-wizard]').tap()
    await waitLive(page, 15_000)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await ctx.close()
  })
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce', storageState: FIRST_VISIT, viewport: { width: 1440, height: 900 } })

  test('no intro flight: the dragon is already in the hero; moves are crossfades, not flights', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await settledAt(page, 'home')
    await scrollToSection(page, 'about')
    await settledAt(page, 'about')
    expect(await count(page, 'TakeOff')).toBe(0)
    await shownAt(page)
  })
})

test.describe('fallbacks', () => {
  test.use({ storageState: FIRST_VISIT, viewport: { width: 1440, height: 900 } })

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
    await page.route('**/*.glb', (route) => route.fulfill({ status: 404, body: 'missing' }))
    await page.goto(URL_DEBUG)
    await expect.poll(() => phase(page), { timeout: 15_000 }).toBe('fallback')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await page.locator('[data-stage="home"] > img').evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
    await page.getByRole('link', { name: 'View projects' }).click()
    await expect(page).toHaveURL(/#projects$/)
  })

  test('slow network: the intro gives up gracefully and lets the visitor in', async ({ page }) => {
    await page.route('**/*.glb', async (route) => {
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

  test('reduced motion turned on after load: no more flights, a crossfade instead; turned off again: flights come back', async ({ page }) => {
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    const takeOffs = await count(page, 'TakeOff')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    // home (right) to About (left) is a cross-screen move: a flight with motion on
    await scrollToSection(page, 'about')
    await settledAt(page, 'about')
    expect(await count(page, 'TakeOff'), 'no flight under reduced motion').toBe(takeOffs)
    await shownAt(page)
    // back on: the next cross-screen move flies again
    await page.emulateMedia({ reducedMotion: 'no-preference' })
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

  test('Skip during the summoning stops its timers and fades: nothing changes after the end state', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: FIRST_VISIT })
    const page = await ctx.newPage()
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 15_000 })
    await page.locator('[data-magic-wizard]').click()
    await expect.poll(() => phase(page)).toBe('summoning')
    await page.waitForTimeout(1500)
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await waitLive(page)
    await settledAt(page, 'home')
    const after = await hook(page)
    // the landing watch would have ended the intro again (and re-synced) at 2.5 s; the portal fade is gone
    await page.waitForTimeout(3000)
    const later = await hook(page)
    expect(later.phase).toBe('live')
    expect(later.dragon.counts.Land ?? 0).toBe(after.dragon.counts.Land ?? 0)
    expect(later.wizard.visible).toBe(false)
    await ctx.close()
  })

  /**
   * First visit on desktop with the wizard model held back 2.5 s, so the intro stays in its loading state. Resolves
   * once the wizard request is in flight (the 3D side is past the dragon and is loading the wizard).
   */
  const slowWizard = async (page: Page): Promise<() => Promise<void>> => {
    let asked: () => void = () => undefined
    const requested = new Promise<void>((done) => {
      asked = done
    })
    await page.route('**/models/wizard*.glb', async (route) => {
      asked()
      await new Promise((r) => setTimeout(r, 2500))
      await route.continue().catch(() => undefined)
    })
    return () => requested
  }

  test('Skip while the wizard still loads: the wizard never appears on the page once it arrives', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: FIRST_VISIT })
    const page = await ctx.newPage()
    const wizardRequested = await slowWizard(page)
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Preparing the magic')).toBeVisible()
    await wizardRequested()
    await page.getByRole('button', { name: 'Skip intro' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await waitLive(page)
    // the held-back model arrives after 2.5 s
    await page.waitForTimeout(4000)
    expect((await hook(page)).wizard.visible).toBe(false)
    await ctx.close()
  })

  test('reduced motion turned on while the intro loads: the intro closes, no wizard, the dragon is live', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: FIRST_VISIT })
    const page = await ctx.newPage()
    const wizardRequested = await slowWizard(page)
    await page.goto(URL_DEBUG)
    await expect(page.getByText('Preparing the magic')).toBeVisible()
    await wizardRequested()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await waitLive(page)
    await page.waitForTimeout(4000)
    const h = await hook(page)
    expect(h.introOpen).toBe(false)
    expect(h.wizard.visible).toBe(false)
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
    await page.route('**/models/wizard*.glb', async (route) => {
      asked()
      await new Promise((r) => setTimeout(r, 2500))
      await route.continue().catch(() => undefined)
    })
    return () => requested
  }

  test('A. the intro is modal exactly while it is open: page inert, then released together at the start of the fade', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: FIRST_VISIT })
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
    await waitLive(page)
    await settledAt(page, 'home')
    await scrollToSection(page, 'star-map')
    await settledAt(page, 'star-map')
    await page.waitForTimeout(1200)
    expect((await hook(page)).particles, 'no particles under reduced motion').toBe(0)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await scrollToSection(page, 'projects')
    await settledAt(page, 'projects')
    await scrollToSection(page, 'star-map')
    await settledAt(page, 'star-map')
    // the arrival sparkles and the ice-breath puff over the graph
    await expect.poll(async () => (await hook(page)).particles, { timeout: 5000 }).toBeGreaterThan(0)
    await ctx.close()
  })

  test('C. Replay then Skip, three times: every wizard bone texture is freed', async ({ page }) => {
    await countBoneTextures(page)
    await page.goto(URL_DEBUG)
    await waitLive(page)
    await settledAt(page, 'home')
    const start = await readBones(page)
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
    const made = end.made - start.made
    expect(made, 'the wizard was drawn (bone textures made)').toBeGreaterThan(0)
    expect(end.freed - start.freed, 'bone textures freed').toBe(made)
  })

  test('E. Skip, then Replay while the first wizard load is still in flight: exactly one wizard', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: FIRST_VISIT })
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
    expect((await hook(page)).wizard.instances).toBe(0)
    await ctx.close()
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
      for (const id of ['about', 'experience', 'tech', 'star-map', 'projects', 'services', 'pricing', 'certificates', 'contact', 'pricing', 'about', 'home']) {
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
