/**
 * Waits for a mouse (main chunk, tiny): the first mouse move loads the wand's magic (pointerFx.ts). Touch never
 * does. Under reduced motion nothing loads, and turning the setting on mid-visit takes the magic away at once
 * (turning it off brings it back with the next mouse move).
 */
const REDUCED = '(prefers-reduced-motion: reduce)'

/** Returns the function that stops listening and removes the magic. */
export function startPointerFx(load = () => import('./pointerFx.ts')): () => void {
  if (typeof window === 'undefined') return () => undefined
  const reduced = window.matchMedia(REDUCED)
  let stop: (() => void) | null = null
  let loading = false
  let over = false
  const disarm = (): void => {
    window.removeEventListener('pointermove', first)
  }
  const arm = (): void => {
    disarm()
    if (!over && !stop && !reduced.matches) window.addEventListener('pointermove', first, { passive: true })
  }
  function first(e: PointerEvent): void {
    if (e.pointerType !== 'mouse' || loading || reduced.matches) return
    loading = true
    disarm()
    load().then(
      (fx) => {
        loading = false
        if (!over && !reduced.matches) {
          // (reduced motion off and on again while the chunk came would have armed this listener anew)
          disarm()
          stop = fx.createPointerFx()
        } else arm()
      },
      () => {
        // the chunk did not arrive: the site works without it, and the next mouse move asks again
        loading = false
        arm()
      },
    )
  }
  const onReduced = (): void => {
    if (reduced.matches) {
      disarm()
      stop?.()
      stop = null
    } else arm()
  }
  reduced.addEventListener('change', onReduced)
  arm()
  return () => {
    over = true
    disarm()
    reduced.removeEventListener('change', onReduced)
    stop?.()
    stop = null
  }
}
