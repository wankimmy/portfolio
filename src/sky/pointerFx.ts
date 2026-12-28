/**
 * The wand's magic (a lazy chunk, loaded on the first mouse move by startPointerFx.ts). Two 2D canvases:
 * - .fx-glow, behind the content over the star field: the stars near the wand brighten and shift a little;
 * - .fx-trail, above everything: the trail and the burst of a click.
 * Both ignore the pointer and are hidden from assistive technology. They run on GSAP's ticker (the site's one
 * clock) only while there is something to draw; a still mouse, a hidden tab or a mouse outside the window ends
 * the loop. Only a mouse makes magic (never touch), and never over a text field. No layout is read while the mouse
 * moves: sizes are read on creation and on resize.
 */
import { gsap } from 'gsap'
import { onTheme } from '../store/theme.ts'
import { makeStars } from './stars.ts'
import { burst, move, newTrail, step } from './trail.ts'

/** How far from the wand a star answers (px), how long after the last move it lets go and how fast (s). */
const REACH = 150
const HOLD = 0.35
const FADE = 0.7
const FIELD = 'input, textarea, select, [contenteditable]'

function layer(className: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.className = className
  canvas.setAttribute('aria-hidden', 'true')
  canvas.dataset.state = 'idle'
  document.body.append(canvas)
  return canvas
}

/** Creates the layers and listens. Returns the function that removes all of it. */
export function createPointerFx(): () => void {
  const glow = layer('fx fx-glow')
  const front = layer('fx fx-trail')
  const behind = glow.getContext('2d')
  const above = front.getContext('2d')
  if (!behind || !above) {
    glow.remove()
    front.remove()
    return () => undefined
  }
  const stars = makeStars()
  const trail = newTrail()
  let width = 0
  let height = 0
  let colours: string[] = []
  let dark = false
  let x = 0
  let y = 0
  let known = false
  /** how lit the stars near the wand are, 0 to 1, and seconds since the last move */
  let energy = 0
  let still = 0
  let running = false

  const paint = (): void => {
    const css = getComputedStyle(document.documentElement)
    colours = ['--color-blue', '--color-star-bright', '--color-tone'].map((name) => css.getPropertyValue(name).trim())
    dark = document.documentElement.dataset.theme === 'dark'
  }
  const size = (): void => {
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    width = front.clientWidth
    height = front.clientHeight
    for (const [canvas, ctx] of [
      [glow, behind],
      [front, above],
    ] as const) {
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
  }

  const star = (ctx: CanvasRenderingContext2D, cx: number, cy: number, arm: number): void => {
    const k = arm * 0.18
    ctx.beginPath()
    ctx.moveTo(cx, cy - arm)
    ctx.quadraticCurveTo(cx + k, cy - k, cx + arm, cy)
    ctx.quadraticCurveTo(cx + k, cy + k, cx, cy + arm)
    ctx.quadraticCurveTo(cx - k, cy + k, cx - arm, cy)
    ctx.quadraticCurveTo(cx - k, cy - k, cx, cy - arm)
    ctx.fill()
  }
  const dot = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void => {
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
  }

  const drawGlow = (): void => {
    behind.clearRect(0, 0, width, height)
    if (energy <= 0) return
    behind.fillStyle = colours[dark ? 1 : 0] ?? ''
    for (const s of stars) {
      // the still field is as tall as the large viewport; the canvas as the window (the same, but on phones)
      const sx = (s.x / 100) * width
      const sy = (s.y / 100) * height
      const dx = sx - x
      const dy = sy - y
      const d = Math.hypot(dx, dy)
      if (d >= REACH) continue
      const near = (1 - d / REACH) * energy
      const push = (near * 4) / Math.max(d, 1)
      behind.globalAlpha = near * (dark ? 0.8 : 0.45)
      if (s.spark) star(behind, sx + dx * push, sy + dy * push, s.r * 3 + near * 2)
      else dot(behind, sx + dx * push, sy + dy * push, s.r + near * 0.9)
      if (dark) {
        behind.globalAlpha = near * 0.14
        dot(behind, sx + dx * push, sy + dy * push, s.r * 4)
      }
    }
    behind.globalAlpha = 1
  }
  const drawTrail = (): void => {
    above.clearRect(0, 0, width, height)
    for (const p of trail.particles) {
      const left = 1 - p.age / p.life
      const size = p.size * (0.4 + 0.6 * left)
      above.fillStyle = colours[p.tone] ?? ''
      if (p.star) {
        // a soft halo, then the star
        above.globalAlpha = 0.16 * left
        dot(above, p.x, p.y, size * 1.4)
      }
      above.globalAlpha = Math.min(0.9, 1.4 * left)
      if (p.star) star(above, p.x, p.y, size)
      else dot(above, p.x, p.y, size)
    }
    above.globalAlpha = 1
  }

  const halt = (): void => {
    if (!running) return
    running = false
    gsap.ticker.remove(tick)
    energy = 0
    trail.particles = []
    behind.clearRect(0, 0, width, height)
    above.clearRect(0, 0, width, height)
    glow.dataset.state = front.dataset.state = 'idle'
    front.dataset.particles = '0'
  }
  function tick(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs, 50) / 1000
    still += dt
    if (still > HOLD) energy = Math.max(0, energy - dt / FADE)
    const alive = step(trail, dt)
    front.dataset.particles = String(alive)
    drawTrail()
    drawGlow()
    if (alive === 0 && energy === 0) halt()
  }
  const run = (): void => {
    if (running || document.hidden) return
    running = true
    glow.dataset.state = front.dataset.state = 'run'
    gsap.ticker.add(tick)
  }

  /** A mouse, not over a text field (the text cursor is there). */
  const casts = (e: PointerEvent): boolean => e.pointerType === 'mouse' && !(e.target instanceof Element && e.target.closest(FIELD))
  const onMove = (e: PointerEvent): void => {
    if (!casts(e)) {
      known = false
      return
    }
    const fromX = known ? x : e.clientX
    const fromY = known ? y : e.clientY
    x = e.clientX
    y = e.clientY
    known = true
    still = 0
    energy = Math.min(1, energy + 0.2)
    move(trail, fromX, fromY, x, y)
    run()
  }
  const onDown = (e: PointerEvent): void => {
    if (!casts(e) || e.button !== 0) return
    x = e.clientX
    y = e.clientY
    known = true
    still = 0
    burst(trail, x, y)
    run()
  }
  /** the mouse left the window: what is in the air fades, and the next move starts a new path */
  const onOut = (e: PointerEvent): void => {
    if (e.relatedTarget !== null || e.pointerType !== 'mouse') return
    known = false
    still = HOLD
  }
  const onHidden = (): void => {
    if (document.hidden) halt()
  }
  const onResize = (): void => {
    size()
    if (running) {
      drawTrail()
      drawGlow()
    }
  }

  paint()
  size()
  const unTheme = onTheme(paint)
  window.addEventListener('pointermove', onMove, { passive: true })
  window.addEventListener('pointerdown', onDown, { passive: true })
  window.addEventListener('pointerout', onOut, { passive: true })
  window.addEventListener('resize', onResize, { passive: true })
  document.addEventListener('visibilitychange', onHidden)

  return () => {
    halt()
    unTheme()
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerdown', onDown)
    window.removeEventListener('pointerout', onOut)
    window.removeEventListener('resize', onResize)
    document.removeEventListener('visibilitychange', onHidden)
    glow.remove()
    front.remove()
  }
}
