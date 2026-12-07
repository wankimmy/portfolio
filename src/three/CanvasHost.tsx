/**
 * Mounts the one persistent WebGL canvas (PersistentCanvas.tsx, a lazy chunk with three.js and R3F).
 * - Only on demand: a feature asks for it (useQuality().want(), for example the graph nearing the viewport),
 *   and never before `load` plus an idle callback. A visitor who never scrolls near 3D content never downloads
 *   three.js (Lighthouse: idle-loading it on every visit cost up to ~700 ms of blocking time on mobile).
 * - Skipped when WebGL is missing or the visitor saves data: status 'unavailable', features fall back.
 * - Any error while loading or rendering: status 'error', the canvas unmounts, features fall back.
 */
import { lazy, Suspense, useEffect, useState } from 'react'
import { ErrorBoundary } from '../components/ErrorBoundary.tsx'
import { useMagic } from '../store/magic.ts'
import { useQuality } from '../store/quality.ts'
import { canUse3D } from './capability.ts'

const PersistentCanvas = lazy(() => import('./PersistentCanvas.tsx'))

export function CanvasHost() {
  const status = useQuality((s) => s.canvas)
  const wanted = useQuality((s) => s.wanted)
  const setCanvas = useQuality((s) => s.setCanvas)
  const [start, setStart] = useState(false)

  useEffect(() => {
    let cancelled = false
    let idleId = 0
    const begin = (): void => {
      if (!cancelled) setStart(true)
    }
    const idle = (): void => {
      // the first-visit intro is waiting on screen: start at load, not at idle
      if (useMagic.getState().introOpen) {
        begin()
        return
      }
      if (typeof window.requestIdleCallback === 'function') idleId = window.requestIdleCallback(begin, { timeout: 4000 })
      else idleId = setTimeout(begin, 1500) as unknown as number
    }
    if (document.readyState === 'complete') idle()
    else window.addEventListener('load', idle, { once: true })
    return () => {
      cancelled = true
      window.removeEventListener('load', idle)
      if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId)
      clearTimeout(idleId)
    }
  }, [])

  const go = start && wanted
  useEffect(() => {
    if (!go || status !== 'idle') return
    setCanvas(canUse3D() ? 'loading' : 'unavailable')
  }, [go, status, setCanvas])

  if (status !== 'loading' && status !== 'ready') return null
  return (
    <ErrorBoundary
      onError={() => {
        setCanvas('error')
      }}
    >
      <Suspense fallback={null}>
        <PersistentCanvas />
      </Suspense>
    </ErrorBoundary>
  )
}
