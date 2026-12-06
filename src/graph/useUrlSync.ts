/**
 * Keeps the browser URL and the graph selection in step (scheme in url.ts):
 * - load: `/?node=<id>` (or an alias) selects the node and opens its panel, with or without WebGL;
 * - a selection made in the page pushes a history entry, the panel's Back replaces the current one;
 * - browser back/forward (popstate) restore the selection without pushing.
 * Lenis anchor clicks push plain `#hash` entries; they keep the query, so popstate between them is a no-op.
 */
import { useEffect } from 'react'
import { getNode } from '../knowledge/graph.ts'
import { useGraph } from './state.ts'
import { GRAPH_SECTION_ID, nodeUrl, parseNodeUrl } from './url.ts'

const isNode = (id: string): boolean => getNode(id) !== undefined

export function useUrlSync(): void {
  useEffect(() => {
    const store = useGraph
    const first = parseNodeUrl(window.location, isNode)
    if (first.id && !first.page) {
      store.getState().select(first.id, 'init')
      if (first.alias) {
        window.history.replaceState(window.history.state, '', nodeUrl(first.id))
        // the alias hash names no element, so the browser did not scroll: go to the section now
        document.getElementById(GRAPH_SECTION_ID)?.scrollIntoView({ block: 'start' })
      }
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
    }
  }, [])
}
