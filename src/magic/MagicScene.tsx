/**
 * Lazy chunk: the magic layer inside the persistent canvas (src/three/PersistentCanvas.tsx). It renders its own
 * scene as one extra full-viewport pass after the Drei views (useFrame priority 2), so the graph keeps its
 * scissored view and nothing else changes for it.
 *
 * Frames: the canvas stays frameloop="demand". This pass asks for the next frame only while something on screen
 * moves (a flight, particles, the intro, a burst of life after a trigger); once a burst is over the characters
 * hold still and no frame is asked for (MagicRig). Hidden tabs get no frames at all (rAF stops).
 *
 * The rig is created inside the effect (not in state), so a remount (React StrictMode in development, leaving and
 * coming back to the home page) always gets a fresh rig and the old one is fully disposed.
 * Reduced motion is followed live: turning it on or off after load updates the rig at once.
 * The phone layout too: a resize across 64rem builds the rig again with that side's rules (phones and small
 * tablets: the lighter models, the smaller dragon, no screen pass), as a visit that started at that width has them.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { live, useMagic } from '../store/magic.ts'
import { dprFor, useQuality } from '../store/quality.ts'
import { setViewVisible } from '../three/registry.ts'
import { skipIntro } from './IntroOverlay.tsx'
import { COMPACT_QUERY, isCompact, prefersReducedMotion, REDUCED_QUERY } from './prefs.ts'
import { MagicRig } from './MagicRig.ts'

export default function MagicScene() {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const size = useThree((s) => s.size)
  const rigRef = useRef<MagicRig | null>(null)
  const [compact, setCompact] = useState(isCompact)

  useEffect(() => {
    const media = window.matchMedia(COMPACT_QUERY)
    const onMedia = (): void => {
      // an intro that is open ends first (its end state is the live page); then the page is "loading" while the
      // new rig comes up, so the still renders stand in for the characters and goLive runs again
      if (useMagic.getState().introOpen) skipIntro()
      if (useMagic.getState().phase === 'live') useMagic.getState().setPhase('loading')
      setCompact(media.matches)
    }
    media.addEventListener('change', onMedia)
    return () => {
      media.removeEventListener('change', onMedia)
    }
  }, [])

  useEffect(() => {
    const tier = useQuality.getState().tier
    const rig = new MagicRig(gl, { tier, reduced: prefersReducedMotion(), compact, pixelRatio: dprFor(tier, window.devicePixelRatio || 1) })
    rigRef.current = rig
    live.frames = 0
    rig.setWake(invalidate)
    let cancelled = false
    // scroll events request frames through ScrollSync while this "view" is registered
    setViewVisible('magic', true)
    const media = window.matchMedia(REDUCED_QUERY)
    const onMedia = (): void => {
      rig.setReduced(media.matches)
      invalidate()
    }
    media.addEventListener('change', onMedia)
    const run = async (): Promise<void> => {
      const store = useMagic.getState()
      try {
        await rig.loadDragon()
      } catch {
        if (!cancelled) {
          store.setIntro(false)
          store.setPhase('fallback')
        }
        return
      }
      if (cancelled) return
      rig.startDirector()
      // the wizard stands in the hero on every visit; the intro, when it is still wanted (overlay open, not
      // skipped or timed out), waits for him
      const wizard = rig.loadWizard()
      if (useMagic.getState().introOpen) {
        const ok = await wizard
        if (cancelled) return
        if (ok && useMagic.getState().introOpen) {
          rig.showIntro()
          invalidate()
          return
        }
        useMagic.getState().setIntro(false)
      }
      await rig.warm()
      if (cancelled) return
      // a Skip while loading already showed the dragon at rest: no second landing
      if (useMagic.getState().phase !== 'live') rig.goLive(true)
      invalidate()
      // he joins when he is ready; until then (and if he fails to load) the hero keeps his still render
      const ok = await wizard
      if (cancelled || !ok) return
      if (useMagic.getState().phase === 'live') rig.showWizard()
      invalidate()
    }
    void run()
    invalidate()
    return () => {
      cancelled = true
      media.removeEventListener('change', onMedia)
      setViewVisible('magic', false)
      rigRef.current = null
      rig.dispose()
      // one more frame, so the canvas is cleared of the characters (the stills take over)
      invalidate()
    }
  }, [gl, invalidate, compact])

  useFrame((_, delta) => {
    const rig = rigRef.current
    if (!rig) return
    // a long gap (idle, hidden tab) must not jump the animation forward
    const dt = Math.min(delta, 1 / 20)
    const busy = rig.update(dt, size.width, size.height)
    rig.render()
    if (busy) invalidate()
  }, 2)

  return null
}
