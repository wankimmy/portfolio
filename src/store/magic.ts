/**
 * Magic layer state shared by the DOM side (main chunk: intro overlay, Pet button, Replay) and the 3D side
 * (lazy chunk: src/magic/MagicScene.tsx). No three.js here.
 *
 * - `useMagic`: low-frequency app state (phase, overlay). React components subscribe to it.
 * - `live`: per-frame character data the 3D side writes and the DOM side reads in its own rAF (the Pet button
 *   follows the dragon) without React renders. Read-only for everyone but the 3D side.
 * - `magicBus`: commands from the DOM to the 3D side (begin, skip, pet, replay).
 */
import { create } from 'zustand'

/**
 * off: nothing started yet; fallback: static image (no WebGL, Save-Data, low tier, load error);
 * loading: the 3D chunk and models are on their way; intro: the wizard waits for a click;
 * summoning: the scripted sequence runs; live: the dragon is in the page.
 */
export type MagicPhase = 'off' | 'fallback' | 'loading' | 'intro' | 'summoning' | 'live'

interface MagicState {
  phase: MagicPhase
  /** the white intro overlay is on screen */
  introOpen: boolean
  /** the overlay's light loading state (the wizard is still loading) */
  introLoading: boolean
  /**
   * the overlay is fading out (the dragon flies to the hero): from this moment it is no longer modal (no focus
   * trap, no aria-modal, the page is no longer inert), while it stays mounted for the fade
   */
  introLeaving: boolean
  setPhase: (phase: MagicPhase) => void
  /** opens or closes the overlay (either way it is not leaving) */
  setIntro: (open: boolean, loading?: boolean) => void
  setIntroLeaving: (leaving: boolean) => void
}

export const useMagic = create<MagicState>()((set) => ({
  phase: 'off',
  introOpen: false,
  introLoading: false,
  introLeaving: false,
  setPhase: (phase) => {
    set({ phase })
  },
  setIntro: (introOpen, introLoading = false) => {
    set({ introOpen, introLoading, introLeaving: false })
  },
  setIntroLeaving: (introLeaving) => {
    set({ introLeaving })
  },
}))

export interface ScreenBox {
  x: number
  y: number
  w: number
  h: number
}

/** Written by the 3D side every frame it renders. Screen boxes are CSS px from the viewport's top left. */
export const live = {
  dragon: {
    /** CharacterStateMachine activity, e.g. 'idle', 'travel', 'sleep' */
    state: 'none',
    /** the base clip playing */
    clip: '',
    /** the stage it belongs to now (data-stage value) */
    stage: '',
    /** the stage it is travelling to, or '' */
    target: '',
    /** feet position on screen */
    x: 0,
    y: 0,
    /** on-screen bounds; w = 0 when hidden */
    box: { x: 0, y: 0, w: 0, h: 0 },
    /** the exact box of the drawn meshes (?debug=magic only; w = 0 when hidden) */
    meshBox: { x: 0, y: 0, w: 0, h: 0 },
    visible: false,
    /** pixel height it is drawn at */
    size: 0,
    /** counters the tests read: blinks, yawns, sleeps, wakes, sneezes, reactions */
    counts: {} as Record<string, number>,
  },
  /** instances: wizard characters alive (created minus released; tests check a load never leaves two) */
  wizard: { clip: '', visible: false, box: { x: 0, y: 0, w: 0, h: 0 }, instances: 0 },
  /** particles spawned since load (tests check emission follows the reduced-motion setting) */
  particles: 0,
  /** frames the magic layer rendered (FPS measurement in tests) */
  frames: 0,
  /** draw calls of the last frame */
  calls: 0,
}

export type MagicCommand = 'begin' | 'skip' | 'pet' | 'replay'

/** DOM -> 3D commands. A plain EventTarget: no React, no three.js. */
export const magicBus = new EventTarget()
export const sendMagic = (command: MagicCommand): void => {
  magicBus.dispatchEvent(new Event(command))
}
