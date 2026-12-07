/**
 * MotionPreferences: what this visitor's magic layer may do. Main chunk, no three.js.
 * - reduced motion (live): no intro flight, no fidgets beyond blinking, crossfades instead of flights;
 * - the old first-visit flag is only cleared (the intro shows on every load now; owner, 2026-12-07);
 * - phone layout (< 64rem or a coarse pointer): smaller dragon, simpler choreography.
 */
import { useSyncExternalStore } from 'react'

export const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'
/** The flag that once made the intro a first-visit thing. Nothing reads it any more. */
const OLD_INTRO_KEY = 'magic:intro-seen'

export const prefersReducedMotion = (): boolean => typeof window !== 'undefined' && window.matchMedia(REDUCED_QUERY).matches

/** Migration: removes the flag an earlier build left in this browser. Storage that throws is left alone. */
export function forgetIntroFlag(): void {
  try {
    window.localStorage.removeItem(OLD_INTRO_KEY)
  } catch {
    // storage blocked: nothing was stored, nothing to remove
  }
}

/**
 * Does this address open at the top of the page? No hash, or one that names the top itself: #home is the hero and
 * #main the landmark that starts with it (the seal, "Back to top" and the skip link leave them in the address
 * bar, so a refresh after one of them is a refresh at the top). Any other hash is a deep link down the page.
 */
export const opensAtTop = (): boolean => ['', '#', '#home', '#main'].includes(window.location.hash)

/**
 * Did the visitor come to this page with Back or Forward? Then it is a page they have already seen: the browser
 * puts it back where they left it, and there is no intro (round 7). Every other load is a fresh one or a refresh.
 */
export const cameBack = (): boolean =>
  (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'back_forward'

/** Phones and small tablets: the stage boxes sit in the section padding (src/components/Stage.tsx). */
export const COMPACT_QUERY = '(max-width: 63.999rem)'
export const isCompact = (): boolean => typeof window !== 'undefined' && window.matchMedia(COMPACT_QUERY).matches

export const isCoarsePointer = (): boolean => typeof window !== 'undefined' && window.matchMedia('(hover: none), (pointer: coarse)').matches

/** The ?debug=magic switch for the read-only test hook (window.__magic) in production builds. */
export const debugMagic = (): boolean =>
  typeof window !== 'undefined' && (import.meta.env.DEV || new URLSearchParams(window.location.search).get('debug') === 'magic')

/**
 * Test knob, only behind ?debug=magic: `&idle=Yawn` makes the next idle behaviours that one, a second or so
 * apart, so an e2e test can see a rare behaviour without waiting minutes. Production visits never read it.
 */
export const debugIdle = (): string | null => (debugMagic() ? new URLSearchParams(window.location.search).get('idle') : null)

/** Live reduced-motion state for components (follows the OS or browser setting while the page is open). */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduced, prefersReducedMotion, () => false)
}

function subscribeReduced(onChange: () => void): () => void {
  const media = window.matchMedia(REDUCED_QUERY)
  media.addEventListener('change', onChange)
  return () => {
    media.removeEventListener('change', onChange)
  }
}
