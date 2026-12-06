/**
 * Label placement for the graph: fewer labels when zoomed out, more on zoom-in, never overlapping each other.
 * Pure functions, run once per rendered frame on the projected node positions (GraphScene.tsx).
 */

export interface LabelCandidate {
  id: string
  /** screen position of the node centre, px from the viewport's top-left */
  x: number
  y: number
  /** label box size in px */
  w: number
  h: number
  /** node radius on screen, px: the label sits just below the node */
  r: number
  priority: number
  /** always try to place (selected, hovered, cursor, neighbours of the focus); not capped by the budget */
  pinned: boolean
}

export interface PlacedLabel {
  id: string
  left: number
  top: number
}

const GAP = 4

/** How many unpinned labels to show for a zoom level. ratio = camera distance / overview distance. */
export function labelBudget(ratio: number, total: number, small: boolean): number {
  const far = small ? 6 : 12
  if (ratio >= 1) return Math.min(far, total)
  if (ratio <= 0.4) return total
  const t = (1 - ratio) / 0.6
  return Math.min(total, Math.round(far + t * (total - far)))
}

/**
 * Greedy placement by priority. A label is skipped when it would overlap a placed label or leave the
 * viewport (minus a margin). Pinned labels ignore the budget but still never overlap.
 */
export function placeLabels(candidates: readonly LabelCandidate[], width: number, height: number, budget: number, margin = 6): PlacedLabel[] {
  const sorted = [...candidates].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.priority - a.priority)
  const placed: PlacedLabel[] = []
  const boxes: [number, number, number, number][] = []
  let unpinned = 0
  for (const c of sorted) {
    if (!c.pinned && unpinned >= budget) continue
    const left = c.x - c.w / 2
    const top = c.y + c.r + GAP
    if (left < margin || top < margin || left + c.w > width - margin || top + c.h > height - margin) continue
    const right = left + c.w
    const bottom = top + c.h
    if (boxes.some(([l, t, r, b]) => left < r + GAP && right + GAP > l && top < b + GAP && bottom + GAP > t)) continue
    boxes.push([left, top, right, bottom])
    placed.push({ id: c.id, left, top })
    if (!c.pinned) unpinned++
  }
  return placed
}
