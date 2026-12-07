/**
 * The theme (owner, 2026-12-07): light is the default for every visitor, whatever the system setting. A visitor
 * who turns dark mode on gets the "night letter" (the dark tokens in src/styles.css), and the choice is kept.
 *
 * The one source of truth is the data-theme attribute on <html>: public/theme-init.js sets it from the stored
 * choice before the first paint, the stylesheet reads it, and this store reads and writes it. The 3D layer
 * (src/magic/MagicRig.ts) and the graph (src/graph/GraphScene.tsx) listen here and recolour at run time.
 */
import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

/** localStorage: 'dark' or 'light' (public/theme-init.js reads the same key) */
export const THEME_KEY = 'theme'
/** how long the colours take to change over (the .theme-fade rule in src/styles.css uses the same time) */
const FADE_MS = 220

const listeners = new Set<() => void>()
let fadeTimer = 0

export const currentTheme = (): Theme => (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

/** The browser's own bar takes the page's ground colour. */
function paintChrome(): void {
  const ground = getComputedStyle(document.documentElement).getPropertyValue('--color-white').trim()
  if (ground) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ground)
}

export function setTheme(theme: Theme): void {
  const root = document.documentElement
  // the change is a change of colour only, and at once for a visitor who asked for less motion
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('theme-fade')
    window.clearTimeout(fadeTimer)
    fadeTimer = window.setTimeout(() => {
      root.classList.remove('theme-fade')
    }, FADE_MS + 40)
  }
  if (theme === 'dark') root.dataset.theme = 'dark'
  else delete root.dataset.theme
  paintChrome()
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* storage is blocked: the choice lasts for this page only */
  }
  for (const listener of listeners) listener()
}

/** Calls `listener` after every change of theme. Returns the function that stops it. */
export function onTheme(listener: () => void): () => void {
  // a stored dark choice (public/theme-init.js): the browser's bar follows once the page runs
  if (listeners.size === 0 && currentTheme() === 'dark') paintChrome()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The server renders light; a stored "dark" shows in the components right after hydration. */
export const useTheme = (): Theme => useSyncExternalStore(onTheme, currentTheme, () => 'light')
