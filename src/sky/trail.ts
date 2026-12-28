/**
 * The wand's trail: a small capped pool of stars and dust. Plain numbers (CSS px and seconds), no DOM, so it can
 * be tested on its own; pointerFx.ts draws it.
 */
export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  /** seconds lived, and the seconds it lives */
  age: number
  life: number
  /** arm of a star, radius of a dust mote, px */
  size: number
  star: boolean
  /** which of the trail's colours */
  tone: number
}

/** The most particles alive at once; the oldest makes room. */
export const MAX_PARTICLES = 64
/** Every particle is gone within this (s). */
export const MAX_LIFE = 0.9
/** One particle for this much mouse travel (px), and the most one move can add. */
export const SPAWN_EVERY = 10
export const SPAWN_PER_MOVE = 5
export const BURST = 14

export interface Trail {
  particles: Particle[]
  /** travel not yet turned into a particle (px) */
  carry: number
  /** particles ever made: drives which are stars and which colour */
  made: number
}

export const newTrail = (): Trail => ({ particles: [], carry: 0, made: 0 })

function add(trail: Trail, x: number, y: number, vx: number, vy: number, next: () => number): void {
  const n = trail.made++
  const star = n % 2 === 0
  if (trail.particles.length >= MAX_PARTICLES) trail.particles.shift()
  trail.particles.push({
    x,
    y,
    vx,
    vy,
    age: 0,
    life: MAX_LIFE * (0.6 + next() * 0.4),
    size: star ? 4.5 + next() * 3 : 1.4 + next(),
    star,
    tone: n % 3,
  })
}

/** The mouse moved from (fromX, fromY) to (x, y): drop particles along the way. */
export function move(trail: Trail, fromX: number, fromY: number, x: number, y: number, next: () => number = Math.random): void {
  trail.carry += Math.hypot(x - fromX, y - fromY)
  const count = Math.min(SPAWN_PER_MOVE, Math.floor(trail.carry / SPAWN_EVERY))
  if (count === 0) return
  trail.carry = count === SPAWN_PER_MOVE ? 0 : trail.carry - count * SPAWN_EVERY
  for (let i = 1; i <= count; i++) {
    const t = i / count
    add(trail, fromX + (x - fromX) * t + (next() - 0.5) * 8, fromY + (y - fromY) * t + (next() - 0.5) * 8, (next() - 0.5) * 30, 10 + next() * 30, next)
  }
}

/** A click: a small ring flying outward. */
export function burst(trail: Trail, x: number, y: number, next: () => number = Math.random): void {
  for (let i = 0; i < BURST; i++) {
    const angle = (i / BURST) * Math.PI * 2 + next() * 0.4
    const speed = 50 + next() * 80
    add(trail, x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, next)
  }
}

/** Ages and drifts them by `dt` seconds; drops the ones whose time is over. Returns how many are left. */
export function step(trail: Trail, dt: number): number {
  const drag = Math.max(0, 1 - dt * 2.5)
  for (const p of trail.particles) {
    p.age += dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.vx *= drag
    p.vy = p.vy * drag + 24 * dt
  }
  trail.particles = trail.particles.filter((p) => p.age < p.life)
  return trail.particles.length
}
