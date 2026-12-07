/**
 * A potion: the sticker that stands at the head of each topic group of the Knowledge section (owner, 2026-12-07).
 * A glass bottle with a 2 px ink outline and a hard ink shadow, its liquid in the group's colour, a cork, and a
 * few small blue stars that only the pop-out shows (src/motion/potions.ts lets the group's tiles fly out of the
 * mouth while the stylesheet pops the cork and lets the stars rise; without motion the potion stands corked).
 *
 * The drawing itself is decoration (aria-hidden, no text): the button around it in src/sections/Knowledge.tsx
 * carries the name. Drawn here, not copied from
 * anywhere. Colours: the site palette through classes (src/styles.css, .potion-*), and the group's colour as an
 * SVG fill attribute. No style attribute (CSP).
 *
 * One 64 x 96 drawing in three bottle shapes. The mouth is at the same place in all three (the lip, y 26 to 32
 * around x 32): the tiles fly out from there.
 */

interface Shape {
  /** the glass: neck and body, one closed outline */
  glass: string
  /** the liquid: the lower part of the same outline, with a small wave on top */
  liquid: string
  bubbles: readonly (readonly [cx: number, cy: number, r: number])[]
  /** a short white glint on the liquid */
  shine: string
}

const SHAPES = {
  // a round flask
  round: {
    glass: 'M25 30V45.14A22 22 0 1 0 39 45.14V30Z',
    liquid: 'M10.37 62A22 22 0 1 0 53.63 62Q43 58 32 62T10.37 62Z',
    bubbles: [
      [26, 73, 2.2],
      [38, 68, 1.5],
    ],
    shine: 'M17.5 71q2.5 6 8 8.5',
  },
  // a cone flask
  cone: {
    glass: 'M25 30V44L9.5 78Q7 86 15 88H49Q57 86 54.5 78L39 44V30Z',
    liquid: 'M15.88 64L9.5 78Q7 86 15 88H49Q57 86 54.5 78L48.12 64Q40 60 32 64T15.88 64Z',
    bubbles: [
      [25, 77, 2.2],
      [39, 72, 1.5],
    ],
    shine: 'M14.5 79q1 4.5 5.5 5',
  },
  // a square bottle with shoulders
  square: {
    glass: 'M25 30V40Q25 44 20 45Q12 47 12 54V82Q12 88 18 88H46Q52 88 52 82V54Q52 47 44 45Q39 44 39 40V30Z',
    liquid: 'M12 62V82Q12 88 18 88H46Q52 88 52 82V62Q42 58 32 62T12 62Z',
    bubbles: [
      [23, 76, 2.2],
      [40, 70, 1.5],
    ],
    shine: 'M17 68v12',
  },
} as const satisfies Record<string, Shape>

export type PotionShape = keyof typeof SHAPES

/** The site's four-point star (the --star mask in src/styles.css), as a path around a centre. */
const star = (cx: number, cy: number, r: number): string => {
  const k = r * 0.28
  const n = (v: number): string => String(Math.round(v * 100) / 100)
  return `M${n(cx)} ${n(cy - r)}L${n(cx + k)} ${n(cy - k)}L${n(cx + r)} ${n(cy)}L${n(cx + k)} ${n(cy + k)}L${n(cx)} ${n(cy + r)}L${n(cx - k)} ${n(cy + k)}L${n(cx - r)} ${n(cy)}L${n(cx - k)} ${n(cy - k)}Z`
}

/** The stars of the puff, at the mouth: the pop-out lets them rise and spread from here. */
const PUFF = [star(32, 20, 4), star(27, 18, 3), star(37, 19, 3.4), star(30, 13, 2.6), star(35, 12, 3)]

export function Potion({ shape, color }: { shape: PotionShape; color: string }) {
  const s: Shape = SHAPES[shape]
  return (
    <svg className="potion" viewBox="0 0 64 96" aria-hidden="true" focusable="false">
      {/* the hard shadow: the same glass, 4 down, in ink (a nested drawing, so nothing carries a transform) */}
      <svg y="4">
        <path data-potion-shadow="" className="potion-ink" d={s.glass} />
      </svg>
      <path data-potion-glass="" className="potion-glass" d={s.glass} />
      <path data-potion-liquid="" fill={color} d={s.liquid} />
      {s.bubbles.map(([cx, cy, r]) => (
        <circle key={`${String(cx)}-${String(cy)}`} className="potion-bubble" cx={cx} cy={cy} r={r} />
      ))}
      <path className="potion-shine" d={s.shine} />
      <path className="potion-line" d={s.glass} />
      <g data-potion-cork="" className="potion-cork">
        <path className="potion-stopper" d="M26 28L25 16Q25 14 27 14H37Q39 14 39 16L38 28Z" />
      </g>
      <rect data-potion-mouth="" className="potion-lip" x="22" y="26" width="20" height="6" rx="2.5" />
      {PUFF.map((d, i) => (
        <path key={d} data-potion-puff="" className={`potion-puff potion-puff-${String(i)}`} d={d} />
      ))}
    </svg>
  )
}
