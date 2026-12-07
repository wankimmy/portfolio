/**
 * Scroll motion (src/motion): Lenis + scrubbed ScrollTrigger choreography.
 * Content must never depend on it: every heading ends visible in its final place, reduced motion shows
 * everything untouched with no Lenis, and anchors still land on their sections.
 */
import { expect, type Page } from '@playwright/test'
import { sections } from '../src/content/sections.ts'
import { test } from './helpers.ts'

const lenisOn = (page: Page): Promise<boolean> => page.evaluate(() => document.documentElement.classList.contains('lenis'))

async function waitForMotion(page: Page): Promise<void> {
  await page.waitForFunction(() => document.documentElement.classList.contains('lenis'), undefined, { timeout: 10_000 })
}

/** Waits until the scroll position has held still for 250 ms (a smooth scroll finished). */
async function settleScroll(page: Page): Promise<void> {
  let last = -1
  await expect
    .poll(
      async () => {
        const y = await page.evaluate(() => Math.round(window.scrollY))
        const still = y === last
        last = y
        return still
      },
      { intervals: [250], timeout: 10_000 },
    )
    .toBe(true)
}

/** Opacity and transform of the heading, everything inside it and its ancestors up to the section. */
async function headingState(page: Page, id: string): Promise<{ hidden: string[]; moved: string[] }> {
  return page.evaluate((sectionId) => {
    const section = document.getElementById(sectionId)
    const heading = section?.querySelector('h1, h2')
    if (!section || !heading) return { hidden: ['no heading'], moved: [] }
    const chain: Element[] = [...heading.querySelectorAll('*'), heading]
    for (let el = heading.parentElement; el && el !== section.parentElement; el = el.parentElement) chain.push(el)
    const identity = (t: string): boolean => t === 'none' || /^matrix\(1, 0, 0, 1, 0, 0\)$/.test(t)
    const name = (el: Element): string => `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 40)}`
    return {
      hidden: chain.filter((el) => Number(getComputedStyle(el).opacity) < 0.999).map(name),
      moved: chain.filter((el) => !identity(getComputedStyle(el).transform)).map((el) => `${name(el)} ${getComputedStyle(el).transform}`),
    }
  }, id)
}

/** Brings a section's heading to the reading position and waits for the scrub to settle. */
async function readSection(page: Page, id: string): Promise<void> {
  await page.evaluate((sectionId) => {
    const heading = document.getElementById(sectionId)?.querySelector('h1, h2')
    if (!heading) return
    const top = sectionId === 'home' ? 0 : heading.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.3
    window.scrollTo(0, Math.max(0, top))
  }, id)
  await page.waitForTimeout(1600)
}

for (const vp of [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
]) {
  test.describe(`motion at ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } })

    test('every section heading ends visible and in place, after fast scrolling down and back up', async ({ page }) => {
      test.setTimeout(90_000)
      await page.goto('/')
      await waitForMotion(page)
      // fast: big wheel flicks to the bottom and back to the top
      await page.mouse.move(vp.width / 2, vp.height / 2)
      for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 2500)
      await page.waitForTimeout(800)
      for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -2500)
      await page.waitForTimeout(800)
      await page.keyboard.press('End')
      await page.waitForTimeout(300)
      await page.keyboard.press('Home')
      await page.waitForTimeout(300)

      for (const s of sections) {
        await readSection(page, s.id)
        const state = await headingState(page, s.id)
        expect(state.hidden, `#${s.id} heading still hidden`).toEqual([])
        expect(state.moved, `#${s.id} heading not in its final place`).toEqual([])
      }
    })
  })
}

test.describe('with Lenis on', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  // Owner, 2026-12-07: the section menu is gone. This replaces 'nav anchors land on their sections and move
  // focus there': the links that are left glide through Lenis, and every section is reached by its deep link.
  test('the in-page links that are left glide to their target and move focus there', async ({ page }) => {
    await page.goto('/')
    await waitForMotion(page)
    const landed = (id: string): Promise<boolean> =>
      page.locator(`#${id}`).evaluate((el) => {
        const top = Math.round(el.getBoundingClientRect().top)
        const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
        return (top > 60 && top < 110) || (atBottom && top > 0)
      })
    // the hero's "View projects"
    await page.getByRole('link', { name: 'View projects', exact: true }).click()
    await expect(page).toHaveURL(/#projects$/)
    await expect.poll(() => landed('projects'), { message: '#projects lands just under the header', timeout: 6000 }).toBe(true)
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('projects')
    // the seal in the header: back to the top
    await page.getByRole('link', { name: 'SH, Safwan Hakim, back to top', exact: true }).click()
    await expect(page).toHaveURL(/#home$/)
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY)), { timeout: 6000 }).toBe(0)
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('home')
  })

  test('a deep link to each section lands just under the header, with Lenis running', async ({ page }) => {
    test.setTimeout(120_000)
    for (const s of sections.filter((x) => x.id !== 'home')) {
      await page.goto(`/#${s.id}`)
      await waitForMotion(page)
      // lands just under the sticky header (72px + 16px of air), unless the page cannot scroll that far
      await expect
        .poll(
          async () =>
            page.locator(`#${s.id}`).evaluate((el) => {
              const top = Math.round(el.getBoundingClientRect().top)
              const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
              return (top > 60 && top < 110) || (atBottom && top > 0)
            }),
          { message: `/#${s.id} lands just under the header`, timeout: 6000 },
        )
        .toBe(true)
    }
  })

  test('a glide gives way: a key or an outside scroll during the wheel glide is kept, not pulled back', async ({ page }) => {
    await page.goto('/')
    await waitForMotion(page)
    await page.mouse.move(720, 450)
    const glide = async (): Promise<void> => {
      await page.mouse.wheel(0, 900)
      // well inside the glide: the page has started to move and is far from where the wheel sends it
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(60)
    }

    // scrollIntoView (what a list link, find-in-page or focus does) while the page still glides
    await glide()
    await page.evaluate(() => {
      document.getElementById('projects')?.scrollIntoView({ block: 'start', behavior: 'instant' })
    })
    const at = await page.evaluate(() => Math.round(window.scrollY))
    await page.waitForTimeout(1500)
    expect(Math.abs((await page.evaluate(() => Math.round(window.scrollY))) - at), 'the page stays where scrollIntoView put it').toBeLessThan(3)

    // a key while the page still glides: Home goes to the top and stays there
    await glide()
    await page.keyboard.press('Home')
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY)), { timeout: 5000 }).toBeLessThan(5)
    await page.waitForTimeout(1500)
    expect(await page.evaluate(() => Math.round(window.scrollY))).toBeLessThan(5)

    // and the wheel still glides afterwards
    await page.mouse.wheel(0, 600)
    await settleScroll(page)
    expect(await page.evaluate(() => Math.round(window.scrollY))).toBeGreaterThan(500)
  })

  test('a glide gives way to a jump that lands exactly where the glide was going', async ({ page }) => {
    await page.goto('/')
    await waitForMotion(page)
    await page.mouse.move(720, 450)
    // where one wheel flick from the top ends
    await page.mouse.wheel(0, 900)
    await settleScroll(page)
    const target = await page.evaluate(() => Math.round(window.scrollY))
    expect(target).toBeGreaterThan(600)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await settleScroll(page)

    // the same flick again; in the middle of the glide the page jumps to that very spot by itself
    await page.mouse.wheel(0, 900)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(60)
    const low = await page.evaluate(
      (to) =>
        new Promise<{ from: number; lowest: number }>((done) => {
          const from = window.scrollY
          window.scrollTo({ top: to, behavior: 'instant' })
          let lowest = window.scrollY
          const end = performance.now() + 1200
          const tick = (): void => {
            lowest = Math.min(lowest, window.scrollY)
            if (performance.now() < end) requestAnimationFrame(tick)
            else done({ from, lowest })
          }
          requestAnimationFrame(tick)
        }),
      target,
    )
    expect(low.from, 'the jump came in the middle of the glide').toBeLessThan(target - 100)
    // every frame after the jump stays there: the glide does not pull the page back to run its course again
    expect(low.lowest, 'lowest scroll position after the jump').toBeGreaterThan(target - 3)
  })

  test('keyboard scrolling still works', async ({ page }) => {
    await page.goto('/')
    await waitForMotion(page)
    await page.locator('body').click({ position: { x: 5, y: 300 } })
    await page.keyboard.press('PageDown')
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300)
    await settleScroll(page)
    // Under 8 parallel workers Edge sometimes drops a keyboard scroll that starts right after another one ends:
    // instrumented, nothing on the page prevented the key or moved the scroll, the browser just did not start
    // it. So the key is pressed again if the page has not moved; the claim is that keyboard scrolling reaches
    // the end with Lenis running, which a script blocking keys would still fail.
    const gap = () => page.evaluate(() => Math.round(window.scrollY + window.innerHeight - document.documentElement.scrollHeight))
    await expect(async () => {
      if ((await gap()) < -5) await page.keyboard.press('End')
      await expect.poll(gap, { timeout: 3000 }).toBeGreaterThan(-5)
    }).toPass({ timeout: 15_000 })
    await page.keyboard.press('Home')
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5)
  })

  test('the skip link still moves focus to the main content', async ({ page }) => {
    await page.goto('/')
    await waitForMotion(page)
    // With motion on, the intro has just been left (owner, 2026-12-07: the intro is on every load), and focus is
    // on the first stop of the page, the skip link itself (round 7; it was on the main landmark, five stops on).
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#main$/)
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('main')
  })
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('no Lenis, and nothing is hidden or moved on load', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('load')
    await page.waitForTimeout(3000) // past the idle point where motion would start
    expect(await lenisOn(page)).toBe(false)
    const offenders = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('main *, footer *')]
        .filter((el) => !el.closest('.sr-only'))
        // the magic layer's own decorations: the static dragon image and stage floors give way to the 3D dragon,
        // and the Pet button follows it; none of them is page content or scroll motion
        .filter((el) => !el.closest('[data-stage], .pet-frosty'))
        .filter((el) => {
          const cs = getComputedStyle(el)
          return Number(cs.opacity) < 1 || cs.transform !== 'none' || cs.clipPath !== 'none'
        })
        .slice(0, 10)
        .map((el) => `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 50)}`),
    )
    expect(offenders).toEqual([])
    // and no motion chunk was even loaded
    const scripts = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name))
    expect(scripts.some((s) => /\/(scroll|sections|ScrollTrigger)-[\w-]+\.js$/.test(s))).toBe(false)
  })
})

test.describe('motion start states never widen the page', () => {
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    test(`no horizontal overflow at ${String(width)}px with motion on`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      await waitForMotion(page)
      await page.waitForTimeout(500)
      for (const y of [0, 0.25, 0.5, 0.75, 1]) {
        await page.evaluate((share) => {
          window.scrollTo(0, (document.documentElement.scrollHeight - window.innerHeight) * share)
        }, y)
        await page.waitForTimeout(300)
        const { scroll, client } = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          client: document.documentElement.clientWidth,
        }))
        expect(scroll, `at ${String(y * 100)}% of the page`).toBeLessThanOrEqual(client)
      }
    })
  }
})
