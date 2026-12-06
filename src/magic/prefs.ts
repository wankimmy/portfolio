/**
 * MotionPreferences: what this visitor's magic layer may do. Main chunk, no three.js.
 * - reduced motion (live): no intro flight, no fidgets beyond blinking, crossfades instead of flights;
 * - the first-visit flag (localStorage, every access wrapped: private windows and blocked storage throw);
 * - phone layout (< 64rem or a coarse pointer): smaller dragon, simpler choreography.
 */
import { useSyncExternalStore } from 'react'

export const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'
export const INTRO_KEY = 'magic:intro-seen'

export const prefersReducedMotion = (): boolean => typeof window !== 'undefined' && window.matchMedia(REDUCED_QUERY).matches

/** True when the intro already played (or was skipped) in this browser. Storage errors count as "seen". */
export function introSeen(): boolean {
  try {
    return window.localStorage.getItem(INTRO_KEY) === '1'
  } catch {
    // no storage: never force an intro that could replay on every visit
    return true
  }
}

export function markIntroSeen(): void {
  try {
    window.localStorage.setItem(INTRO_KEY, '1')
  } catch {
    // storage blocked: nothing to remember, nothing to break
  }
}

/** Phones and small tablets: the stage boxes sit in the section padding (src/components/Stage.tsx). */
export const isCompact = (): boolean => typeof window !== 'undefined' && !window.matchMedia('(min-width: 64rem)').matches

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
