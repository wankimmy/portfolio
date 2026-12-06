import type { ReactNode } from 'react'
import type { StageSide } from '../content/sections.ts'

/**
 * A reserved box where a 3D character may stand (read by the 3D phase via data-stage).
 * Below lg it sits inside the section's top padding, so it never pushes or covers text.
 * From lg it is placed by the caller's grid classes.
 */
export function Stage({
  section,
  side,
  className = '',
  floor = true,
  children,
}: {
  section: string
  side: StageSide
  className?: string
  floor?: boolean
  children?: ReactNode
}) {
  return (
    <div data-stage={section} data-stage-side={side} aria-hidden="true" className={`stage ${className}`}>
      {floor && <span className="stage-floor" />}
      {children}
    </div>
  )
}

/** Mobile placement inside a section's top padding (sections use pt-28 below lg). Callers add the lg: placement. */
export const mobileStage = (side: StageSide): string =>
  `absolute top-5 h-[4.5rem] w-28 ${side === 'left' ? 'left-4' : 'right-4'}`
