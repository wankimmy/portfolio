import type { CategoryId } from '../knowledge/schema.ts'

/**
 * Category colours for the Knowledge Universe, derived from the design tokens (src/styles.css):
 * tonal steps of sky, magic, navy, slate, wood and gold. Each is at least 3:1 against frost (#eaf6ff) and
 * white, the WCAG 2.2 non-text contrast minimum for graphical objects (checked in tests/graph-ui.test.ts).
 * Text never uses these colours; labels are navy on white.
 */
export const CATEGORY_COLOR: Record<CategoryId, string> = {
  frontend: '#2f86c8', // sky, deepened
  backend: '#2b4a80', // magic, deepened toward navy
  ai: '#5b6fae', // magic, shifted toward periwinkle
  iot: '#8f6236', // wood, deepened
  devops: '#64748b', // slate
  ventures: '#b07f2a', // gold, deepened
}

/** Selection ring, highlighted edges, focus: the primary accent. */
export const ACCENT = '#4275c5'
/** Resting edges. */
export const EDGE = '#17233d'
export const FROST = '#eaf6ff'
