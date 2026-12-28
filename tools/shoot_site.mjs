// Screenshots of the local site for visual review, plus the social share image.
//   node tools/shoot_site.mjs [baseUrl] [outDir] [playwrightProjectDir] [--og-only]
// Writes phone (390x844) and desktop (1440x900) shots, first screen and full
// page, with motion on and with prefers-reduced-motion, and og-cover.jpg (--og-only:
// just that one, with this repo's Playwright and Edge). The dragon blinks, so
// og-cover-frame-N.jpg are written too: check og-cover.jpg has open eyes (else
// take another frame) before copying it to public/images/.
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const ogOnly = process.argv.includes('--og-only')
const args = process.argv.slice(2).filter((a) => a !== '--og-only')
const base = args[0] || 'http://localhost:5173'
const outDir = path.resolve(args[1] || path.join(here, '..', '.bossku', 'shots'))
const from = path.resolve(args[2] || path.join(here, '..', '..', 'sepang-rush'))

fs.mkdirSync(outDir, { recursive: true })

async function shootPages() {
  const { chromium } = createRequire(path.join(from, 'package.json'))('playwright')
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })

  const SIZES = [
    ['phone-390', 390, 844],
    ['desktop-1440', 1440, 900],
  ]

  for (const reduced of [false, true]) {
    for (const [name, width, height] of SIZES) {
      const context = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: 1,
        reducedMotion: reduced ? 'reduce' : 'no-preference',
        hasTouch: width < 800,
        isMobile: width < 800,
      })
      const page = await context.newPage()
      const errors = []
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.goto(`${base}/?intro=0`, { waitUntil: 'load' })
      await page.waitForTimeout(reduced ? 1500 : 9000)
      const tag = `${name}${reduced ? '-reduced' : ''}`
      await page.screenshot({ path: path.join(outDir, `${tag}.png`) })
      if (reduced || width < 800) {
        // full page only where nothing is pinned or scroll-driven
        await page.screenshot({ path: path.join(outDir, `${tag}-full.png`), fullPage: true })
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      console.log(`${tag}: horizontal overflow ${overflow}px, console errors ${errors.length}`)
      errors.slice(0, 5).forEach((e) => console.log('   ', e.slice(0, 200)))
      await context.close()
    }
  }
  await browser.close()
}

if (!ogOnly) await shootPages()

// social share image: the real hero. A 1500x788 layout at scale 0.8 gives 1200x630.
const { chromium } = createRequire(path.join(here, '..', 'package.json'))('@playwright/test')
const browser = await chromium.launch({ channel: 'msedge' })
const og = await browser.newContext({ viewport: { width: 1500, height: 788 }, deviceScaleFactor: 0.8, bypassCSP: true })
const page = await og.newPage()
await page.goto(`${base}/`, { waitUntil: 'load' })
await page.getByRole('button', { name: 'Skip intro' }).click()
await page.waitForTimeout(9000)
await page.addStyleTag({ content: '.chat-hint, [aria-controls="chat-panel"] { visibility: hidden !important; }' })
for (let i = 1; i <= 5; i++) {
  await page.screenshot({ path: path.join(outDir, `og-cover-frame-${i}.jpg`), type: 'jpeg', quality: 88 })
  await page.waitForTimeout(400)
}
fs.copyFileSync(path.join(outDir, 'og-cover-frame-1.jpg'), path.join(outDir, 'og-cover.jpg'))
console.log(`og-cover.jpg written to ${outDir}`)
await browser.close()
