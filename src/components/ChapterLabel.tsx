import { chapterFor } from '../content/sections.ts'
import { sticker, type StickerTilt } from './Sticker.tsx'

/**
 * A chapter label: the sticker with the roman numeral and the chapter's name, and the plain word small beside
 * it, so nobody has to guess what "The Record" means.
 */
export function ChapterLabel({ section, tilt = 'l2', className = '' }: { section: string; tilt?: StickerTilt; className?: string }) {
  const chapter = chapterFor(section)
  if (!chapter) return null
  return (
    <div className={`chaprow ${className}`} data-chapter>
      <p className={sticker({ size: 'sm', tilt, className: 'chap' })}>
        <b>{chapter.numeral}</b> {chapter.name}
      </p>
      <span className="plain">{chapter.plain}</span>
    </div>
  )
}
