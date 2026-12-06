import type { ReactNode } from 'react'

export function SectionHeader({
  id,
  label,
  heading,
  children,
  className = '',
}: {
  /** id of the h2, for the section's aria-labelledby */
  id: string
  label: string
  heading: string
  children?: ReactNode
  className?: string
}) {
  return (
    <header className={`max-w-3xl ${className}`}>
      <p className="eyebrow" data-reveal>
        {label}
      </p>
      <h2 id={id} className="mt-4 text-h2" data-reveal>
        {heading}
      </h2>
      {children}
    </header>
  )
}
