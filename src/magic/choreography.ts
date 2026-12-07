/**
 * Where the dragon stands in each section and what it does there (MASTER_BRIEF section 12, adapted to the real
 * sections in src/content/sections.ts), plus the pure layout maths the ScrollDirector uses: which stage is
 * active, where in a stage box the dragon stands and how it travels between two places.
 * Pure TypeScript, no DOM access, no three.js (tests/magic-logic.test.ts).
 */
import type { StageSide } from '../content/sections.ts'

export type Rest = 'stand' | 'sit' | 'read' | 'sleep'

export interface StageBehaviour {
  /** pose it settles into */
  rest: Rest
  /** played once when it arrives (after landing), before the rest pose */
  arrive?: string[]
  /** idle weight multipliers while here */
  idleBoost?: Partial<Record<string, number>>
  /** turned toward the page content when resting (degrees of yaw toward the text) */
  faceContent?: number
}

export const STAGE_BEHAVIOUR: Record<string, StageBehaviour> = {
  home: { rest: 'sit', faceContent: 14 },
  about: { rest: 'sit', arrive: ['HeadTilt'], idleBoost: { Yawn: 4 }, faceContent: 18 },
  languages: { rest: 'sit', arrive: ['Wave'], faceContent: 16 },
  experience: { rest: 'sit', arrive: ['LookAtTarget'], faceContent: 22 },
  // no box on the page carries this id since the Skills section became part of the Knowledge tiles (owner,
  // 2026-12-07). Kept with the dragon's reading pose and his spellbook for stage 2b to place again.
  tech: { rest: 'read', faceContent: 10 },
  'star-map': { rest: 'sit', arrive: ['IceBreath'], idleBoost: { Wave: 0, Stretch: 0, Yawn: 0 }, faceContent: 30 },
  projects: { rest: 'sit', arrive: ['Peek'], faceContent: 20 },
  services: { rest: 'stand', arrive: ['HeadTilt'], idleBoost: { Wave: 2 }, faceContent: 16 },
  pricing: { rest: 'sit', arrive: ['Wave'], faceContent: 16 },
  certificates: { rest: 'sit', arrive: ['Celebrate'], faceContent: 16 },
  contact: { rest: 'sleep', arrive: ['Stretch'], faceContent: 12 },
}

export const behaviourFor = (stage: string): StageBehaviour => STAGE_BEHAVIOUR[stage] ?? { rest: 'sit' }

export interface Rect {
  top: number
  bottom: number
  left: number
  right: number
  width: number
  height: number
}

export interface Viewport {
  width: number
  height: number
  /** height of the sticky header: nothing may stand under it */
  header: number
}

/**
 * The active stage: the last section whose top has passed the probe line (45% down the viewport). Sections are
 * in page order. Returns the first one when none has passed yet (top of the page).
 */
export function pickActive(sections: { id: string; top: number }[], viewport: Viewport): string {
  const probe = viewport.height * 0.45
  let id = sections[0]?.id ?? ''
  for (const s of sections) if (s.top <= probe) id = s.id
  return id
}

export interface Anchor {
  /** feet, CSS px from the viewport's top left */
  x: number
  y: number
  /** drawn sitting height in px */
  size: number
}

/** Sitting height (0.55 m) to its resting width (wings half open, the tail curled to one side). */
const WIDTH_PER_HEIGHT = 1.25

/**
 * Where the dragon stands inside a stage box. Tall boxes (desktop columns that stretch with their section) keep
 * it beside the reading position: its feet follow a line 70% down the viewport, clamped inside the box, so it
 * stays next to the text without CSS pinning and never leaves its box. Short boxes centre it.
 * The size fits the box; `max` caps it (bigger on the hero).
 */
export function anchorIn(box: Rect, side: StageSide, viewport: Viewport, max: number): Anchor {
  const pad = Math.min(16, box.height * 0.06)
  const size = Math.max(24, Math.min(max, (box.width - pad * 2) / WIDTH_PER_HEIGHT, box.height * 0.82))
  const lo = box.top + size + pad
  const hi = box.bottom - pad
  const reading = viewport.height * 0.7
  const y = lo <= hi ? Math.min(hi, Math.max(lo, reading)) : box.top + (box.height + size) / 2
  const inset = Math.min(box.width * 0.5, (size * WIDTH_PER_HEIGHT) / 2 + pad)
  const x = side === 'left' ? box.left + inset : side === 'right' ? box.right - inset : box.left + box.width / 2
  return { x, y, size }
}

export type TravelMode = 'walk' | 'run' | 'fly' | 'fade' | 'pop'

export interface TravelPlan {
  mode: TravelMode
  /** seconds the position tween takes */
  duration: number
  /** gait playback rate, so the feet keep pace with the ground (no sliding) */
  timeScale: number
}

/** Root speeds from art/manifest/animations.json (dragon.root_speed_mps), in model metres per second. */
export const ROOT_SPEED = { Walk: 0.09, Run: 0.183 } as const
/** sitting height of the model in metres (STYLE_GUIDE: about 0.55 m) */
export const MODEL_HEIGHT = 0.55

/**
 * How to get from `from` to `to` (screen px, live anchors). Short, mostly sideways hops walk or run with the
 * playback rate scaled to the real speed; everything else is a short flight arc. Reduced motion fades. Phones
 * fly between two perches (`perch`: both ends are perch boxes) and pop (shrink out, grow in) everywhere else, so
 * a flight never crosses a text column to a box in the padding. `airborne`: it is already flying, so it keeps
 * flying. The longest flight stays short, so a jump across many sections goes straight to the destination.
 */
export function planTravel(from: Anchor, to: Anchor, opts: { reduced: boolean; compact: boolean; perch?: boolean; airborne?: boolean }): TravelPlan {
  if (opts.reduced) return { mode: 'fade', duration: 0.5, timeScale: 1 }
  if (opts.compact && !opts.perch) return { mode: 'pop', duration: 0.6, timeScale: 1 }
  const dx = to.x - from.x
  const dy = to.y - from.y
  const px = Math.hypot(dx, dy)
  const metresPerPx = MODEL_HEIGHT / Math.max(1, (from.size + to.size) / 2)
  const metres = px * metresPerPx
  const sideways = !opts.airborne && Math.abs(dx) > Math.abs(dy) * 2
  if (sideways && metres <= 0.14) {
    const duration = Math.max(0.6, metres / ROOT_SPEED.Walk)
    return { mode: 'walk', duration, timeScale: metres / duration / ROOT_SPEED.Walk }
  }
  if (sideways && metres <= 0.45) {
    // run, up to 1.8x the authored pace, never slower than half of it
    const duration = Math.max(0.7, metres / (ROOT_SPEED.Run * 1.8))
    const timeScale = Math.min(1.8, Math.max(0.5, metres / duration / ROOT_SPEED.Run))
    return { mode: 'run', duration, timeScale }
  }
  return { mode: 'fly', duration: Math.min(1.6, 0.85 + px / 1600), timeScale: 1 }
}

/** Largest screen-space step between two consecutive frames (px), from a series of feet positions. */
export function maxStep(points: { x: number; y: number }[]): number {
  let max = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    if (a && b) max = Math.max(max, Math.hypot(b.x - a.x, b.y - a.y))
  }
  return max
}

/**
 * The phone intro (owner, 2026-12-07): the wizard waits big in the middle of the screen with the call to click
 * under him, and on the click he jumps down to his place in the phone hero while the hero's name appears at the
 * top (he casts the spell first, where he waits). His button is laid out on that hero place; `introJump` gives the offset and the size that stand him in
 * the middle (CSS: translate and scale from his feet, the bottom centre of the box), how high the jump's arc
 * goes, and where the label waits (its top centre, in px from the cast box's top left).
 * The jump itself is a CSS keyframe animation (.magic-wizard in src/styles.css) of JUMP_MS, after the staff's
 * cast; Frosty rises once he has landed (src/magic/MagicRig.ts).
 */
export const JUMP_MS = 900
/** when in the jump he lands (the keyframe where his feet reach the hero place): the white layer starts to leave */
export const JUMP_LAND_MS = Math.round(JUMP_MS * 0.74)

export interface Box2 {
  left: number
  top: number
  width: number
  height: number
}

export interface IntroJump {
  /** offset of his feet from the hero place (px) and his size there (1: the hero size) */
  x: number
  y: number
  scale: number
  /** how far the arc rises above the straight line between the two places (px) */
  peak: number
  /** the label's top centre, from the cast box's top left (px) */
  hintX: number
  hintY: number
}

/** The gap between his feet and the label, and the label's height (px; the sticker is 2.375rem tall, a little more
 * on screen as it is tilted: the caller passes the measured height when it has one). */
const HINT_GAP = 14
const HINT_H = 38

/** The margin the wizard and his label keep from every edge of the screen (px). */
const EDGE = 16

/** Below this size (of his hero size) or a button under 44 px (the smallest touch target) the group does not fit
 * at a usable size: introJump gives null and the intro is skipped, straight to the hero (fix round 2, 2026-12-08). */
export const MIN_JUMP_SCALE = 0.5
const MIN_TARGET = 44

/** Where the wizard waits on a phone, or null when he and his label cannot fit this screen at a usable size. */
export function introJump(view: { width: number; height: number }, slot: Box2, cast: Box2, hintH = HINT_H): IntroJump | null {
  const sh = Math.max(1, slot.height)
  const sw = Math.max(1, slot.width)
  // bigger than in the hero where there is room (up to 1.35, about half the screen's height)...
  const wanted = Math.max(1, Math.min(1.35, (view.height * 0.5) / sh))
  // ...but the group (him, the gap, the label) always fits inside the margins: on a phone held sideways (844 x 360)
  // that is smaller than his hero size (fix round 1, 2026-12-08: the floor of 1 put the label off the screen)
  const room = Math.min((view.height - 2 * EDGE - HINT_GAP - hintH) / sh, (view.width - 2 * EDGE) / sw)
  const scale = Math.min(wanted, room)
  if (scale < MIN_JUMP_SCALE || Math.min(slot.width, slot.height) * scale < MIN_TARGET) return null
  const h = slot.height * scale
  // the wizard and the label under him, as one group in the middle of the screen
  const top = Math.max(EDGE, (view.height - (h + HINT_GAP + hintH)) / 2)
  const feet = top + h
  const x = view.width / 2 - (slot.left + slot.width / 2)
  const y = feet - (slot.top + slot.height)
  return {
    x,
    y,
    scale,
    peak: Math.round(view.height * 0.12),
    hintX: view.width / 2 - cast.left,
    hintY: feet + HINT_GAP - cast.top,
  }
}
