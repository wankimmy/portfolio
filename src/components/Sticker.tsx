import type { ComponentPropsWithoutRef, ElementType } from 'react'

export type StickerSize = 'sm' | 'md' | 'lg'
export type StickerTone = 'white' | 'blue' | 'ink'
/** A small tilt, left or right, 2 or 3 degrees. Set with the CSS `rotate` property, so `transform` stays free. */
export type StickerTilt = 'l2' | 'r2' | 'l3' | 'r3'

interface StickerOptions {
  size?: StickerSize
  tone?: StickerTone
  tilt?: StickerTilt
  className?: string
}

const SIZE: Record<StickerSize, string> = { sm: 'stk-sm', md: '', lg: 'stk-lg' }
const TONE: Record<StickerTone, string> = { white: '', blue: 'stk-blue', ink: 'stk-ink' }

/** The sticker's classes, for elements that cannot be a <Sticker> (see the rule in src/styles.css). */
export function sticker({ size = 'md', tone = 'white', tilt, className }: StickerOptions = {}): string {
  return ['stk', SIZE[size], TONE[tone], tilt ? `tilt-${tilt}` : '', className ?? ''].filter(Boolean).join(' ')
}

type StickerProps<T extends ElementType> = StickerOptions & { as?: T } & Omit<ComponentPropsWithoutRef<T>, 'as' | 'className'>

/**
 * The one shape rule of the site: a pill with a 2px ink border and a hard ink shadow. Buttons, links, tags,
 * chapter labels and highlighted labels are all this. Hover changes colour only; the box never moves.
 */
export function Sticker<T extends ElementType = 'span'>({ as, size, tone, tilt, className, ...rest }: StickerProps<T>) {
  const Tag: ElementType = as ?? 'span'
  return <Tag className={sticker({ size, tone, tilt, className })} {...rest} />
}

/** The four-point star: the one drawn mark, always decoration. */
export function Star({ className = '' }: { className?: string }) {
  return <i aria-hidden="true" className={`star ${className}`} />
}

/** The wax seal with his initials. Decoration: the element around it carries the name. */
export function Seal({ large = false, className = '' }: { large?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={`seal ${large ? 'seal-lg' : ''} ${className}`}>
      SH
    </span>
  )
}
