/**
 * Section screenshots for review: docs/revamp/reports/foundation-shots/<viewport>-<nn>-<section>.png
 * Skipped unless SHOTS=1. Motion is reduced so reveals do not hide content mid-animation.
 */
import { mkdirSync } from 'node:fs'
import { test } from '@playwright/test'
import { sections } from '../src/content/sections.ts'

test.skip(!process.env.SHOTS, 'set SHOTS=1 to capture screenshots')

const OUT = 'docs/revamp/reports/foundation-shots'
const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
]

for (const vp of VIEWPORTS) {
  test(`sections at ${vp.name}`, async ({ browser }) => {
    mkdirSync(OUT, { recursive: true })
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: 'reduce', bypassCSP: true }) // the helper style below is inline; nginx's CSP rightly blocks it
    const page = await context.newPage()
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    // lazy images below the fold would be blank in a long element screenshot
    await page.evaluate(async () => {
      const imgs = [...document.images]
      for (const img of imgs) img.loading = 'eager'
      await Promise.all(imgs.map((img) => (img.complete ? Promise.resolve() : new Promise((r) => img.addEventListener('load', r, { once: true })))))
    })
    // the viewport as a visitor first sees it, header included
    await page.screenshot({ path: `${OUT}/${vp.name}-00-first-view.png` })
    // fixed chrome would be stitched into the middle of tall sections
    await page.addStyleTag({ content: 'body > div > header, [data-inert-when-menu].fixed { visibility: hidden !important; }' })
    for (const [i, s] of sections.entries()) {
      const el = page.locator(`#${s.id}`)
      await el.scrollIntoViewIfNeeded()
      await page.waitForTimeout(150)
      await el.screenshot({ path: `${OUT}/${vp.name}-${String(i + 1).padStart(2, '0')}-${s.id}.png` })
    }
    await page.goto('/knowledge/laravel/')
    await page.screenshot({ path: `${OUT}/${vp.name}-11-knowledge-node.png`, fullPage: true })

    await page.goto('/')
    await page.getByRole('button', { name: /Chat with Safwan/ }).click()
    await page.screenshot({ path: `${OUT}/${vp.name}-12-chat-open.png` })
    if (vp.name === 'mobile') {
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Menu' }).click()
      await page.screenshot({ path: `${OUT}/${vp.name}-13-menu-open.png` })
    }
    await context.close()
  })
}
