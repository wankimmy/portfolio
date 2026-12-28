/**
 * Draws the magic wand cursors into public/cursors/ (owner, 2026-12-28; .bossku/DESIGN.md, "Cursor"):
 *   node scripts/build-cursors.ts
 * The sticker style: ink outline and blue, with a white keyline outside the ink so it reads on the dark page too.
 * 32px and 64px (for hi-dpi). The hotspot is the middle of the tip star, (8, 8) in the 32px drawing: src/styles.css.
 * Renders in the installed Microsoft Edge. The PNGs are committed; run it only when the drawing changes.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const INK = '#14161b'
const BLUE = '#26419e'
const LIGHT = '#8fa5f2'
const WHITE = '#ffffff'

/** A four-point star round (cx, cy) with arms of r. */
const star = (cx: number, cy: number, r: number): string => {
  const k = r * 0.24
  return `M${cx} ${cy - r}Q${cx + k} ${cy - k} ${cx + r} ${cy}Q${cx + k} ${cy + k} ${cx} ${cy + r}Q${cx - k} ${cy + k} ${cx - r} ${cy}Q${cx - k} ${cy - k} ${cx} ${cy - r}Z`
}
/** An outlined shape: white keyline, ink edge, then the fill. */
const sticker = (d: string, fill: string): string =>
  `<path d="${d}" fill="none" stroke="${WHITE}" stroke-width="4" stroke-linejoin="round"/>` +
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="2" stroke-linejoin="round" paint-order="stroke"/>`
const shaft = (fill: string): string =>
  [
    [WHITE, 9],
    [INK, 7],
    [fill, 3.5],
  ]
    .map(([colour, width]) => `<path d="M10.5 10.5 27 27" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" fill="none"/>`)
    .join('') + `<path d="M22.5 22.5 27 27" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" fill="none"/>`

const drawings: Record<string, string> = {
  wand: shaft(BLUE) + sticker(star(8, 8, 5.8), BLUE),
  // over a link or a button: the tip is lit and throws two sparks
  'wand-charged':
    shaft(BLUE) +
    sticker(star(8, 8, 5.9), LIGHT) +
    `<path d="${star(8, 8, 2.6)}" fill="${WHITE}"/>` +
    sticker(star(21.5, 6.5, 3.5), BLUE) +
    sticker(star(6.5, 21.5, 3), BLUE),
}

mkdirSync('public/cursors', { recursive: true })
const browser = await chromium.launch({ channel: 'msedge' })
for (const [name, body] of Object.entries(drawings)) {
  for (const scale of [1, 2]) {
    const page = await browser.newPage({ viewport: { width: 32, height: 32 }, deviceScaleFactor: scale })
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${body}</svg>`)
    writeFileSync(`public/cursors/${name}${scale === 2 ? '-2x' : ''}.png`, await page.screenshot({ omitBackground: true }))
    await page.close()
  }
}
await browser.close()
