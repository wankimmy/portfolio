/**
 * Keeps the browser URL and the graph selection in step (scheme in url.ts):
 * - load: `/?node=<id>` (or an alias) selects the node, opens its panel and brings the stage into view;
 * - a selection made in the page pushes a history entry, the panel's Back replaces the current one;
 * - browser back/forward (popstate) restore the selection without pushing.
 * Lenis anchor clicks push plain `#hash` entries; they keep the query, so popstate between them is a no-op.
 */
import { useEffect } from 'react'
import { getNode } from '../knowledge/graph.ts'
import { useGraph } from './state.ts'
import { GRAPH_SECTION_ID, nodeUrl, parseNodeUrl } from './url.ts'

const isNode = (id: string): boolean => getNode(id) !== undefined

/** the desktop layout (side panel) starts here, the same query as KnowledgeGraph's */
const DESKTOP = '(min-width: 64rem)'

/**
 * Brings the stage into view for a deep link. The browser only scrolls to an element it knows: `#star-map`
 * does it, the alias hashes name nothing, and a bare `/?node=<id>` names nothing either. `instant` because a
 * shared link is a landing, not a navigation: a smooth scroll from the hero would animate past every section.
 * - Desktop: the section top under the header, so the side panel (inside the stage) is in the viewport.
 * - Phone with a node: the bottom sheet is fixed over the lower 56% of the screen, so the section heading at
 *   the top leaves the whole 3D viewport under the sheet. Put the graph viewport itself under the header: the
 *   node, lifted by the scene for the sheet, shows in the slice between the header and the sheet.
 */
function revealStage(node: boolean): void {
  // html scroll-padding-top keeps the target out from under the sticky header
  const pad = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
  if (node && !window.matchMedia(DESKTOP).matches) {
    const graph = document.querySelector('[data-testid="graph-viewport"]')
    if (graph) {
      const top = graph.getBoundingClientRect().top
      if (Math.abs(top - pad) > 4) window.scrollTo({ top: top + window.scrollY - pad, behavior: 'instant' })
      return
    }
  }
  const stage = document.getElementById(GRAPH_SECTION_ID) ?? document.querySelector('[data-graph-stage]')
  if (!stage) return
  const r = stage.getBoundingClientRect()
  // already in view (a browser jump to the hash did it): leave the scroll where it is
  if (r.top >= 0 && r.top < window.innerHeight * 0.5) return
  window.scrollTo({ top: r.top + window.scrollY - pad, behavior: 'instant' })
}

/** Keys that scroll the page: pressing one before the deferred alignment runs is the visitor's own scroll. */
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Spacebar'])

/**
 * The layout below the hero is not final on the first effect (fonts, images, the 3D chunk), so the reveal is
 * measured once now, once after the next frame and once after `load`. The deferred passes belong to the
 * landing only: the first sign that the visitor is scrolling or navigating themselves (wheel, touch, a scroll
 * key, a press on the scrollbar, a link, history, a new selection) cancels both, so a late `load` never pulls
 * the page back to the graph. Returns the cancel function (also the effect cleanup).
 */
function deferReveal(node: boolean): () => void {
  const reveal = (): void => {
    revealStage(node)
  }
  const onLoad = (): void => {
    reveal()
    cancel()
  }
  const onKey = (e: KeyboardEvent): void => {
    if (SCROLL_KEYS.has(e.key)) cancel()
  }
  const onPointer = (e: PointerEvent): void => {
    const html = document.documentElement
    // the scrollbar sits outside the client box; a press on a link is a navigation
    const onScrollbar = e.clientX >= html.clientWidth || e.clientY >= html.clientHeight
    if (onScrollbar || (e.target instanceof Element && e.target.closest('a[href]'))) cancel()
  }
  const intents: [string, EventListener][] = [
    ['wheel', cancel],
    ['touchstart', cancel],
    ['keydown', onKey as EventListener],
    ['pointerdown', onPointer as EventListener],
    ['popstate', cancel],
    ['hashchange', cancel],
  ]
  let raf = requestAnimationFrame(() => {
    raf = 0
    reveal()
    if (document.readyState === 'complete') cancel()
  })
  const unsubscribe = useGraph.subscribe((s, prev) => {
    if (s.selectedId !== prev.selectedId || s.explore !== prev.explore) cancel()
  })
  window.addEventListener('load', onLoad, { once: true })
  for (const [type, fn] of intents) window.addEventListener(type, fn, { capture: true, passive: true })

  function cancel(): void {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    unsubscribe()
    window.removeEventListener('load', onLoad)
    for (const [type, fn] of intents) window.removeEventListener(type, fn, { capture: true })
  }
  return cancel
}

export function useUrlSync(): void {
  useEffect(() => {
    const store = useGraph
    const first = parseNodeUrl(window.location, isNode)
    let cancelReveal: () => void = () => undefined
    if (first.id && !first.page) {
      store.getState().select(first.id, 'init')
      if (first.alias) window.history.replaceState(window.history.state, '', nodeUrl(first.id))
      revealStage(true)
      cancelReveal = deferReveal(true)
    } else if (window.location.hash === `#${GRAPH_SECTION_ID}`) {
      // the deselect form of the same link (`/#star-map`, what nodeUrl(null) writes). The browser jumps to the
      // section on load, but that jump is measured before fonts, images and the 3D chunk settle, so it lands
      // hundreds of px short; revealStage re-measures and keeps a jump the browser already got right.
      cancelReveal = deferReveal(false)
    }

    const unsubscribe = store.subscribe((state, prev) => {
      if (state.selectedId === prev.selectedId) return
      const url = nodeUrl(state.selectedId)
      if (state.navSource === 'ui') window.history.pushState({ graphNode: state.selectedId }, '', url)
      else if (state.navSource === 'back') window.history.replaceState({ graphNode: state.selectedId }, '', url)
    })

    const onPop = (): void => {
      const { id } = parseNodeUrl(window.location, isNode)
      const s = store.getState()
      if (id === s.selectedId) return
      if (id) s.select(id, 'history')
      else s.deselect('history')
    }
    window.addEventListener('popstate', onPop)
    return () => {
      cancelReveal()
      unsubscribe()
      window.removeEventListener('popstate', onPop)
    }
  }, [])
}
