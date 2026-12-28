/**
 * The hero's part of the night sky (dark only; .bossku/DESIGN.md, "Night sky"): the one moon, and the bright stars.
 * Bright stars stand only where the hero has no text at any width: the two page gutters, the strip above the title,
 * and (from 44rem) the sides of the title. e2e/sky.spec.ts checks the moon and every one of them across widths.
 * Still SVG, colours from the tokens, decoration only; a few twinkle twice when the night comes on.
 */
import { starPath } from './stars.ts'

interface Bright {
  /** x and y as SVG lengths inside their own box */
  x: string
  y: string
  /** arm of a four-point star, or radius of a dot */
  s: number
  spark?: boolean
  twinkle?: 1 | 2 | 3
}

const EDGE_LEFT: readonly Bright[] = [
  { x: '6', y: '6%', s: 5, spark: true, twinkle: 1 },
  { x: '10', y: '21%', s: 1.1 },
  { x: '5', y: '38%', s: 1.6 },
  { x: '9', y: '57%', s: 4, spark: true },
  { x: '7', y: '81%', s: 1.2 },
]
const EDGE_RIGHT: readonly Bright[] = [
  { x: '8', y: '12%', s: 1.5 },
  { x: '6', y: '30%', s: 4.5, spark: true, twinkle: 3 },
  { x: '10', y: '49%', s: 1.1 },
  { x: '5', y: '66%', s: 1.7 },
  { x: '9', y: '88%', s: 4, spark: true },
]
const BAND: readonly Bright[] = [
  { x: '14%', y: '9', s: 1.4 },
  { x: '29%', y: '5', s: 4, spark: true, twinkle: 2 },
  { x: '44%', y: '11', s: 0.9 },
  { x: '63%', y: '7', s: 1.3 },
  { x: '79%', y: '10', s: 3.5, spark: true },
]
const SIDE_LEFT: readonly Bright[] = [
  { x: '38%', y: '128', s: 1.5 },
  { x: '78%', y: '176', s: 6, spark: true, twinkle: 2 },
  { x: '30%', y: '232', s: 1 },
  { x: '62%', y: '290', s: 1.8, twinkle: 3 },
  { x: '24%', y: '336', s: 4, spark: true },
  { x: '80%', y: '398', s: 1.2 },
]
const SIDE_RIGHT: readonly Bright[] = [
  { x: '24%', y: '262', s: 1.6 },
  { x: '68%', y: '224', s: 4.5, spark: true, twinkle: 1 },
  { x: '44%', y: '338', s: 1.1 },
  { x: '76%', y: '386', s: 5.5, spark: true },
  { x: '18%', y: '404', s: 1.3 },
]

const BOXES = [
  ['night-edge night-edge-l', EDGE_LEFT],
  ['night-edge night-edge-r', EDGE_RIGHT],
  ['night-band', BAND],
  ['night-side night-side-l', SIDE_LEFT],
  ['night-side night-side-r', SIDE_RIGHT],
] as const

function Moon() {
  return (
    <svg className="moon" viewBox="0 0 100 100" focusable="false" data-moon>
      <defs>
        <radialGradient id="moon-halo">
          <stop className="moon-halo-in" offset="0.62" />
          <stop className="moon-halo-out" offset="1" />
        </radialGradient>
        {/* the limb is a little darker than the face */}
        <radialGradient id="moon-face" cx="0.62" cy="0.42" r="0.68">
          <stop className="moon-light" offset="0.45" />
          <stop className="moon-limb" offset="1" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="50" fill="url(#moon-halo)" />
      {/* the unlit side, faintly seen */}
      <circle className="moon-shade" cx="50" cy="50" r="36" />
      {/* a waxing gibbous: the right half and the terminator bulging left */}
      <path d="M50 14A36 36 0 0 1 50 86A19 36 0 0 1 50 14Z" fill="url(#moon-face)" />
      {/* seas, then craters with a lit rim on the far side */}
      <path className="moon-sea" d="M46 27q9-6 14 1t-2 11q-9 2-11 8t-10 1q-5-8 1-14t8-7ZM62 57q9-3 11 5t-6 11q-10 1-10-6t5-10Z" />
      <g className="moon-crater">
        <circle cx="66" cy="32" r="5" />
        <circle cx="52" cy="66" r="6.5" />
        <circle cx="75" cy="49" r="3.2" />
        <circle cx="42" cy="51" r="2.8" />
        <circle cx="62" cy="76" r="2.6" />
        <circle cx="54" cy="22" r="2" />
      </g>
      <g className="moon-rim">
        <path d="M62.6 35.4a5 5 0 0 0 7.8-1.4M47.6 70.4a6.5 6.5 0 0 0 10.2-1.8M73 51.2a3.2 3.2 0 0 0 5-.9" />
      </g>
    </svg>
  )
}

export function HeroNight() {
  return (
    <div className="hero-night" aria-hidden="true">
      {BOXES.map(([className, stars]) => (
        <svg key={className} className={className} focusable="false">
          {stars.map((b) => (
            <svg key={`${b.x}-${b.y}`} x={b.x} y={b.y} overflow="visible">
              {b.spark ? (
                <path className={`night-star ${b.twinkle ? `twinkle twinkle-${String(b.twinkle)}` : ''}`} d={starPath(b.s)} />
              ) : (
                <circle className={`night-star ${b.twinkle ? `twinkle twinkle-${String(b.twinkle)}` : ''}`} r={b.s} />
              )}
            </svg>
          ))}
        </svg>
      ))}
      <Moon />
    </div>
  )
}
