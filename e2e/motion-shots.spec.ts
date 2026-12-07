/**
 * Evidence of the scroll motion for review (skipped unless SHOTS=1):
 * - docs/revamp/reports/foundation-shots/motion/<section>-strip.jpg: five scroll positions side by side
 * - docs/revamp/reports/foundation-shots/motion/fps.json: rAF frame timing during a Lenis-driven wheel scroll
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { test } from './helpers.ts'

test.skip(!process.env.SHOTS, 'set SHOTS=1 to capture motion evidence')

const OUT = 'docs/revamp/reports/foundation-shots/motion'
const STEPS = [0.72, 0.52, 0.34, 0.16, -0.04] // where the section top sits, as a share of the viewport height

test('scroll-progress strips for three sections', async ({ browser }) => {
  test.setTimeout(120_000)
  mkdirSync(OUT, { recursive: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await page.goto('/')
  await page.waitForFunction(() => document.documentElement.classList.contains('lenis'), undefined, { timeout: 10_000 })
  await page.evaluate(() => document.fonts.ready)

  for (const id of ['experience', 'star-map', 'projects']) {
    const frames: string[] = []
    for (const [i, step] of STEPS.entries()) {
      await page.evaluate(
        ([sectionId, share]) => {
          const el = document.getElementById(sectionId)
          if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - window.innerHeight * (share))
        },
        [id, step] as const,
      )
      await page.waitForTimeout(1400) // let the scrub settle
      const file = `${OUT}/${id}-${String(i + 1)}.jpg`
      await page.screenshot({ path: file, type: 'jpeg', quality: 70 })
      frames.push(readFileSync(file).toString('base64'))
    }
    // lay the five frames side by side in one image
    const strip = await context.newPage()
    await strip.setViewportSize({ width: 1800, height: 260 })
    await strip.setContent(
      `<body style="margin:0;display:flex;gap:6px;background:#fff">${frames
        .map((b64, i) => `<figure style="margin:0;flex:1"><img style="width:100%;display:block" src="data:image/jpeg;base64,${b64}"><figcaption style="font:12px sans-serif;padding:2px 4px">${String(i + 1)}: top at ${String(Math.round((STEPS[i] ?? 0) * 100))}%</figcaption></figure>`)
        .join('')}</body>`,
    )
    await strip.screenshot({ path: `${OUT}/${id}-strip.jpg`, type: 'jpeg', quality: 75, fullPage: true })
    await strip.close()
    // keep only the strip
    for (let i = 1; i <= STEPS.length; i++) rmSync(`${OUT}/${id}-${String(i)}.jpg`)
  }
  await context.close()
})

test('scroll frame timing', async ({ browser }) => {
  test.setTimeout(60_000)
  mkdirSync(OUT, { recursive: true })
  const results: Record<string, unknown>[] = []
  for (const vp of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
    const page = await context.newPage()
    await page.goto('/')
    await page.waitForFunction(() => document.documentElement.classList.contains('lenis'), undefined, { timeout: 10_000 })
    await page.evaluate(() => {
      const w = window as unknown as { __frames: number[]; __stop: boolean }
      w.__frames = []
      w.__stop = false
      let last = performance.now()
      const loop = (now: number): void => {
        w.__frames.push(now - last)
        last = now
        if (!w.__stop) requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
    })
    await page.mouse.move(vp.width / 2, vp.height / 2)
    // a steady wheel scroll down most of the page (about 4 seconds)
    for (let i = 0; i < 60; i++) {
      await page.mouse.wheel(0, 180)
      await page.waitForTimeout(60)
    }
    await page.waitForTimeout(600)
    const frames = await page.evaluate(() => {
      const w = window as unknown as { __frames: number[]; __stop: boolean }
      w.__stop = true
      return w.__frames.slice(2)
    })
    const sorted = [...frames].sort((a, b) => a - b)
    const total = frames.reduce((s, f) => s + f, 0)
    results.push({
      viewport: vp.name,
      frames: frames.length,
      averageFps: Math.round((frames.length / total) * 1000 * 10) / 10,
      p95FrameMs: Math.round((sorted[Math.floor(sorted.length * 0.95)] ?? 0) * 10) / 10,
      longFrames: frames.filter((f) => f > 25).length,
      scrolledPx: await page.evaluate(() => Math.round(window.scrollY)),
    })
    await context.close()
  }
  writeFileSync(`${OUT}/fps.json`, `${JSON.stringify({ measured: new Date().toISOString(), browser: 'Microsoft Edge (headless, Playwright)', results }, null, 2)}\n`)
  for (const r of results) expect(r.frames).toBeGreaterThan(30)
})
