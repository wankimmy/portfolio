/**
 * MagicHost (main chunk, no three.js): decides whether this visit gets the magic layer and drives its DOM side.
 *
 * - No WebGL, Save-Data, a low quality tier or reduced motion: phase 'fallback'. The hero and About keep their
 *   still renders (public/images/fallback/wizard-cutout.webp and frosty-cutout.webp), no intro, nothing 3D
 *   downloads; all content and the graph list work as before. If reduced motion is turned off while the page is
 *   open, the layer starts then.
 * - Otherwise it asks for the persistent canvas (useQuality.want()); src/three/CanvasHost.tsx loads it after
 *   first paint (load + idle; at load when the intro is waiting), never before LCP. The 3D side is
 *   src/magic/MagicScene.tsx.
 * - Every fresh load and refresh, on a desktop, a tablet and a phone alike (owner, 2026-12-07; it was the first
 *   visit only, and phones had none): the page starts at the top under the intro layer, with a light loading
 *   state that gives up after INTRO_LOAD_MS (slow network) and closes the layer. On a phone the wizard waits in
 *   the middle of the screen and jumps down to the hero on the click (IntroOverlay.tsx). Nothing is stored: there
 *   is no "seen" flag. A deep link with a hash (/#about, /?node=laravel#star-map) goes to its target with no
 *   intro, and so does a page reached with Back or Forward, which the browser puts back where it was left
 *   (round 7). What was decided is on <html> as data-intro ("shown" or "none"); opensWithIntro() is that
 *   decision, and src/entry-client.tsx asks it before the first paint.
 * - Those loads without the intro: on a desktop the 3D layer starts at once (after load and idle); on a phone or a
 *   touch screen (< 64rem or a coarse pointer) it waits for the first scroll, touch or key press (the WebGL probe,
 *   three.js and the models cost seconds of a phone's main thread), and the dragon lands in the hero.
 * - "Replay the magic" (Contact) dispatches REPLAY_EVENT; this forwards it to the 3D side.
 * - The read-only test hook window.__magic exists in dev builds or behind ?debug=magic.
 */
import { useEffect, useLayoutEffect } from 'react'
import { live, sendMagic, useMagic } from '../store/magic.ts'
import { useQuality } from '../store/quality.ts'
import { REPLAY_EVENT, useUi } from '../store/ui.ts'
import { canUse3D } from '../three/capability.ts'
import { closeIntroOnRestore, IntroOverlay } from './IntroOverlay.tsx'
import { PetButton } from './PetButton.tsx'
import { cameBack, debugMagic, forgetIntroFlag, isCoarsePointer, isCompact, opensAtTop, prefersReducedMotion, REDUCED_QUERY } from './prefs.ts'

/** How long the intro waits for the wizard before it lets the visitor in. */
export const INTRO_LOAD_MS = 7000

/** The 3D layer can run here (the WebGL probe makes a context once a page, so it is asked last). */
const capable = (): boolean => canUse3D() && useQuality.getState().tier !== 'low'

/**
 * Does this load of the home page open with the intro, at the top? A fresh load or a refresh without a deep link,
 * with motion and the 3D layer, on any screen (phones too since 2026-12-07). Not Back or Forward, not a hash link,
 * not reduced motion, Save-Data, a low tier or no WebGL: those pages are left as the browser shows them.
 */
export const opensWithIntro = (): boolean => opensAtTop() && !cameBack() && !prefersReducedMotion() && capable()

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
        extra: live.extra,
        particles: live.particles,
        alive: live.alive,
        colors: { ...live.colors },
        memory: live.probe(),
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
  const wizard = useMagic((s) => s.wizard)
  const canvas = useQuality((s) => s.canvas)

  // decide once, after hydration (the server HTML never contains the layer)
  useEffect(() => {
    installDebugHook()
    forgetIntroFlag()
    const store = useMagic.getState()
    if (store.phase !== 'off') return undefined
    /** what this load decided, for the stylesheet and the tests: the intro is shown, or there is none */
    const decided = (intro: boolean): void => {
      document.documentElement.dataset.intro = intro ? 'shown' : 'none'
    }
    // (capable(): the WebGL probe creates a context, costly on a phone, so it runs only when the layer is about to start)
    /** the stills are up only because of reduced motion (not for a missing capability) */
    let still = false
    const start = (checked = false): void => {
      const s = useMagic.getState()
      if (s.phase !== 'off') return
      // reduced motion: the hero and About are stills, and nothing 3D loads
      if (prefersReducedMotion()) {
        still = true
        s.setIntro(false)
        s.setPhase('fallback')
        return
      }
      if (!checked && !capable()) {
        s.setIntro(false)
        s.setPhase('fallback')
        return
      }
      s.setPhase('loading')
      useQuality.getState().want()
    }
    // A load without the intro on a phone or a touch screen (a deep link, Back or Forward; owner decision
    // 2026-12-06): nothing 3D runs or downloads until the visitor first scrolls, touches or presses a key (the
    // WebGL probe, three.js, the models and shader compiles cost seconds of main thread on a phone: Lighthouse
    // mobile 69-74 with them at load). Then the dragon lands in the hero.
    // Reduced motion changed while the page is open. Turned on: the 3D layer steps down to the stills at once
    // (an open intro closes with it). Turned off: the layer starts now (no intro: the visitor is reading).
    const media = window.matchMedia(REDUCED_QUERY)
    const onMedia = (): void => {
      const s = useMagic.getState()
      if (media.matches) {
        if (s.phase === 'off' || s.phase === 'fallback') return
        still = true
        s.setIntro(false)
        s.setPhase('fallback')
        return
      }
      if (!still || s.phase !== 'fallback') return
      still = false
      s.setPhase('off')
      start()
    }
    media.addEventListener('change', onMedia)
    const events = ['scroll', 'wheel', 'touchstart', 'pointerdown', 'keydown'] as const
    const first = (): void => {
      for (const e of events) window.removeEventListener(e, first)
      start()
    }
    const stop = (): void => {
      media.removeEventListener('change', onMedia)
      for (const e of events) window.removeEventListener(e, first)
    }
    // every fresh load and refresh shows the intro, from the top of the page, on any screen. A deep link goes to
    // its target instead, and a page reached with Back or Forward stays where the browser put it.
    if (opensWithIntro()) {
      window.scrollTo(0, 0)
      store.setIntro(true, true)
      start(true)
      decided(true)
      return stop
    }
    decided(false)
    if (isCompact() || isCoarsePointer()) {
      for (const e of events) window.addEventListener(e, first, { passive: true })
      return stop
    }
    if (prefersReducedMotion()) {
      start()
      return stop
    }
    if (!capable()) {
      store.setPhase('fallback')
      return stop
    }
    start(true)
    return stop
  }, [])

  // a page put back from the back/forward cache with the intro still up: straight to its end state
  useEffect(() => {
    window.addEventListener('pageshow', closeIntroOnRestore)
    return () => {
      window.removeEventListener('pageshow', closeIntroOnRestore)
    }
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
      if (s.introOpen && s.introLoading) s.setIntro(false)
    }, INTRO_LOAD_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [introOpen, introLoading])

  // page classes: the canvas rises above the intro layer's background (and, as the layer leaves, the hero's name
  // and copy set); the still renders hide while the 3D characters are up. A layout effect: magic-intro also hides
  // the hero's own logos while the layer's copy stands over them, so it must go in the same frame as the layer
  useLayoutEffect(() => {
    const html = document.documentElement
    html.classList.toggle('magic-intro', introOpen)
    html.classList.toggle('magic-intro-leaving', introOpen && introLeaving)
  }, [introOpen, introLeaving])
  useEffect(() => {
    document.documentElement.classList.toggle('magic-live', phase === 'live' || phase === 'summoning')
  }, [phase])
  useEffect(() => {
    document.documentElement.classList.toggle('magic-wizard', wizard)
  }, [wizard])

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
