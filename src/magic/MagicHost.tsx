/**
 * MagicHost (main chunk, no three.js): decides whether this visit gets the magic layer and drives its DOM side.
 *
 * - No WebGL, Save-Data, or a low quality tier: phase 'fallback'. The hero keeps its static dragon image
 *   (public/images/fallback/dragon-hero.webp), no intro, nothing 3D downloads; all content and the graph list
 *   work as before.
 * - Otherwise it asks for the persistent canvas (useQuality.want()); src/three/CanvasHost.tsx loads it after
 *   first paint (load + idle; at load when the intro is waiting), never before LCP. The 3D side is
 *   src/magic/MagicScene.tsx.
 * - Phones and touch screens (< 64rem or a coarse pointer): no automatic intro; the 3D layer loads on the first
 *   scroll, touch or key press and the dragon lands in the hero ("Replay the magic" plays the summoning).
 * - Desktop first visit (localStorage flag, src/magic/prefs.ts) without reduced motion: the white intro layer, with a
 *   light loading state that gives up after INTRO_LOAD_MS (slow network) and closes the layer.
 * - "Replay the magic" (Contact) dispatches REPLAY_EVENT; this forwards it to the 3D side.
 * - The read-only test hook window.__magic exists in dev builds or behind ?debug=magic.
 */
import { useEffect } from 'react'
import { live, sendMagic, useMagic } from '../store/magic.ts'
import { useQuality } from '../store/quality.ts'
import { REPLAY_EVENT, useUi } from '../store/ui.ts'
import { canUse3D } from '../three/capability.ts'
import { IntroOverlay } from './IntroOverlay.tsx'
import { PetButton } from './PetButton.tsx'
import { debugMagic, introSeen, isCoarsePointer, isCompact, markIntroSeen, prefersReducedMotion } from './prefs.ts'

/** How long the intro waits for the wizard before it lets the visitor in. */
export const INTRO_LOAD_MS = 7000

function installDebugHook(): void {
  if (!debugMagic()) return
  Object.defineProperty(window, '__magic', {
    configurable: true,
    get: () => {
      const m = useMagic.getState()
      const q = useQuality.getState()
      return {
        phase: m.phase,
        introOpen: m.introOpen,
        introLoading: m.introLoading,
        canvas: q.canvas,
        tier: q.tier,
        frames: live.frames,
        calls: live.calls,
        particles: live.particles,
        dragon: { ...live.dragon, box: { ...live.dragon.box }, meshBox: { ...live.dragon.meshBox }, counts: { ...live.dragon.counts } },
        wizard: { ...live.wizard, box: { ...live.wizard.box } },
      }
    },
  })
}

export function MagicHost() {
  const phase = useMagic((s) => s.phase)
  const introOpen = useMagic((s) => s.introOpen)
  const introLoading = useMagic((s) => s.introLoading)
  const introLeaving = useMagic((s) => s.introLeaving)
  const canvas = useQuality((s) => s.canvas)

  // decide once, after hydration (the server HTML never contains the layer)
  useEffect(() => {
    installDebugHook()
    const store = useMagic.getState()
    if (store.phase !== 'off') return undefined
    /** the WebGL probe creates a context (costly on a phone), so it runs only when the layer is about to start */
    const capable = (): boolean => canUse3D() && useQuality.getState().tier !== 'low'
    const start = (checked = false): void => {
      const s = useMagic.getState()
      if (s.phase !== 'off') return
      if (!checked && !capable()) {
        s.setIntro(false)
        s.setPhase('fallback')
        return
      }
      s.setPhase('loading')
      useQuality.getState().want()
    }
    // Phones and touch screens (owner decision 2026-12-06): no automatic intro, and nothing 3D runs or downloads
    // until the visitor first scrolls, touches or presses a key (the WebGL probe, three.js, the models and shader
    // compiles cost seconds of main thread on a phone: Lighthouse mobile 69-74 with them at load). Then the
    // dragon lands in the hero; "Replay the magic" plays the full summoning on demand.
    if (isCompact() || isCoarsePointer()) {
      const events = ['scroll', 'wheel', 'touchstart', 'pointerdown', 'keydown'] as const
      const first = (): void => {
        for (const e of events) window.removeEventListener(e, first)
        start()
      }
      for (const e of events) window.addEventListener(e, first, { passive: true })
      return () => {
        for (const e of events) window.removeEventListener(e, first)
      }
    }
    if (!capable()) {
      store.setPhase('fallback')
      return undefined
    }
    if (!introSeen() && !prefersReducedMotion()) store.setIntro(true, true)
    start(true)
    return undefined
  }, [])

  // the canvas could not start (no WebGL after all, a load or render error): static fallback
  // (a lost WebGL context included); "Replay the magic" is withdrawn with it, so it is never a dead control
  useEffect(() => {
    const broken = canvas === 'unavailable' || canvas === 'error'
    if (broken && phase !== 'fallback' && phase !== 'off') {
      useMagic.getState().setIntro(false)
      useMagic.getState().setPhase('fallback')
    }
    if (broken || phase === 'fallback') useUi.getState().setMagicReady(false)
  }, [canvas, phase])

  // slow network: the wizard did not arrive in time, let the visitor in
  useEffect(() => {
    if (!introOpen || !introLoading) return
    const timer = setTimeout(() => {
      const s = useMagic.getState()
      if (s.introOpen && s.introLoading) {
        markIntroSeen()
        s.setIntro(false)
      }
    }, INTRO_LOAD_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [introOpen, introLoading])

  // page classes: the canvas rises above the intro layer's background; the static hero image hides while the
  // 3D dragon is up
  useEffect(() => {
    const html = document.documentElement
    html.classList.toggle('magic-intro', introOpen)
    html.classList.toggle('magic-intro-leaving', introOpen && introLeaving)
  }, [introOpen, introLeaving])
  useEffect(() => {
    document.documentElement.classList.toggle('magic-live', phase === 'live' || phase === 'summoning')
  }, [phase])

  useEffect(() => {
    const onReplay = (): void => {
      sendMagic('replay')
    }
    window.addEventListener(REPLAY_EVENT, onReplay)
    return () => {
      window.removeEventListener(REPLAY_EVENT, onReplay)
    }
  }, [])

  return (
    <>
      {introOpen && <IntroOverlay />}
      {phase === 'live' && <PetButton />}
    </>
  )
}
