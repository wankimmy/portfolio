/**
 * The potion buttons of the Knowledge topic groups (owner, 2026-12-07): a click or Enter on a potion plays its pop
 * and lets its tiles fly out again. Main chunk, no GSAP: the motion layer (src/motion/potions.ts, a lazy chunk)
 * hands its replay in here while it runs.
 */
import { play } from '../magic/sound.ts'

export const potionShake: {
  /** set by the motion layer while it runs: plays one group's pop-out again */
  replay: ((group: Element) => void) | null
} = { replay: null }

/** The visitor shook a potion: the pop is heard, and its group's tiles fly out again where motion is on. */
export function shakePotion(button: Element): void {
  const group = button.closest('[data-potion-group]')
  if (!group) return
  play('potion')
  if (potionShake.replay) potionShake.replay(group)
  // no motion layer (reduced motion, Save-Data, or it has not loaded yet): the cork is off at once, a still
  else group.setAttribute('data-potion', 'open')
}
