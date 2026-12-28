/**
 * The still star field behind the whole page (owner, 2026-12-28; .bossku/DESIGN.md, "Night sky"): faint dots on the
 * light page, stars on the dark one. Plain SVG in the prerendered HTML, so it is there with no JavaScript; its
 * colours are tokens (src/styles.css, .sky). Fixed to the window, behind everything, decoration only.
 */
import { makeStars, starPath } from './stars.ts'

const STARS = makeStars()

export function NightSky() {
  return (
    <div className="sky" aria-hidden="true">
      <svg width="100%" height="100%" focusable="false">
        {STARS.map((s, i) =>
          s.spark ? (
            // a fixed list, never reordered: the index is a stable key
            <svg key={i} x={`${String(s.x)}%`} y={`${String(s.y)}%`} overflow="visible">
              <path className="sky-star" d={starPath(s.r * 3)} />
            </svg>
          ) : (
            <circle key={i} className={s.tier ? 'sky-star' : 'sky-star sky-star-dim'} cx={`${String(s.x)}%`} cy={`${String(s.y)}%`} r={s.r} />
          ),
        )}
      </svg>
    </div>
  )
}
