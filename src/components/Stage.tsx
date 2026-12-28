import type { ReactNode } from 'react'
import type { StageSide } from '../content/sections.ts'

/**
 * A reserved box where Frosty may rest (read by the magic layer via data-stage). A perch sits on a sticker or
 * a box edge, never on text. Decoration only.
 */
export function Stage({
  section,
  side,
  className = '',
  perch = false,
  children,
}: {
  section: string
  side: StageSide
  className?: string
  /**
   * a perch on a sticker or a box edge: Frosty flies to it once it is on screen (src/magic/ScrollDirector.ts).
   * 'spare': a second perch of the same section, taken while the main one is off screen (no still render in it)
   */
  perch?: boolean | 'spare'
  children?: ReactNode
}) {
  return (
    <div data-stage={section} data-stage-side={side} data-perch={perch === 'spare' ? 'spare' : perch ? '' : undefined} aria-hidden="true" className={`stage ${className}`}>
      {children}
    </div>
  )
}

/** Frosty's still render at a perch: what a visitor sees before the 3D loads, and instead of it without motion or WebGL. */
export function PerchStill() {
  return (
    <img
      src={`/images/fallback/frosty-cutout.webp?v=${__CHARACTER_VERSION__}`}
      alt=""
      width={646}
      height={656}
      decoding="async"
      className="perch-still cut"
    />
  )
}

/** Mobile placement inside a section's top padding (sections use pt-28 below lg). Callers add the lg: placement. */
export const mobileStage = (side: StageSide): string =>
  `absolute top-5 h-[4.5rem] w-28 ${side === 'left' ? 'left-4' : 'right-4'}`
