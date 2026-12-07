/**
 * Page sections in order. Ids keep the previous site's anchors (#star-map) so old deep links still work.
 * There is no Skills section since 2026-12-07 (owner): the skills are among the Knowledge topic tiles, and that
 * list carries the old #tech anchor (src/sections/Knowledge.tsx).
 * `stage` is where a 3D character may stand in that section (MASTER_BRIEF section 12, adapted).
 */

export type StageSide = 'left' | 'right' | 'corner'

export interface Section {
  id: string
  /** the section's plain name */
  label: string
  /** the plain word beside the chapter label, when the full name is long */
  short?: string
  stage: StageSide
  /** the chapter label over the section: roman numeral and name. The plain word beside it is the label. */
  chapter?: { numeral: string; name: string }
}

export const sections: readonly Section[] = [
  { id: 'home', label: 'Home', stage: 'right' },
  { id: 'about', label: 'About', stage: 'left', chapter: { numeral: 'I', name: 'The Admission Letter' } },
  { id: 'languages', label: 'Languages', stage: 'corner', chapter: { numeral: 'II', name: 'The Three Tongues' } },
  { id: 'experience', label: 'Experience', stage: 'right', chapter: { numeral: 'III', name: 'The Record' } },
  { id: 'star-map', label: 'Knowledge Universe', short: 'Knowledge', stage: 'corner', chapter: { numeral: 'IV', name: 'The Star Chart' } },
  { id: 'projects', label: 'Projects', stage: 'right', chapter: { numeral: 'V', name: 'The Trophy Room' } },
  { id: 'services', label: 'Services', stage: 'right', chapter: { numeral: 'VI', name: 'The Lessons' } },
  { id: 'pricing', label: 'Pricing', stage: 'corner', chapter: { numeral: 'VII', name: 'The Fees' } },
  { id: 'certificates', label: 'Certifications', stage: 'left', chapter: { numeral: 'VIII', name: 'The Diplomas' } },
  { id: 'contact', label: 'Contact', stage: 'left', chapter: { numeral: 'IX', name: 'The Dragon Post' } },
]

export const stageFor = (id: string): StageSide => sections.find((s) => s.id === id)?.stage ?? 'right'

/** The chapter label of a section, with the plain word that sits beside it. */
export const chapterFor = (id: string): { numeral: string; name: string; plain: string } | undefined => {
  const s = sections.find((x) => x.id === id)
  return s?.chapter ? { ...s.chapter, plain: s.short ?? s.label } : undefined
}
