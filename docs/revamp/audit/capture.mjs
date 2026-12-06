// Phase 1 baseline captures of the live site (https://safwanhakim.com).
//
//   node docs/revamp/audit/capture.mjs
//
// Playwright is not a dependency of this repo: it is borrowed from ../sepang-rush
// (the same way tools/capture_project_shots.mjs does), driving the installed
// Microsoft Edge. No bundled browser is downloaded.
//
// Output: docs/revamp/audit/screenshots/
//   <label>-00-full.jpg                     whole page, one shot (JPEG q80, tall pages)
//   <label>-<nn>-<section>.png              one shot per section, page order (01-12)
//   <label>-13-chat.png                     the open chat panel, its own page
//
// Fixed chrome (skip link, header, chat launcher) is hidden for the section pass so it
// is not stitched into the middle of a tall section; the header and menu are documented
// in content-inventory.md §0. 'projects' and 'knowledge-graph' are pinned/scroll-driven
// several screens tall, so they are shot as the viewport at their top.
//
// ?intro=0 skips the title screen and the intro film. Every section is scrolled
// to first so lazy media and scroll-reveal tweens run before the shot.
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.join(here, 'screenshots')
const from = path.resolve(process.argv[2] || path.join(here, '..', '..', '..', '..', 'sepang-rush'))
const { chromium } = createRequire(path.join(from, 'package.json'))('playwright')

const URL = 'https://safwanhakim.com/?intro=0'

// Page order, with the stable id each section carries in the live DOM.
const SECTIONS = [
  ['01', 'hero', '#home'],
  ['02', 'about', '#about'],
  ['03', 'encounter-naga', '#encounter-naga'],
  ['04', 'skills', '#tech'],
  ['05', 'experience', '#experience'],
  ['06', 'projects', '#projects'],
  ['07', 'encounter-phoenix', '#encounter-phoenix'],
  ['08', 'services', '#services'],
  ['09', 'pricing', '#pricing'],
  ['10', 'certificates', '#certificates'],
  ['11', 'knowledge-graph', '#star-map'],
  ['12', 'contact', '#contact'],
]

const VIEWPORTS = [
  ['desktop', { width: 1440, height: 900 }],
  ['mobile', { width: 390, height: 844 }],
]

fs.mkdirSync(outDir, { recursive: true })

const browser = await chromium.launch({ channel: 'msedge' })

for (const [label, viewport] of VIEWPORTS) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  const page = await context.newPage()
  await page.goto(URL, { waitUntil: 'load', timeout: 60000 })
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
  await page.waitForTimeout(3500) // dragon GLB, fonts, entrance tweens

  // Walk the page once so every scroll-reveal, pinned section and lazy image runs.
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.6
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y)
      await new Promise((r) => setTimeout(r, 260))
    }
    window.scrollTo(0, document.body.scrollHeight)
    await new Promise((r) => setTimeout(r, 1200))
    window.scrollTo(0, 0)
  })
  await page.waitForTimeout(1500)

  const full = path.join(outDir, `${label}-00-full.jpg`)
  await page.screenshot({ path: full, fullPage: true, type: 'jpeg', quality: 80 })
  console.log(`ok   ${path.basename(full)} ${(fs.statSync(full).size / 1024).toFixed(0)} KB`)

  // Element shots stitch a tall section into one still, so fixed chrome (the header
  // and the skip link) gets baked in mid-section and covers copy. Neither belongs to
  // the section content, and both are documented in content-inventory.md §0.
  await page.addStyleTag({
    content: '.skip-link, .nav, .chat-widget { display: none !important }',
  })

  for (const [nn, name, selector] of SECTIONS) {
    const el = await page.$(selector)
    if (!el) {
      console.log(`miss ${label} ${selector}`)
      continue
    }
    await el.scrollIntoViewIfNeeded()
    await page.waitForTimeout(900)

    const box = await el.boundingBox()
    const file = path.join(outDir, `${label}-${nn}-${name}.png`)
    // Pinned, scroll-driven sections cannot be stitched into one still: shoot the viewport at their top.
    if (name === 'projects' || name === 'knowledge-graph') {
      // Pinned/scroll-driven sections are several screens tall by design: shoot the
      // viewport with the section's top at the top of the screen, which is what a
      // visitor sees at that scroll point. scrollIntoViewIfNeeded lands mid-pin.
      const { width } = viewport
      await page.evaluate((sel) => {
        const top = document.querySelector(sel).getBoundingClientRect().top + window.scrollY
        window.scrollTo(0, top)
      }, selector)
      await page.waitForTimeout(1400) // let the pin and its horizontal tween settle
      await page.screenshot({
        path: file,
        type: 'png',
        clip: { x: 0, y: 0, width, height: viewport.height },
      })
      console.log(`ok   ${path.basename(file)} (viewport, section is ${Math.round(box.height)}px tall)`)
    } else {
      try {
        await el.screenshot({ path: file, type: 'png' })
        console.log(`ok   ${path.basename(file)} ${(fs.statSync(file).size / 1024).toFixed(0)} KB`)
      } catch (error) {
        await page.screenshot({ path: file, type: 'png' })
        console.log(`ok   ${path.basename(file)} (viewport fallback: ${error.message.split('\n')[0]})`)
      }
    }
  }

  // Chat is a floating surface, not a page section. It is fixed to the viewport, so
  // shoot it on its own page with the section-chrome override absent.
  const chatPage = await context.newPage()
  await chatPage.goto(URL, { waitUntil: 'load', timeout: 60000 })
  await chatPage.waitForTimeout(4000)
  await chatPage.click('.chat-widget__launcher')
  await chatPage.waitForTimeout(1600)
  const chat = path.join(outDir, `${label}-13-chat.png`)
  await chatPage.screenshot({ path: chat, type: 'png' })
  console.log(`ok   ${path.basename(chat)} ${(fs.statSync(chat).size / 1024).toFixed(0)} KB`)
  await chatPage.close()

  await context.close()
}

await browser.close()
