/**
 * The single WebGL canvas for the whole site (contract: src/three/README.md).
 * Fixed, full viewport, transparent, pointer-events none, events sourced from #root so DOM and 3D coexist.
 * Features draw into it through Drei <View> elements, which tunnel into <View.Port />.
 */
import { View } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { lazy, Suspense, useEffect, useState } from 'react'
import { ErrorBoundary } from '../components/ErrorBoundary.tsx'
import { useMagic } from '../store/magic.ts'
import { dprFor, FpsProbe, useQuality } from '../store/quality.ts'
import { anyViewVisible } from './registry.ts'

/** The wizard and the dragon (src/magic/): its own lazy chunk, sharing this chunk's three.js. */
const MagicScene = lazy(() => import('../magic/MagicScene.tsx'))

/**
 * Views render with a scissor and turn off R3F's automatic render, so nothing clears the parts of the
 * canvas a view has moved away from. One full clear per frame, before the views draw, fixes that.
 */
function ClearPass() {
  useFrame(({ gl }) => {
    gl.setScissorTest(false)
    gl.clear(true, true, false)
  }, 0)
  return null
}

/**
 * Keeps views glued to their DOM boxes while the page scrolls: a native scroll event (Lenis also scrolls the
 * window) requests one frame, only while some view is on screen. Rendering stays on demand otherwise.
 */
function ScrollSync() {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    const onScroll = (): void => {
      if (anyViewVisible()) invalidate()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [invalidate])
  return null
}

/** Drops the quality tier when continuous rendering stays under 40 fps (see FpsProbe). */
function FpsMonitor() {
  const degrade = useQuality((s) => s.degrade)
  const [probe] = useState(() => new FpsProbe())
  useFrame((_, delta) => {
    if (probe.feed(delta * 1000) === 'slow') degrade()
  })
  return null
}

export default function PersistentCanvas() {
  const tier = useQuality((s) => s.tier)
  const magicOn = useMagic((s) => s.phase !== 'off' && s.phase !== 'fallback')
  const setCanvas = useQuality((s) => s.setCanvas)
  // antialias is fixed when the context is created, so it follows the first tier only
  const [antialias] = useState(() => tier !== 'low')
  const [root] = useState(() => document.getElementById('root') ?? document.body)

  return (
    <Canvas
      className="persistent-canvas"
      style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      eventSource={root}
      eventPrefix="client"
      frameloop="demand"
      flat
      dpr={dprFor(tier, window.devicePixelRatio || 1)}
      gl={{ alpha: true, antialias, powerPreference: 'high-performance', stencil: false }}
      aria-hidden="true"
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0)
        gl.domElement.setAttribute('aria-hidden', 'true')
        gl.domElement.addEventListener('webglcontextlost', () => {
          setCanvas('error')
        })
        setCanvas('ready')
      }}
    >
      <ClearPass />
      <ScrollSync />
      <FpsMonitor />
      <View.Port />
      {magicOn && (
        // a magic-layer failure falls back to the static dragon image; the graph keeps the canvas
        <ErrorBoundary
          onError={() => {
            useMagic.getState().setIntro(false)
            useMagic.getState().setPhase('fallback')
          }}
        >
          <Suspense fallback={null}>
            <MagicScene />
          </Suspense>
        </ErrorBoundary>
      )}
    </Canvas>
  )
}
