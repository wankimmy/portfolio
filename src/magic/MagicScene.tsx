/**
 * Lazy chunk: the magic layer inside the persistent canvas (src/three/PersistentCanvas.tsx). It renders its own
 * scene as one extra full-viewport pass after the Drei views (useFrame priority 2), so the graph keeps its
 * scissored view and nothing else changes for it.
 *
 * Frames: the canvas stays frameloop="demand". This pass asks for the next frame only while something on screen
 * moves (the dragon is in view, a flight, particles, the intro); when the visitor has been idle for a while and
 * the dragon only breathes, it asks at about 30 fps. Hidden tabs get no frames at all (rAF stops).
 *
 * The rig is created inside the effect (not in state), so a remount (React StrictMode in development, leaving and
 * coming back to the home page) always gets a fresh rig and the old one is fully disposed.
 * Reduced motion is followed live: turning it on or off after load updates the rig at once.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { live, useMagic } from '../store/magic.ts'
import { dprFor, useQuality } from '../store/quality.ts'
import { setViewVisible } from '../three/registry.ts'
import { isCompact, prefersReducedMotion, REDUCED_QUERY } from './prefs.ts'
import { MagicRig } from './MagicRig.ts'

export default function MagicScene() {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const size = useThree((s) => s.size)
  const rigRef = useRef<MagicRig | null>(null)

  useEffect(() => {
    const tier = useQuality.getState().tier
    const rig = new MagicRig(gl, { tier, reduced: prefersReducedMotion(), compact: isCompact(), pixelRatio: dprFor(tier, window.devicePixelRatio || 1) })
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
      // the intro is still wanted (overlay open, not skipped or timed out): load the wizard
      if (useMagic.getState().introOpen) {
        const ok = await rig.loadWizard()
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
    }
    void run()
    invalidate()
    return () => {
      cancelled = true
      media.removeEventListener('change', onMedia)
      setViewVisible('magic', false)
      rigRef.current = null
      rig.dispose()
    }
  }, [gl, invalidate])

  useFrame((_, delta) => {
    const rig = rigRef.current
    if (!rig) return
    // a long gap (idle, hidden tab) must not jump the animation forward
    const dt = Math.min(delta, 1 / 20)
    const busy = rig.update(dt, size.width, size.height)
    rig.render()
    if (!busy) return
    if (rig.idleSeconds > 20 && !rig.director?.moving && useMagic.getState().phase === 'live') {
      setTimeout(invalidate, 18)
    } else invalidate()
  }, 2)

  return null
}
