/**
 * Page sections in order. Ids keep the previous site's anchors (#tech, #star-map) so old deep links still work.
 * `stage` is where a 3D character may stand in that section (MASTER_BRIEF section 12, adapted).
 */

export type StageSide = 'left' | 'right' | 'corner'

export interface Section {
  id: string
  /** nav label */
  label: string
  /** shorter label for the desktop bar, when the full one is long */
  short?: string
  stage: StageSide
  /** shown in the desktop bar (Home is the brand link) */
  inBar: boolean
}

export const sections: readonly Section[] = [
  { id: 'home', label: 'Home', stage: 'right', inBar: false },
  { id: 'about', label: 'About', stage: 'left', inBar: true },
  { id: 'experience', label: 'Experience', stage: 'right', inBar: true },
  { id: 'tech', label: 'Skills', stage: 'left', inBar: true },
  { id: 'star-map', label: 'Knowledge Universe', short: 'Knowledge', stage: 'corner', inBar: true },
  { id: 'projects', label: 'Projects', stage: 'right', inBar: true },
  { id: 'services', label: 'Services', stage: 'right', inBar: true },
  { id: 'pricing', label: 'Pricing', stage: 'corner', inBar: true },
  { id: 'certificates', label: 'Certifications', stage: 'left', inBar: true },
  { id: 'contact', label: 'Contact', stage: 'left', inBar: true },
]

export const stageFor = (id: string): StageSide => sections.find((s) => s.id === id)?.stage ?? 'right'
