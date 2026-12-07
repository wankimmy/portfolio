/**
 * The dark mode button (owner, 2026-12-07): the page is light for everyone until a visitor presses it, and the
 * choice is remembered (src/store/theme.ts). A sticker like the speaker button beside it: a round icon button in
 * the header, at every width.
 *
 * A toggle button: its name is always "Dark mode" and aria-pressed says whether it is on. The icon is the moon
 * while the page is light and the sun while it is dark; both are in the markup and the stylesheet shows one
 * (.thm-sun, .thm-moon follow data-theme on <html>), so the right one is there on the first paint, before
 * hydration, and both take the same box. The server renders it as off.
 *
 * The icons are drawn here (a 24 px grid, 2 px strokes like the speaker), not copied from an icon set.
 */
import { setTheme, useTheme } from '../store/theme.ts'

function SunMoon() {
  return (
    <svg className="snd-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path className="thm-moon" d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2Z" />
      <g className="thm-sun">
        <circle cx="12" cy="12" r="3.75" />
        <path d="M12 2.75v2M12 19.25v2M2.75 12h2M19.25 12h2M5.46 5.46l1.42 1.42M17.12 17.12l1.42 1.42M5.46 18.54l1.42-1.42M17.12 6.88l1.42-1.42" />
      </g>
    </svg>
  )
}

export function ThemeToggle() {
  const dark = useTheme() === 'dark'
  return (
    <button
      type="button"
      className="thm"
      data-theme-toggle
      aria-label="Dark mode"
      aria-pressed={dark}
      onClick={() => {
        setTheme(dark ? 'light' : 'dark')
      }}
    >
      <SunMoon />
    </button>
  )
}
