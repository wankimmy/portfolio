import type { CategoryId } from '../knowledge/schema.ts'

/**
 * Category colours for the Knowledge Universe. They are graph data, the one place outside the site palette
 * (white, cool greys, one blue) where other hues are allowed, so six categories stay tellable apart. Each is
 * at least 3:1 against the white graph ground, the WCAG 2.2 non-text contrast minimum for graphical objects
 * (checked in tests/graph-ui.test.ts). Text never uses these colours; labels are ink on white.
 */
export const CATEGORY_COLOR: Record<CategoryId, string> = {
  frontend: '#2f86c8', // sky
  backend: '#2b4a80', // deep blue
  ai: '#5b6fae', // periwinkle
  iot: '#8f6236', // wood
  devops: '#64748b', // slate
  ventures: '#b07f2a', // gold
}

/** Selection ring, highlighted edges, focus: the primary accent. */
export const ACCENT = '#26419e'
/** Resting edges. */
export const EDGE = '#14161b'
/** The graph's ground: white, like the page. */
export const GROUND = '#ffffff'

/**
 * Dark mode (owner, 2026-12-07): the same six hues, lifted so each reads as a dot, a line icon and a monogram's
 * ground on the dark page (each is at least 4.5:1 against it; the light "backend" blue was 2.1:1). The same
 * values are tokens in src/styles.css (--cat-*) for the tiles and the potions; tests/graph-ui.test.ts checks
 * that the two agree.
 */
export const CATEGORY_COLOR_DARK: Record<CategoryId, string> = {
  frontend: '#4f9fdc',
  backend: '#6688d8',
  ai: '#9aa2e8',
  iot: '#c08d5a',
  devops: '#93a0b5',
  ventures: '#d4a240',
}

/** Everything the graph draws in a colour, for one theme. Accent, edge and ground are the page's blue, ink and ground. */
export interface GraphPalette {
  category: Record<CategoryId, string>
  accent: string
  edge: string
  ground: string
}

export const GRAPH_PALETTE: Record<'light' | 'dark', GraphPalette> = {
  light: { category: CATEGORY_COLOR, accent: ACCENT, edge: EDGE, ground: GROUND },
  dark: { category: CATEGORY_COLOR_DARK, accent: '#8fa5f2', edge: '#f1f3f7', ground: '#14161b' },
}
