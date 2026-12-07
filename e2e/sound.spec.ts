/**
 * The magic sounds and the speaker button (owner, 2026-12-07; round 5, part B).
 *
 * Sound is on by default and made with the Web Audio API (src/magic/sound.ts, no audio file). Nothing exists
 * before the visitor's first click, tap or key press. The speaker button (the header from 64rem, the menu below
 * that) mutes it and the choice is remembered. A click on a potion pops, the intro's cast chimes; Frosty's breath
 * is in e2e/magic.spec.ts (round 5, part B).
 *
 * The page's use of Web Audio is counted by a wrapper around AudioContext (e2e/helpers.ts, spyAudio): contexts
 * made, and sources started. A started source is a sound that reached the audio graph.
 */
import { expect, type Page } from '@playwright/test'
import { readAudio, readGraph, readSound, spyAudio, test, WITH_INTRO } from './helpers.ts'

const URL_DEBUG = '/?debug=magic'
const KEY = 'magic:sound'

/** Brings the topic tiles into view and waits until the first group's potion has opened (its own burst is over). */
async function toTiles(page: Page, state = 'open'): Promise<void> {
  await page.evaluate(() => {
    const el = document.getElementById('skills')
    if (!el) throw new Error('no #skills')
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 150, behavior: 'instant' })
  })
  await expect.poll(() => page.locator('#group-frontend').getAttribute('data-potion'), { timeout: 10_000 }).toBe(state)
}
const stored = (page: Page): Promise<string | null> => page.evaluate((key) => window.localStorage.getItem(key), KEY)
const sideways = (page: Page): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test.describe('the magic sounds', () => {
  test('nothing before the first gesture: no AudioContext while the page loads, is hovered and scrolled; the first click makes it and its sound plays', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    await page.waitForFunction(() => document.documentElement.classList.contains('lenis'), undefined, { timeout: 10_000 })
    await page.waitForTimeout(1500)
    await page.mouse.move(700, 420)
    await page.mouse.move(900, 500, { steps: 6 })
    await page.mouse.wheel(0, 500)
    await page.waitForTimeout(800)
    await toTiles(page)
    expect(await readAudio(page), 'no context, nothing started').toEqual({ contexts: 0, starts: 0 })
    const before = await readSound(page)
    expect(before.context).toBe(false)
    expect(before.gesture).toBe(false)
    expect(before.muted, 'on by default').toBe(false)
    expect(before.played).toEqual({ cast: 0, potion: 0, breath: 0, sneeze: 0 })

    // the first click: the context is made in it, and the potion's pop is heard
    await page.getByRole('button', { name: 'Shake the Frontend potion' }).click()
    await expect.poll(async () => (await readSound(page)).played.potion).toBe(1)
    const audio = await readAudio(page)
    expect(audio.contexts, 'one context').toBe(1)
    expect(audio.starts, 'sources started').toBeGreaterThan(0)
    expect((await readSound(page)).state).toBe('running')
    // every sound is short: nothing is left sounding after 1.5 s (no loop, no music)
    await page.waitForTimeout(1600)
    const after = await readAudio(page)
    await page.waitForTimeout(600)
    expect(await readAudio(page), 'nothing more starts by itself').toEqual(after)
    expect(after.contexts, 'still one context').toBe(1)
  })

  test('the intro: the click that begins the magic chimes, and nothing sounded before it', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: WITH_INTRO })
    const page = await context.newPage()
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    const wizard = page.locator('[data-magic-wizard]')
    await expect(wizard).toBeVisible({ timeout: 15_000 })
    interface Intro {
      phase: string
      introLoading: boolean
    }
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __magic: Intro }).__magic).then((m) => `${m.phase}|${String(m.introLoading)}`), { timeout: 25_000, message: 'the wizard is ready' })
      .toBe('intro|false')
    await page.waitForTimeout(1200)
    expect(await readAudio(page), 'silent while the intro waits').toEqual({ contexts: 0, starts: 0 })
    await wizard.click()
    await expect.poll(async () => (await readSound(page)).played.cast).toBe(1)
    const audio = await readAudio(page)
    expect(audio.contexts).toBe(1)
    expect(audio.starts).toBeGreaterThan(0)
    expect((await readSound(page)).played).toEqual({ cast: 1, potion: 0, breath: 0, sneeze: 0 })
    await context.close()
  })

  test('reduced motion: a potion does not burst, its cork is off at once (a still), and its pop is still heard', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    const page = await context.newPage()
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(() => {
      const el = document.getElementById('skills')
      if (!el) throw new Error('no #skills')
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 150, behavior: 'instant' })
    })
    await page.waitForTimeout(400)
    const group = page.locator('#group-iot')
    expect(await group.getAttribute('data-potion'), 'corked, never touched').toBeNull()
    const boxes = (): Promise<string[]> =>
      group.locator('.topic-tile').evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          return `${String(Math.round(r.left))},${String(Math.round(r.top))} ${getComputedStyle(el).transform} ${getComputedStyle(el).opacity}`
        }),
      )
    const before = await boxes()
    await page.evaluate(() => {
      const w = window as unknown as { __states: string[] }
      w.__states = []
      const el = document.getElementById('group-iot')
      if (!el) throw new Error('no group')
      new MutationObserver(() => w.__states.push(el.getAttribute('data-potion') ?? '')).observe(el, { attributes: true, attributeFilter: ['data-potion'] })
    })
    await page.getByRole('button', { name: 'Shake the IoT potion' }).click()
    await expect(group).toHaveAttribute('data-potion', 'open')
    await page.waitForTimeout(500)
    expect(await page.evaluate(() => (window as unknown as { __states: string[] }).__states), 'no burst').toEqual(['open'])
    expect(await boxes(), 'no tile moved').toEqual(before)
    expect(await group.locator('.potion-cork').evaluate((el) => getComputedStyle(el).opacity), 'the cork is off').toBe('0')
    expect((await readSound(page)).played.potion, 'the pop is heard: it answers a click, and the speaker button is its control').toBe(1)
    expect((await readAudio(page)).starts).toBeGreaterThan(0)
    await context.close()
  })
})

test.describe('the speaker button', () => {
  test('header at 1440: "Sound on", pressed; a press mutes (no sound reaches the audio graph), the choice survives a reload, a second press brings the sound back', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    const header = page.locator('header.hd')
    const on = header.getByRole('button', { name: 'Sound on', exact: true })
    const off = header.getByRole('button', { name: 'Sound off', exact: true })
    await expect(on).toBeVisible()
    await expect(on).toHaveAttribute('aria-pressed', 'true')
    await expect(off).toHaveCount(0)
    expect(await stored(page), 'nothing stored by default').toBeNull()
    const box = await on.boundingBox()
    expect(box?.width ?? 0, 'a 44 px target').toBeGreaterThanOrEqual(44)
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
    // an icon button: its icon is decoration, its name comes from the button
    expect(await on.locator('svg').getAttribute('aria-hidden')).toBe('true')
    expect(await on.evaluate((el) => (el.textContent ?? '').trim())).toBe('')

    // mute
    await on.click()
    await expect(off).toBeVisible()
    await expect(off).toHaveAttribute('aria-pressed', 'false')
    await expect(on).toHaveCount(0)
    expect(await stored(page)).toBe('off')
    expect((await readSound(page)).muted).toBe(true)
    await toTiles(page)
    await page.getByRole('button', { name: 'Shake the Frontend potion' }).click()
    await expect(page.locator('#group-frontend')).toHaveAttribute('data-potion', 'bursting')
    await page.waitForTimeout(700)
    expect((await readAudio(page)).starts, 'muted: nothing is started').toBe(0)
    expect((await readSound(page)).played).toEqual({ cast: 0, potion: 0, breath: 0, sneeze: 0 })

    // remembered
    await page.reload()
    await expect(off).toBeVisible()
    await expect(off).toHaveAttribute('aria-pressed', 'false')
    expect(await stored(page)).toBe('off')
    await toTiles(page)
    await page.getByRole('button', { name: 'Shake the Backend potion' }).click()
    await page.waitForTimeout(700)
    expect((await readAudio(page)).starts, 'still muted after the reload').toBe(0)
    expect((await readSound(page)).played.potion).toBe(0)

    // and back on
    await page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: 'instant' })
    })
    await off.click()
    await expect(on).toBeVisible()
    await expect(on).toHaveAttribute('aria-pressed', 'true')
    expect(await stored(page)).toBeNull()
    await toTiles(page)
    await page.getByRole('button', { name: 'Shake the Frontend potion' }).click()
    await expect.poll(async () => (await readSound(page)).played.potion).toBe(1)
    expect((await readAudio(page)).starts).toBeGreaterThan(0)
  })

  for (const width of [1024, 1440]) {
    test(`the header at ${String(width)}px with the speaker button: every part on one row, none overlapping, nothing moves when it is pressed, no sideways scroll`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 1024 ? 768 : 900 })
      await page.goto('/')
      await page.evaluate(() => document.fonts.ready)
      const parts = (): Promise<{ name: string; x: number; y: number; w: number; h: number }[]> =>
        page.evaluate(() =>
          [
            ['seal', '.hd-logo'],
            ['speaker', '.hd .snd'],
            ['dark mode', '.hd .thm'],
            ['button', '.hd-cta'],
          ].map(([name, selector]) => {
            const r = document.querySelector(selector ?? '')?.getBoundingClientRect()
            return { name: name ?? '', x: r?.left ?? -1, y: r?.top ?? -1, w: r?.width ?? 0, h: r?.height ?? 0 }
          }),
        )
      const before = await parts()
      for (const p of before) {
        expect(p.w, `${p.name} is shown`).toBeGreaterThan(0)
        expect(p.x, `${p.name} inside the window`).toBeGreaterThanOrEqual(0)
        expect(p.x + p.w, `${p.name} inside the window`).toBeLessThanOrEqual(width)
      }
      // left to right with air between them: seal, speaker, dark mode, button (drawn boxes, the tilted ones
      // included). Owner, 2026-12-07: no section menu, so the nav part of this test and its "every nav link on
      // one line" check went; e2e/site.spec.ts checks that the header holds no nav.
      for (let i = 1; i < before.length; i++) {
        const a = before[i - 1]
        const b = before[i]
        if (!a || !b) throw new Error('no part')
        expect(b.x - (a.x + a.w), `${a.name} clear of ${b.name}`).toBeGreaterThanOrEqual(2)
      }
      const speaker = before[1]
      expect(speaker?.w).toBeGreaterThanOrEqual(44)
      expect(speaker?.h).toBeGreaterThanOrEqual(44)
      // one row: the four parts share a middle line (the seal is tilted, so within a few px)
      const mids = before.map((p) => p.y + p.h / 2)
      expect(Math.max(...mids) - Math.min(...mids), 'on one row').toBeLessThanOrEqual(6)
      await expect(page.locator('.hd-nav, .hd nav')).toHaveCount(0)
      expect(await sideways(page)).toBeLessThanOrEqual(0)

      const toggle = page.locator('header.hd').getByRole('button', { name: 'Sound on', exact: true })
      // hover changes colour only
      const look = (): Promise<string> => toggle.evaluate((el) => `${getComputedStyle(el).transform}|${getComputedStyle(el).translate}|${getComputedStyle(el).boxShadow}`)
      const rest = await look()
      await toggle.hover()
      await page.waitForTimeout(350)
      expect(await look(), 'hover moves nothing').toBe(rest)
      expect(await parts()).toEqual(before)
      await toggle.click()
      await expect(page.locator('header.hd').getByRole('button', { name: 'Sound off', exact: true })).toBeVisible()
      await page.mouse.move(width / 2, 500)
      expect(await parts(), 'pressed: every part where it was').toEqual(before)
      expect(await sideways(page)).toBeLessThanOrEqual(0)
      // keyboard: it follows the seal in the tab order, and shows the focus ring
      await page.locator('.hd-logo').focus()
      await page.keyboard.press('Tab')
      const off = page.locator('header.hd').getByRole('button', { name: 'Sound off', exact: true })
      await expect(off).toBeFocused()
      expect(await off.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid')
      await page.keyboard.press('Enter')
      await expect(page.locator('header.hd').getByRole('button', { name: 'Sound on', exact: true })).toBeFocused()
      expect(await page.locator('header.hd').getAttribute('style'), 'no inline style').toBeNull()
      expect(await page.locator('.hd .snd').getAttribute('style'), 'no inline style').toBeNull()
    })
  }

  // Owner, 2026-12-07: the phone menu is gone, so the speaker button sits in the bar itself. This replaces
  // 'phone, 390px: not in the header bar; in the menu as a pill with its words, inside the focus loop, and
  // remembered' (the focus loop went with the menu).
  test('phone, 390px: the icon button in the header bar itself, a 44 px target, and remembered', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    const page = await context.newPage()
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    await page.evaluate(() => document.fonts.ready)
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Sound o/ })).toHaveCount(1)
    const on = page.locator('header.hd').getByRole('button', { name: 'Sound on', exact: true })
    await expect(on).toBeVisible()
    await expect(on).toHaveAttribute('aria-pressed', 'true')
    await expect(on).toBeInViewport({ ratio: 1 })
    const box = await on.boundingBox()
    expect(box?.height ?? 0, 'a 44 px target').toBeGreaterThanOrEqual(44)
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44)
    // inside the bar
    const bar = await page.locator('header.hd').boundingBox()
    expect(box?.y ?? -1).toBeGreaterThanOrEqual(bar?.y ?? 0)
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual((bar?.y ?? 0) + (bar?.height ?? 0))
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    const places = (): Promise<number[]> => page.locator('.hd-logo, .hd .snd, .hd .thm, .hd-cta').evaluateAll((els) => els.flatMap((el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height] }))
    const before = await places()
    await on.tap()
    const off = page.locator('header.hd').getByRole('button', { name: 'Sound off', exact: true })
    await expect(off).toBeVisible()
    await expect(off).toHaveAttribute('aria-pressed', 'false')
    expect(await places(), 'pressed: nothing in the bar moved').toEqual(before)
    expect(await stored(page)).toBe('off')
    expect(await page.locator('.hd .snd').getAttribute('style')).toBeNull()

    await page.reload()
    await expect(page.locator('header.hd').getByRole('button', { name: 'Sound off', exact: true })).toHaveAttribute('aria-pressed', 'false')
    // muted: a tap on a potion starts nothing
    await toTiles(page)
    await page.getByRole('button', { name: 'Shake the Frontend potion' }).tap()
    await page.waitForTimeout(700)
    expect((await readAudio(page)).starts).toBe(0)
    expect((await readSound(page)).played.potion).toBe(0)
    await context.close()
  })

  test('the server sends it as "Sound on", with no inline style', async ({ request }) => {
    const html = await (await request.get('/')).text()
    const buttons = html.match(/<button[^>]*data-sound-toggle[^>]*>/g) ?? []
    // (two until 2026-12-07, one of them in the phone menu, which the owner removed)
    expect(buttons, 'one, in the header').toHaveLength(1)
    for (const b of buttons) {
      expect(b).toContain('aria-pressed="true"')
      expect(b).not.toMatch(/\sstyle="/)
    }
    expect(buttons.filter((b) => b.includes('aria-label="Sound on"'))).toHaveLength(1)
    // (this matched the phone menu's pill, the icon with the words "Sound on" after it; the pill went with the menu.
    // What is left is the icon button: its name is the aria-label, the drawing is hidden from assistive tech)
    expect(html).toMatch(/<button[^>]*data-sound-toggle[^>]*>\s*<svg[^>]*aria-hidden="true"[\s\S]*?<\/svg>\s*<\/button>/)
  })
})

/**
 * Round 6, part A (GPT review of round 5, and the owner's "a bit soft"):
 * A1 only a real gesture of the visitor unlocks the audio, never a scripted event, a scroll or a focus;
 * A2 a sound stops when the visitor mutes, when the tab is hidden, and when the same sound is played again;
 * A3 every node of a sound is taken out of the graph when it has ended;
 * and the master level is 0.36 behind a limiter (master > compressor > speakers).
 * What is measured is the audio graph itself (e2e/helpers.ts, readGraph): the level at the speakers' feed, the
 * sources that still sound and the nodes that are still connected.
 */
test.describe('round 6: the sounds stop when they should and leave nothing behind', () => {
  const silent = (played: Record<string, number>): boolean => Object.values(played).every((n) => n === 0)

  test('A1. a scripted event is no gesture: dispatched pointer, touch, key and click events, a scroll and a focus make no AudioContext; a real click does', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    await page.waitForFunction(() => document.documentElement.classList.contains('lenis'), undefined, { timeout: 10_000 })
    await toTiles(page)
    const fired = await page.evaluate(() => {
      const types: string[] = []
      const fire = (target: EventTarget, event: Event): void => {
        types.push(`${event.type}:${String(event.isTrusted)}`)
        target.dispatchEvent(event)
      }
      const potion = document.querySelector<HTMLElement>('[data-potion-shake]')
      if (!potion) throw new Error('no potion button')
      for (const type of ['pointerdown', 'pointerup']) fire(potion, new PointerEvent(type, { bubbles: true, pointerType: 'mouse', isPrimary: true }))
      for (const type of ['mousedown', 'mouseup', 'click']) fire(potion, new MouseEvent(type, { bubbles: true }))
      for (const type of ['touchstart', 'touchend']) fire(potion, new Event(type, { bubbles: true }))
      for (const type of ['keydown', 'keyup']) fire(document.body, new KeyboardEvent(type, { key: 'Enter', bubbles: true }))
      // the button's own scripted click: its handler runs (the tiles fly), but no sound may come of it
      potion.click()
      fire(window, new Event('scroll'))
      fire(window, new FocusEvent('focus'))
      fire(potion, new FocusEvent('focusin', { bubbles: true }))
      potion.focus()
      window.scrollBy(0, 120)
      return types
    })
    expect(fired.filter((t) => t.endsWith(':true')), 'every one of them was scripted').toEqual([])
    // a real scroll and a real pointer move are no activation either
    await page.mouse.move(700, 420)
    await page.mouse.wheel(0, 200)
    await page.waitForTimeout(600)
    expect(await readAudio(page), 'no context, nothing started').toEqual({ contexts: 0, starts: 0 })
    const before = await readSound(page)
    expect(before.context, 'no AudioContext').toBe(false)
    expect(before.gesture, 'no gesture was seen').toBe(false)
    expect(silent(before.played), 'nothing was played').toBe(true)

    // the visitor's own click is one
    await page.getByRole('button', { name: 'Shake the Backend potion' }).click()
    await expect.poll(async () => (await readSound(page)).played.potion).toBe(1)
    expect((await readAudio(page)).contexts).toBe(1)
    expect((await readSound(page)).state).toBe('running')
  })

  test('the master level is 0.36 and a limiter stands before the speakers: master > compressor > destination', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    await toTiles(page)
    await page.getByRole('button', { name: 'Shake the Frontend potion' }).click()
    await expect.poll(async () => (await readSound(page)).played.potion).toBe(1)
    const graph = await readGraph(page)
    expect(graph.chain).toBe('GainNode>DynamicsCompressorNode>AudioDestinationNode')
    expect(graph.master).toBeCloseTo(0.36, 5)
  })

  for (const how of ['the speaker button mutes', 'the tab is hidden'] as const) {
    test(`A2. ${how} in the middle of a sound: it is silent within 100 ms and no source is left sounding`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await spyAudio(page)
      await page.goto(URL_DEBUG)
      await toTiles(page)
      await page.getByRole('button', { name: 'Shake the Frontend potion' }).click()
      await expect.poll(async () => (await readSound(page)).played.potion).toBe(1)
      const heard = await page.evaluate(async (hide) => {
        interface Graph {
          alive: number
          peak: number
        }
        const graph = (): Graph => (window as unknown as { __graph: () => Graph }).__graph()
        const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))
        const loudest = async (ms: number): Promise<number> => {
          let peak = 0
          const end = performance.now() + ms
          while (performance.now() < end) {
            peak = Math.max(peak, graph().peak)
            await wait(8)
          }
          return peak
        }
        // the pop, and the first of the glitter
        const before = await loudest(110)
        const due = graph().alive
        if (hide) {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
          document.dispatchEvent(new Event('visibilitychange'))
        } else {
          document.querySelector<HTMLElement>('header .snd')?.click()
        }
        await wait(100)
        // the glitter would ring on for another third of a second
        const after = await loudest(280)
        return { before, due, after, alive: graph().alive }
      }, how === 'the tab is hidden')
      expect(heard.before, 'the sound was playing').toBeGreaterThan(0.004)
      expect(heard.due, 'and more of it was still to come').toBeGreaterThan(0)
      expect(heard.after, 'silence from 100 ms on').toBeLessThan(0.0008)
      expect(heard.alive, 'sources still sounding or due').toBe(0)
      await expect.poll(async () => (await readSound(page)).voices.potion, { timeout: 2000 }).toBe(0)
      await expect.poll(async () => (await readGraph(page)).connected, { timeout: 2000, message: 'its nodes are out of the graph' }).toBe(0)
    })
  }

  test('A2. ten rapid clicks on one potion: never more than one voice of that sound, and the earlier ones are cut off', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    await toTiles(page)
    const box = await page.getByRole('button', { name: 'Shake the Frontend potion' }).boundingBox()
    if (!box) throw new Error('no potion button')
    // Round 7 (GPT pre-deploy review): a voice that fades out is still connected and still heard, so it counts.
    // Both counts take every connected voice: the page's own (window.__sound) and the audio graph's (each
    // sound's gain wired into the master, counted by the spy at every connect, so no moment between two reads
    // is missed).
    const voices: number[] = []
    const buses: number[] = []
    for (let i = 0; i < 10; i++) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      voices.push((await readSound(page)).voices.potion)
      buses.push((await readGraph(page)).buses)
    }
    expect((await readSound(page)).played.potion, 'every click was answered').toBe(10)
    expect(voices, 'one voice of the potion after each click, a fading one counted').toEqual(Array.from({ length: 10 }, () => 1))
    expect(Math.max(...buses), 'voices wired into the master after a click').toBe(1)
    expect((await readGraph(page)).mostBuses, 'voices wired into the master at one moment, at the most').toBe(1)
    // one potion sound is eight sources (the pop, its puff of air, six pings): the voices before it are cut off
    await page.waitForTimeout(90)
    const graph = await readGraph(page)
    expect(graph.alive, 'sources still sounding or due').toBeLessThanOrEqual(8)
    expect(graph.alive).toBeGreaterThan(0)
    // 17 nodes and its own gain: nothing of the earlier voices is left in the graph
    expect(graph.connected, 'nodes connected').toBeLessThanOrEqual(18)
  })

  test('A3. after 50 plays, and after a sound that ends by itself, no node is left connected', async ({ page }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await spyAudio(page)
    await page.goto(URL_DEBUG)
    await toTiles(page)
    const names = ['Frontend', 'Backend', 'AI & Agents']
    const points: { x: number; y: number }[] = []
    for (const name of names) {
      const box = await page.getByRole('button', { name: `Shake the ${name} potion` }).boundingBox()
      if (!box) throw new Error(`no ${name} potion`)
      points.push({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
    }
    let most = 0
    for (let i = 0; i < 50; i++) {
      const at = points[i % points.length]
      if (!at) throw new Error('no point')
      await page.mouse.click(at.x, at.y)
      if (i % 5 === 4) most = Math.max(most, (await readGraph(page)).connected)
    }
    expect((await readSound(page)).played.potion).toBe(50)
    expect(most, 'the graph never grows with the number of plays').toBeLessThanOrEqual(60)
    // the last one ends by itself (0.7 s)
    await expect.poll(async () => (await readGraph(page)).connected, { timeout: 4000, message: 'nodes left connected after 50 plays' }).toBe(0)
    expect((await readGraph(page)).alive).toBe(0)
    expect((await readSound(page)).nodes, 'tracked nodes').toBe(0)
    expect((await readSound(page)).voices).toEqual({ cast: 0, potion: 0, breath: 0, sneeze: 0 })
    // one more, left alone: it ends and takes its nodes with it
    await page.mouse.click(points[0]?.x ?? 0, points[0]?.y ?? 0)
    await expect.poll(async () => (await readGraph(page)).connected).toBeGreaterThan(0)
    await expect.poll(async () => (await readGraph(page)).connected, { timeout: 4000 }).toBe(0)
    expect((await readSound(page)).nodes).toBe(0)
  })
})
