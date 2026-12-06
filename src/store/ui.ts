import { create } from 'zustand'

/** UI state shared across islands of the page. 3D, graph and character state get their own stores later. */
interface UiState {
  menuOpen: boolean
  chatOpen: boolean
  setMenuOpen: (open: boolean) => void
  setChatOpen: (open: boolean) => void
}

export const useUi = create<UiState>()((set) => ({
  menuOpen: false,
  chatOpen: false,
  setMenuOpen: (menuOpen) => {
    set({ menuOpen })
  },
  setChatOpen: (chatOpen) => {
    set({ chatOpen })
  },
}))

/** Fired by "Replay the magic". The 3D phase listens for it; nothing else does yet. */
export const REPLAY_EVENT = 'magic:replay'
