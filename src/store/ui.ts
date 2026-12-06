import { create } from 'zustand'

/** UI state shared across islands of the page. 3D, graph and character state get their own stores later. */
interface UiState {
  menuOpen: boolean
  chatOpen: boolean
  /**
   * True once the 3D phase has mounted a listener for REPLAY_EVENT. Until then "Replay the magic" is not
   * rendered: a button that dispatches an event nobody listens for is a dead control.
   */
  magicReady: boolean
  setMenuOpen: (open: boolean) => void
  setChatOpen: (open: boolean) => void
  setMagicReady: (ready: boolean) => void
}

export const useUi = create<UiState>()((set) => ({
  menuOpen: false,
  chatOpen: false,
  magicReady: false,
  setMenuOpen: (menuOpen) => {
    set({ menuOpen })
  },
  setChatOpen: (chatOpen) => {
    set({ chatOpen })
  },
  setMagicReady: (magicReady) => {
    set({ magicReady })
  },
}))

/** Fired by "Replay the magic". The 3D phase listens for it; nothing else does yet. */
export const REPLAY_EVENT = 'magic:replay'
