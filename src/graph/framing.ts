/**
 * Overview framing of the graph for a tall stage (a phone held upright). The layout is a flat, wide disc: seen
 * from the front it is a low band across the middle of a tall stage, with an empty band above and under it. Seen
 * from well above, from the side where its long axis runs up the screen, it fills the stage; and from a little
 * farther than that view alone needs, it stays on the stage when it is turned. Pure maths with no three.js: GraphScene places the camera with it, tests/graph-ui.test.ts checks it against a real camera.
 */
export type Vec3 = readonly [number, number, number]

export interface Framing {
  /** unit vector from the point looked at to the camera (the camera's up is the world's +Y) */
  dir: Vec3
  /** the point the camera looks at: the middle of what the points cover on screen */
  center: Vec3
  distance: number
  /** how much of the stage the points cover from side to side and from top to bottom, 0..1 */
  width: number
  height: number
}

/** How near the edges of the stage the fitted cloud may come (1 is the edge), and the room (world units) kept around each topic. */
export const MARGIN = 0.88
export const PAD = 6
/** The same for the fit that holds all the way round (fitTurn): only the cloud's long side, lying across, comes this near. */
export const TURN_MARGIN = 0.92

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

/**
 * The camera for one view direction: centred on what the points cover on screen, and as near as it can be with
 * every point (plus `pad` world units around it) inside `margin` of the stage, side to side and top to bottom.
 */
export function fitView(points: readonly Vec3[], direction: Vec3, aspect: number, fovDeg: number, margin = MARGIN, pad = PAD): Framing {
  const dir = unit(direction)
  const right = unit(cross([0, 1, 0], dir))
  const up = cross(dir, right)
  const tanV = Math.tan((fovDeg / 2) * (Math.PI / 180))
  const tanH = tanV * aspect
  const along = (p: Vec3, c: Vec3): Vec3 => {
    const q: Vec3 = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]
    return [dot(q, right), dot(q, up), dot(q, dir)]
  }
  // from the middle of the points' box (the camera turns about the point it looks at, so it stays inside the cloud)
  const mid = (i: 0 | 1 | 2): number => (points.length ? (Math.min(...points.map((p) => p[i])) + Math.max(...points.map((p) => p[i]))) / 2 : 0)
  let center: Vec3 = [mid(0), mid(1), mid(2)]
  let distance = 0
  // the middle of the projected cloud moves a little with the distance (perspective): a few passes settle it
  for (let pass = 0; pass < 4; pass++) {
    let x0 = Infinity
    let x1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    distance = 0
    for (const p of points) {
      const [x, y, z] = along(p, center)
      distance = Math.max(distance, z + (Math.abs(x) + pad) / (tanH * margin), z + (Math.abs(y) + pad) / (tanV * margin))
    }
    for (const p of points) {
      const [x, y, z] = along(p, center)
      const depth = Math.max(1e-6, distance - z)
      x0 = Math.min(x0, (x / depth) * distance)
      x1 = Math.max(x1, (x / depth) * distance)
      y0 = Math.min(y0, (y / depth) * distance)
      y1 = Math.max(y1, (y / depth) * distance)
    }
    const mx = (x0 + x1) / 2
    const my = (y0 + y1) / 2
    center = [center[0] + right[0] * mx + up[0] * my, center[1] + right[1] * mx + up[1] * my, center[2] + right[2] * mx + up[2] * my]
  }
  let sx0 = Infinity
  let sx1 = -Infinity
  let sy0 = Infinity
  let sy1 = -Infinity
  for (const p of points) {
    const [x, y, z] = along(p, center)
    const depth = Math.max(1e-6, distance - z)
    sx0 = Math.min(sx0, x / (depth * tanH))
    sx1 = Math.max(sx1, x / (depth * tanH))
    sy0 = Math.min(sy0, y / (depth * tanV))
    sy1 = Math.max(sy1, y / (depth * tanV))
  }
  return { dir, center, distance, width: (sx1 - sx0) / 2, height: (sy1 - sy0) / 2 }
}

/**
 * The same view from far enough to turn: the camera turns about the point it looks at, on the upright axis (a
 * finger moving sideways, the settle-in turn), and from this distance every point (plus `pad`) stays inside
 * `margin` of the stage all the way round. So a turn is only a turn: the camera never has to move in or out to
 * keep the cloud on a narrow stage. Centred, like fitView, for the direction given.
 */
export function fitTurn(points: readonly Vec3[], direction: Vec3, aspect: number, fovDeg: number, margin = TURN_MARGIN, pad = PAD): Framing {
  const open = fitView(points, direction, aspect, fovDeg, margin, pad)
  if (points.length === 0) return open
  const tanV = Math.tan((fovDeg / 2) * (Math.PI / 180))
  const tanH = tanV * aspect
  const frame = (dir: Vec3): { right: Vec3; up: Vec3 } => {
    const right = unit(cross([0, 1, 0], dir))
    return { right, up: cross(dir, right) }
  }
  /** the points as the camera has them (right, up, toward the camera), looking at `c` along `dir` */
  const seen = (dir: Vec3, c: Vec3): Vec3[] => {
    const { right, up } = frame(dir)
    return points.map((p) => {
      const q: Vec3 = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]
      return [dot(q, right), dot(q, up), dot(q, dir)]
    })
  }
  /** what the points cover on screen from `distance` (-1..1 is the stage) */
  const cover = (c: Vec3, distance: number): { x0: number; x1: number; y0: number; y1: number } => {
    const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }
    for (const [x, y, z] of seen(open.dir, c)) {
      const depth = Math.max(1e-6, distance - z)
      b.x0 = Math.min(b.x0, x / (depth * tanH))
      b.x1 = Math.max(b.x1, x / (depth * tanH))
      b.y0 = Math.min(b.y0, y / (depth * tanV))
      b.y1 = Math.max(b.y1, y / (depth * tanV))
    }
    return b
  }
  /** the nearest the camera can be, looking at `c`, with every point inside the margin from every side */
  const allRound = (c: Vec3): number => {
    let distance = 0
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg * Math.PI) / 180
      const dir: Vec3 = [open.dir[0] * Math.cos(a) + open.dir[2] * Math.sin(a), open.dir[1], open.dir[2] * Math.cos(a) - open.dir[0] * Math.sin(a)]
      for (const [x, y, z] of seen(dir, c)) distance = Math.max(distance, z + (Math.abs(x) + pad) / (tanH * margin), z + (Math.abs(y) + pad) / (tanV * margin))
    }
    return distance
  }
  let center = open.center
  let distance = allRound(center)
  // from farther away the middle of the projected cloud moves a little (perspective): a few passes settle it
  for (let pass = 0; pass < 3; pass++) {
    const b = cover(center, distance)
    const { right, up } = frame(open.dir)
    const mx = ((b.x0 + b.x1) / 2) * distance * tanH
    const my = ((b.y0 + b.y1) / 2) * distance * tanV
    center = [center[0] + right[0] * mx + up[0] * my, center[1] + right[1] * mx + up[1] * my, center[2] + right[2] * mx + up[2] * my]
    distance = allRound(center)
  }
  const b = cover(center, distance)
  return { dir: open.dir, center, distance, width: (b.x1 - b.x0) / 2, height: (b.y1 - b.y0) / 2 }
}

/**
 * The overview for a tall stage. From each height (40 to 70 degrees up) the side is taken from which the points
 * cover the most of the stage (every 15 degrees around: the cloud's long side runs up the stage). Each is then
 * set back far enough to turn all the way round (fitTurn), and the one that still covers the most is the overview.
 */
export function framePortrait(points: readonly Vec3[], aspect: number, fovDeg: number, margin = TURN_MARGIN, pad = PAD): Framing {
  let best: Framing | null = null
  for (const el of [40, 50, 60, 70]) {
    let side: Framing | null = null
    for (let az = 0; az < 360; az += 15) {
      const a = (az * Math.PI) / 180
      const e = (el * Math.PI) / 180
      const f = fitView(points, [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], aspect, fovDeg, margin, pad)
      if (!side || f.width * f.height > side.width * side.height + 1e-9) side = f
    }
    if (!side) continue
    const f = fitTurn(points, side.dir, aspect, fovDeg, margin, pad)
    if (!best || f.width * f.height > best.width * best.height + 1e-9) best = f
  }
  return best ?? fitView(points, [0, 0, 1], aspect, fovDeg, margin, pad)
}
