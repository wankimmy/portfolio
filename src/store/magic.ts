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
  /** the wizard has cast (the summoning): the intro layer lets the skill words drift out to their places */
  introCast: boolean
  /** phones: the spell is cast, and the wizard jumps from the middle of the screen down to his hero place */
  introJump: boolean
  /** the 3D wizard stands in the hero (or on the intro layer): his still render is hidden */
  wizard: boolean
  setPhase: (phase: MagicPhase) => void
  /** opens or closes the overlay (either way it is not leaving) */
  setIntro: (open: boolean, loading?: boolean) => void
  setIntroLeaving: (leaving: boolean) => void
  setIntroCast: (cast: boolean) => void
  setIntroJump: (jump: boolean) => void
  setWizard: (shown: boolean) => void
}

export const useMagic = create<MagicState>()((set) => ({
  phase: 'off',
  introOpen: false,
  introLoading: false,
  introLeaving: false,
  introCast: false,
  introJump: false,
  wizard: false,
  setPhase: (phase) => {
    set({ phase })
  },
  setIntro: (introOpen, introLoading = false) => {
    set({ introOpen, introLoading, introLeaving: false, introCast: false, introJump: false })
  },
  setIntroLeaving: (introLeaving) => {
    set({ introLeaving })
  },
  setIntroCast: (introCast) => {
    set({ introCast })
  },
  setIntroJump: (introJump) => {
    set({ introJump })
  },
  setWizard: (wizard) => {
    set({ wizard })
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
    /** flying along with the scroll, between two boxes (ScrollDirector cruise) */
    cruising: false,
    /** feet position on screen */
    x: 0,
    y: 0,
    /** on-screen bounds; w = 0 when hidden */
    box: { x: 0, y: 0, w: 0, h: 0 },
    /** the exact box of the drawn meshes (?debug=magic only; w = 0 when hidden) */
    meshBox: { x: 0, y: 0, w: 0, h: 0 },
    /** the tip of his nose on screen (?debug=magic only: a test taps it for the sneeze) */
    nose: { x: 0, y: 0 },
    visible: false,
    /** pixel height it is drawn at */
    size: 0,
    /** counters the tests read: blinks, yawns, sleeps, wakes, sneezes, reactions */
    counts: {} as Record<string, number>,
  },
  /** instances: wizard characters alive (created minus released; tests check a load never leaves two) */
  /** orb: where his staff's orb was on screen when the cast began (the intro's logos burst out of it); null before */
  wizard: { clip: '', visible: false, box: { x: 0, y: 0, w: 0, h: 0 }, instances: 0, orb: null as { x: number; y: number } | null },
  /** particles spawned since load (tests check emission follows the reduced-motion setting) */
  particles: 0,
  /** particles alive in the last frame (the budget in .bossku/DESIGN.md) */
  alive: 0,
  /** frames the magic layer rendered (FPS measurement in tests) */
  frames: 0,
  /** draw calls of the last frame */
  calls: 0,
  /** ?debug=magic only: the colours the 3D layer draws with now (the sticker edge, the key light, the light from behind) */
  colors: { ink: '', light: '', rim: '' },
  /** of those, the calls beyond the characters' own meshes: the die-cut quad and the effects (the budget) */
  extra: 0,
  /**
   * ?debug=magic only (set by MagicRig): what the renderer holds right now (renderer.info.memory) and the models
   * the loader holds, as "url:holders" joined by commas. Tests check that rebuilding the layer leaks neither.
   */
  probe: (): { geometries: number; textures: number; models: string } => ({ geometries: 0, textures: 0, models: '' }),
}

export type MagicCommand = 'begin' | 'skip' | 'pet' | 'replay'

/** DOM -> 3D commands. A plain EventTarget: no React, no three.js. */
export const magicBus = new EventTarget()
export const sendMagic = (command: MagicCommand): void => {
  magicBus.dispatchEvent(new Event(command))
}
