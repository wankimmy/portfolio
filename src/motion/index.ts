/**
 * Progressive enhancement entry for all motion: Lenis smooth scroll plus the per-section scroll choreography.
 * - Loads after the page is idle, as a separate chunk, so it never competes with first paint.
 * - Under prefers-reduced-motion nothing loads: native scrolling and every element in its final state.
 * - Content never depends on it: the prerendered HTML shows everything, and start states are set in JS.
 * - `teardownMotion()` stops the Lenis loop and reverts the matchMedia context: the 3D phase reuses it.
 *
 * Start and teardown race safely: every start bumps a generation number, and teardown bumps it too and cancels
 * the pending load listener or idle callback. load() re-checks the generation after each await, so a teardown
 * that lands while the chunks are still downloading wins and nothing starts afterwards. startMotion() is
 * idempotent: a second call while loading or running is a no-op.
 */
const REDUCED = '(prefers-reduced-motion: reduce)'

let stopLenis: (() => void) | null = null
let motionContext: { revert: () => void } | null = null
let cleanups: (() => void)[] = []
/** bumped by every start and every teardown; a load() from an older generation exits */
let generation = 0
/** 'idle' (nothing), 'pending' (waiting for load/idle or for the chunks), 'running' */
let state: 'idle' | 'pending' | 'running' = 'idle'
let cancelPending: (() => void) | null = null

/** Test seam: the current lifecycle state. */
export const motionState = (): 'idle' | 'pending' | 'running' => state

export function startMotion(): void {
  if (typeof window === 'undefined' || window.matchMedia(REDUCED).matches) return
  if (state !== 'idle') return
  state = 'pending'
  const gen = ++generation
  let idleId: number | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  const begin = (): void => {
    void load(gen)
  }
  const idle = (): void => {
    if ('requestIdleCallback' in window) idleId = window.requestIdleCallback(begin, { timeout: 2000 })
    else timer = setTimeout(begin, 1000)
  }
  cancelPending = () => {
    window.removeEventListener('load', idle)
    if (idleId !== null && 'cancelIdleCallback' in window) window.cancelIdleCallback(idleId)
    if (timer !== null) clearTimeout(timer)
  }
  if (document.readyState === 'complete') idle()
  else window.addEventListener('load', idle, { once: true })
}

/** Stops the Lenis loop, reverts every ScrollTrigger context and removes the refresh listeners. */
export function teardownMotion(): void {
  generation++
  cancelPending?.()
  cancelPending = null
  for (const undo of cleanups) undo()
  cleanups = []
  motionContext?.revert()
  motionContext = null
  stopLenis?.()
  stopLenis = null
  state = 'idle'
}

async function load(gen: number): Promise<void> {
  const [{ startSmoothScroll }, { buildSectionMotion }, { ScrollTrigger }] = await Promise.all([
    import('./scroll.ts'),
    import('./sections.ts'),
    import('gsap/ScrollTrigger'),
  ])
  // a teardown (or a newer start) happened while the chunks were loading
  if (gen !== generation) return
  cancelPending = null
  if (window.matchMedia(REDUCED).matches) {
    state = 'idle'
    return
  }
  stopLenis = startSmoothScroll()
  motionContext = buildSectionMotion()
  state = 'running'

  // triggers measure the layout: measure again once fonts and images settle, and when an accordion opens
  let queued = 0
  const refresh = (): void => {
    cancelAnimationFrame(queued)
    queued = requestAnimationFrame(() => {
      ScrollTrigger.refresh()
    })
  }
  void document.fonts.ready.then(() => {
    if (gen === generation) refresh()
  })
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
