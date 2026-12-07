import { DIM_ON_DARK, LOGO_HEX, LOGOS, type LogoId } from '../content/logos.ts'
import { ICONS, type IconId } from '../content/topicMarks.ts'

/**
 * One brand mark from src/content/logos.ts at 1em. Decoration: the element around it carries the name.
 * By default it takes the current text colour (the palette). With `brand` it is drawn in the brand's own colour
 * (the hero stack and the Knowledge topic tiles only: owner, 2026-12-07). The colour is the path's SVG `fill`
 * attribute, a presentation attribute and not a style attribute, so the CSP (style-src 'self') allows it.
 * A brand colour too dark to see on the dark page is marked (.logo-dim): the stylesheet gives it a light outline
 * in dark mode only, and its colour stays.
 */
export function Logo({ id, brand = false }: { id: LogoId; brand?: boolean }) {
  return (
    <svg className={brand && DIM_ON_DARK.has(id) ? 'logo logo-dim' : 'logo'} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={LOGOS[id]} fill={brand ? LOGO_HEX[id] : undefined} />
    </svg>
  )
}

/** One line icon from src/content/topicMarks.ts at 1em, stroked in `color` (an SVG attribute, as above). */
export function LineIcon({ id, color }: { id: IconId; color: string }) {
  return (
    <svg className="logo logo-line" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={ICONS[id]} stroke={color} />
    </svg>
  )
}

/**
 * A monogram sticker at 1em: two letters in white on a rounded square of `color`. The letters are drawn by the
 * stylesheet from data-letters (.monogram::after), so they are in no text of the page: a tile's text stays its
 * name alone, for copy and paste and for crawlers as for screen readers.
 */
export function Monogram({ text, color }: { text: string; color: string }) {
  return (
    <span className="monogram" data-letters={text} aria-hidden="true">
      <svg className="logo" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <rect width="24" height="24" rx="7" fill={color} />
      </svg>
    </span>
  )
}
