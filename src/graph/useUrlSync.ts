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

/**
 * Brings the stage into view for a deep link. The browser only scrolls to an element it knows: `#star-map`
 * does it, the alias hashes name nothing, and a bare `/?node=<id>` names nothing either. Desktop: the stage
 * top under the header, so the side panel is inside the viewport. Phone: the same, so the bottom sheet
 * (fixed, but opened from the stage) has the graph above it. `instant` because a shared link is a landing,
 * not a navigation: a smooth scroll from the hero would animate past every section first.
 */
function revealStage(): void {
  const stage = document.getElementById(GRAPH_SECTION_ID) ?? document.querySelector('[data-graph-stage]')
  if (!stage) return
  const r = stage.getBoundingClientRect()
  // already in view (a browser jump to the hash did it): leave the scroll where it is
  if (r.top >= 0 && r.top < window.innerHeight * 0.5) return
  // html scroll-padding-top keeps the stage's top bar out from under the sticky header
  const pad = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
  window.scrollTo({ top: r.top + window.scrollY - pad, behavior: 'instant' })
}

export function useUrlSync(): void {
  useEffect(() => {
    const store = useGraph
    const first = parseNodeUrl(window.location, isNode)
    if (first.id && !first.page) {
      store.getState().select(first.id, 'init')
      if (first.alias) window.history.replaceState(window.history.state, '', nodeUrl(first.id))
      // The layout below the hero is not final on the first effect (fonts, images, the 3D chunk), so measure
      // once more after the next frame and once more after load before trusting the scroll.
      revealStage()
      requestAnimationFrame(revealStage)
      window.addEventListener('load', revealStage, { once: true })
    } else if (window.location.hash === `#${GRAPH_SECTION_ID}`) {
      // the deselect form of the same link (`/#star-map`, what nodeUrl(null) writes). The browser jumps to the
      // section on load, but that jump is measured before fonts, images and the 3D chunk settle, so it lands
      // hundreds of px short; revealStage re-measures and keeps a jump the browser already got right.
      requestAnimationFrame(revealStage)
      window.addEventListener('load', revealStage, { once: true })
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
      unsubscribe()
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('load', revealStage)
    }
  }, [])
}
