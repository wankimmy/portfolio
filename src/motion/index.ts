/**
 * Progressive enhancement entry for all motion: Lenis smooth scroll plus the per-section scroll choreography.
 * - Loads after the page is idle, as a separate chunk, so it never competes with first paint.
 * - Under prefers-reduced-motion nothing loads: native scrolling and every element in its final state.
 * - Content never depends on it: the prerendered HTML shows everything, and start states are set in JS.
 * - `teardownMotion()` stops the Lenis loop and reverts the matchMedia context: the 3D phase reuses it.
 */
const REDUCED = '(prefers-reduced-motion: reduce)'

let stopLenis: (() => void) | null = null
let motionContext: { revert: () => void } | null = null
let cleanups: (() => void)[] = []

export function startMotion(): void {
  if (typeof window === 'undefined' || window.matchMedia(REDUCED).matches) return
  const begin = (): void => {
    void load()
  }
  const idle = (): void => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(begin, { timeout: 2000 })
    else setTimeout(begin, 1000)
  }
  if (document.readyState === 'complete') idle()
  else window.addEventListener('load', idle, { once: true })
}

/** Stops the Lenis loop, reverts every ScrollTrigger context and removes the refresh listeners. */
export function teardownMotion(): void {
  for (const undo of cleanups) undo()
  cleanups = []
  motionContext?.revert()
  motionContext = null
  stopLenis?.()
  stopLenis = null
}

async function load(): Promise<void> {
  const [{ startSmoothScroll }, { buildSectionMotion }, { ScrollTrigger }] = await Promise.all([
    import('./scroll.ts'),
    import('./sections.ts'),
    import('gsap/ScrollTrigger'),
  ])
  if (window.matchMedia(REDUCED).matches) return
  stopLenis = startSmoothScroll()
  motionContext = buildSectionMotion()

  // triggers measure the layout: measure again once fonts and images settle, and when an accordion opens
  let queued = 0
  const refresh = (): void => {
    cancelAnimationFrame(queued)
    queued = requestAnimationFrame(() => {
      ScrollTrigger.refresh()
    })
  }
  void document.fonts.ready.then(refresh)
  for (const img of document.images) {
    if (!img.complete) {
      img.addEventListener('load', refresh, { once: true })
      cleanups.push(() => {
        img.removeEventListener('load', refresh)
      })
    }
  }
  document.addEventListener('toggle', refresh, true)
  cleanups.push(() => {
    cancelAnimationFrame(queued)
    document.removeEventListener('toggle', refresh, true)
  })
  // window resize is handled by ScrollTrigger itself
}
