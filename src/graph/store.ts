/**
 * Graph interaction state (MASTER_BRIEF section 18: graph state is its own store). Pure transitions only:
 * no DOM, no history, no three.js. URL sync lives in useUrlSync.ts, the camera reads `command`.
 */
import { create } from 'zustand'
import type { CategoryId } from '../knowledge/schema.ts'

/** Where a selection came from. URL sync pushes history only for 'ui'. */
export type NavSource = 'ui' | 'history' | 'back' | 'init'

export type CameraCommand = 'reset' | 'zoomIn' | 'zoomOut' | 'focus'

export interface GraphState {
  selectedId: string | null
  /** earlier selections, for the panel's Back button (most recent last) */
  stack: string[]
  navSource: NavSource
  hoveredId: string | null
  /** keyboard cursor: the neighbour the arrow keys point at (announced, outlined; Enter selects it) */
  cursorId: string | null
  /** explore mode: the wheel zooms and one-finger touch rotates; otherwise the page scrolls */
  explore: boolean
  fullscreen: boolean
  /** categories shown; empty means all */
  filter: CategoryId[]
  /** categories drawn as one cluster bubble */
  collapsed: CategoryId[]
  /** the visitor's auto-rotate preference (always false under reduced motion) */
  autoRotate: boolean
  /** a camera request for the 3D scene; seq changes on every request */
  command: { kind: CameraCommand; seq: number }

  select: (id: string, source?: NavSource) => void
  deselect: (source?: NavSource) => void
  back: () => void
  hover: (id: string | null) => void
  setCursor: (id: string | null) => void
  enterExplore: () => void
  exitExplore: () => void
  setFullscreen: (on: boolean) => void
  toggleFilter: (category: CategoryId) => void
  clearFilter: () => void
  toggleCollapsed: (category: CategoryId) => void
  setCollapsed: (categories: CategoryId[]) => void
  setAutoRotate: (on: boolean) => void
  camera: (kind: CameraCommand) => void
}

export const isCategoryVisible = (s: Pick<GraphState, 'filter'>, category: CategoryId): boolean =>
  s.filter.length === 0 || s.filter.includes(category)

export function createGraphStore(categoryOf: (id: string) => CategoryId | undefined) {
  return create<GraphState>()((set, get) => ({
    selectedId: null,
    stack: [],
    navSource: 'init',
    hoveredId: null,
    cursorId: null,
    explore: false,
    fullscreen: false,
    filter: [],
    collapsed: [],
    autoRotate: false,
    command: { kind: 'reset', seq: 0 },

    select: (id, source = 'ui') => {
      const s = get()
      const category = categoryOf(id)
      if (!category) return
      // a node hidden by the filter or inside a collapsed cluster is shown again when it is chosen
      const filter = isCategoryVisible(s, category) ? s.filter : []
      const collapsed = s.collapsed.filter((c) => c !== category)
      if (s.selectedId === id) {
        set({ filter, collapsed, cursorId: id, command: { kind: 'focus', seq: s.command.seq + 1 } })
        return
      }
      let stack = s.stack
      if (source === 'ui' && s.selectedId) stack = [...stack, s.selectedId].slice(-50)
      else if (stack[stack.length - 1] === id) stack = stack.slice(0, -1)
      set({ selectedId: id, stack, navSource: source, cursorId: id, filter, collapsed, command: { kind: 'focus', seq: s.command.seq + 1 } })
    },
    deselect: (source = 'ui') => {
      if (get().selectedId === null) return
      set({ selectedId: null, stack: [], navSource: source, cursorId: null })
    },
    back: () => {
      const s = get()
      const prev = s.stack[s.stack.length - 1]
      if (prev === undefined) {
        get().deselect('back')
        return
      }
      set({ selectedId: prev, stack: s.stack.slice(0, -1), navSource: 'back', cursorId: prev, command: { kind: 'focus', seq: s.command.seq + 1 } })
    },
    hover: (hoveredId) => {
      if (get().hoveredId !== hoveredId) set({ hoveredId })
    },
    setCursor: (cursorId) => {
      set({ cursorId })
    },
    enterExplore: () => {
      if (!get().explore) set({ explore: true })
    },
    exitExplore: () => {
      if (get().explore) set({ explore: false, fullscreen: false })
    },
    setFullscreen: (fullscreen) => {
      // fullscreen is always an explore session; leaving it keeps explore on until the visitor exits
      set(fullscreen ? { fullscreen, explore: true } : { fullscreen })
    },
    toggleFilter: (category) => {
      const s = get()
      const filter = s.filter.includes(category) ? s.filter.filter((c) => c !== category) : [...s.filter, category]
      const selectedCategory = s.selectedId ? categoryOf(s.selectedId) : undefined
      const hidesSelection = selectedCategory !== undefined && filter.length > 0 && !filter.includes(selectedCategory)
      set(hidesSelection ? { filter, selectedId: null, stack: [], navSource: 'ui', cursorId: null } : { filter })
    },
    clearFilter: () => {
      set({ filter: [] })
    },
    toggleCollapsed: (category) => {
      const s = get()
      set({ collapsed: s.collapsed.includes(category) ? s.collapsed.filter((c) => c !== category) : [...s.collapsed, category] })
    },
    setCollapsed: (collapsed) => {
      const s = get()
      const selectedCategory = s.selectedId ? categoryOf(s.selectedId) : undefined
      // never collapse away the open node
      set({ collapsed: collapsed.filter((c) => c !== selectedCategory) })
    },
    setAutoRotate: (autoRotate) => {
      set({ autoRotate })
    },
    camera: (kind) => {
      set({ command: { kind, seq: get().command.seq + 1 } })
    },
  }))
}

export type GraphStore = ReturnType<typeof createGraphStore>
