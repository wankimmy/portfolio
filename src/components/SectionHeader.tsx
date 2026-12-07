import type { ReactNode } from 'react'
import { ChapterLabel } from './ChapterLabel.tsx'
import type { StickerTilt } from './Sticker.tsx'

export function SectionHeader({
  id,
  section,
  heading,
  tilt,
  children,
  className = '',
}: {
  /** id of the h2, for the section's aria-labelledby */
  id: string
  /** the section's id in src/content/sections.ts: picks the chapter label */
  section: string
  heading: string
  tilt?: StickerTilt
  children?: ReactNode
  className?: string
}) {
  return (
    <header className={`max-w-3xl ${className}`}>
      <div data-reveal>
        <ChapterLabel section={section} tilt={tilt} />
      </div>
      <h2 id={id} className="mt-5 text-h2" data-reveal>
        {heading}
      </h2>
      {children}
    </header>
  )
}
