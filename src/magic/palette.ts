/**
 * The magic layer's colours come from the design tokens (src/styles.css), read from the page at run time, so
 * no colour value lives in the 3D code.
 */
import { Color } from 'three'

export type Token = 'white' | 'panel' | 'ink' | 'blue' | 'tone' | 'on-blue' | 'on-blue-2' | 'word-2' | 'light' | 'light-rim'

export const tokenValue = (name: Token): string => getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim()

export const tokenColor = (name: Token): Color => new Color(tokenValue(name))

/**
 * The studio lights (LightingRig.ts). Each is a token as it stands, with no tint of its own. On the light page the
 * sky and the two lights from the front and behind are white (--color-light, --color-light-rim), the bounce off
 * the floor is the panel grey, and the fill from the side is the pale blue. In dark mode the same tokens hold a
 * cooler, lower light, a dark floor and a blue light from behind, so the white clay does not glare on the dark
 * page. The tokens are read again on a change of theme (MagicRig.retheme).
 */
export const lightColors = (): { sky: Color; bounce: Color; key: Color; fill: Color; rim: Color } => ({
  sky: tokenColor('light'),
  bounce: tokenColor('panel'),
  key: tokenColor('light'),
  fill: tokenColor('on-blue'),
  rim: tokenColor('light-rim'),
})

/** The orb on the wizard's staff glows in the one blue. */
export const orbColor = (): Color => tokenColor('blue')
