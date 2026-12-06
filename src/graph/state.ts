/** The page's single graph store, bound to the real graph data. Tests use createGraphStore directly. */
import { getNode } from '../knowledge/graph.ts'
import { createGraphStore } from './store.ts'

export const useGraph = createGraphStore((id) => getNode(id)?.category)

/** The control that opened the panel (list link, search box, graph viewport): focus returns here on close. */
export const focusReturn: { el: HTMLElement | null } = { el: null }
