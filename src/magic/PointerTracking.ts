/**
 * PointerTracking: where the visitor's attention is, for the characters' look-at. A mouse is followed as it
 * moves; on touch screens the last tap counts (there is no hover). Passive listeners only, nothing is
 * prevented, page clicks are untouched. Positions are CSS px from the viewport's top left.
 */
export class PointerTracking {
  x = 0
  y = 0
  /** performance.now() of the last update; 0 = never */
  at = 0
  /** a pointer is known (moved or tapped at least once) */
  known = false
  private readonly onMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return
    this.set(e.clientX, e.clientY)
  }
  private readonly onDown = (e: PointerEvent): void => {
    this.set(e.clientX, e.clientY)
  }

  constructor() {
    window.addEventListener('pointermove', this.onMove, { passive: true })
    window.addEventListener('pointerdown', this.onDown, { passive: true })
  }

  private set(x: number, y: number): void {
    this.x = x
    this.y = y
    this.at = performance.now()
    this.known = true
  }

  /** Seconds since the pointer last moved or tapped. */
  idleFor(now = performance.now()): number {
    return this.known ? (now - this.at) / 1000 : Infinity
  }

  dispose(): void {
    window.removeEventListener('pointermove', this.onMove)
    window.removeEventListener('pointerdown', this.onDown)
  }
}
