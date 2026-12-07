/**
 * DEV ONLY: measures the Knowledge Universe on the real graph and on synthetic 100 / 500 / 1,000 node sets.
 * Needs a perf build served somewhere (the synthetic sets only exist in `--mode perf`):
 *
 *   npm run build:perf
 *   npx vite preview --outDir dist-perf --port 4180 --strictPort --host 127.0.0.1
 *   node scripts/graph-perf.ts http://127.0.0.1:4180
 *
 * Reports time-to-stable (engine settle after the data digest), FPS while auto-rotating (rAF rate over
 * 5 s of continuous rendering), draw calls and triangles per frame, and JS heap after a forced GC.
 * Results go to stdout as JSON lines; docs/revamp/reports/graph-performance.md records a run.
 */
import { chromium } from '@playwright/test'

interface PerfWindow {
  __graphPerf?: { perf: { stableMs: number | null; drawCalls: number; triangles: number; nodes: number; links: number } }
}

const base = process.argv[2] ?? 'http://127.0.0.1:4180'
const SETS = [
  { name: 'real (60)', query: '' },
  { name: 'synthetic 100', query: '?synthetic=100' },
  { name: 'synthetic 500', query: '?synthetic=500' },
  { name: 'synthetic 1000', query: '?synthetic=1000' },
]
const PROFILES = [
  { name: 'desktop 1440x900', viewport: { width: 1440, height: 900 }, cpu: 1, mobile: false },
  { name: 'mobile 390x844, CPU 4x slower', viewport: { width: 390, height: 844 }, cpu: 4, mobile: true },
]

const browser = await chromium.launch({ channel: 'msedge', headless: true })
for (const profile of PROFILES) {
  for (const set of SETS) {
    const context = await browser.newContext({ viewport: profile.viewport, isMobile: profile.mobile, hasTouch: profile.mobile })
    const page = await context.newPage()
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const t0 = Date.now()
    await page.goto(`${base}/${set.query}#star-map`)
    await page.locator('[data-graph-stage]').scrollIntoViewIfNeeded()
    await page.waitForFunction(() => (window as unknown as PerfWindow).__graphPerf?.perf.stableMs != null, null, { timeout: 120_000 })
    const loadToStable = Date.now() - t0
    // auto-rotate keeps the demand frameloop rendering every frame: a fair FPS window
    const rotate = page.getByRole('button', { name: 'Auto-rotate' })
    if ((await rotate.getAttribute('aria-pressed')) !== 'true') await rotate.click()
    await page.mouse.move(2, 2)
    await page.waitForTimeout(2500)
    const fps = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let frames = 0
          const start = performance.now()
          const tick = () => {
            frames++
            if (performance.now() - start < 5000) requestAnimationFrame(tick)
            else resolve((frames * 1000) / (performance.now() - start))
          }
          requestAnimationFrame(tick)
        }),
    )
    const perf = await page.evaluate(() => {
      const p = (window as unknown as PerfWindow).__graphPerf?.perf
      if (!p) throw new Error('no perf bridge: is this a --mode perf build?')
      return { ...p }
    })
    await cdp.send('HeapProfiler.collectGarbage')
    const heap = await cdp.send('Runtime.getHeapUsage')
    console.log(
      JSON.stringify({
        profile: profile.name,
        set: set.name,
        nodes: perf.nodes,
        links: perf.links,
        stableMs: Math.round(perf.stableMs ?? -1),
        loadToStableMs: loadToStable,
        fps: Math.round(fps * 10) / 10,
        drawCalls: perf.drawCalls,
        triangles: perf.triangles,
        heapMB: Math.round((heap.usedSize / 1048576) * 10) / 10,
        errors,
      }),
    )
    await context.close()
  }
}
await browser.close()
