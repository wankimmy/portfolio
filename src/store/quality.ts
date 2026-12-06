/**
 * Rendering quality for the persistent WebGL canvas (src/three/). Read by every 3D feature (graph now,
 * wizard and dragon later) so they scale together.
 *
 * - tier: high | medium | low, first guessed from device memory, CPU cores and viewport width, then
 *   lowered by the FPS probe when rendering stays slow. It never goes back up within a visit.
 * - dpr: device pixel ratio cap for the canvas, from the tier.
 * - canvas: lifecycle of the lazy canvas chunk (see src/three/CanvasHost.tsx).
 */
import { create } from 'zustand'

export type Tier = 'high' | 'medium' | 'low'
export type CanvasStatus = 'idle' | 'loading' | 'ready' | 'unavailable' | 'error'

export interface DeviceSignals {
  /** navigator.deviceMemory in GB (Chromium only) */
  memory?: number
  /** navigator.hardwareConcurrency */
  cores?: number
  /** window.innerWidth in CSS px */
  width: number
}

export function initialTier({ memory, cores, width }: DeviceSignals): Tier {
  if ((memory !== undefined && memory <= 2) || (cores !== undefined && cores <= 2)) return 'low'
  if ((memory !== undefined && memory <= 4) || (cores !== undefined && cores <= 4) || width < 768) return 'medium'
  return 'high'
}

const DPR_CAP: Record<Tier, number> = { high: 2, medium: 1.5, low: 1 }
export const dprFor = (tier: Tier, deviceRatio: number): number => Math.max(1, Math.min(deviceRatio, DPR_CAP[tier]))

export const lowerTier = (tier: Tier): Tier => (tier === 'high' ? 'medium' : 'low')

/**
 * Average FPS over continuous rendering. Rendering is on demand, so a gap longer than 250 ms means the
 * canvas went idle: the window restarts. A verdict needs `window` continuous frames.
 */
export class FpsProbe {
  private frames = 0
  private time = 0
  private readonly window: number
  private readonly minFps: number
  constructor(window = 90, minFps = 40) {
    this.window = window
    this.minFps = minFps
  }

  /** Feed one frame delta in ms. Returns 'slow' once a full window averaged under minFps, else null. */
  feed(deltaMs: number): 'slow' | 'ok' | null {
    if (deltaMs > 250 || deltaMs <= 0) {
      this.frames = 0
      this.time = 0
      return null
    }
    this.frames++
    this.time += deltaMs
    if (this.frames < this.window) return null
    const fps = (this.frames * 1000) / this.time
    this.frames = 0
    this.time = 0
    return fps < this.minFps ? 'slow' : 'ok'
  }
}

interface QualityState {
  tier: Tier
  canvas: CanvasStatus
  /** a feature (the graph) asked for the canvas before the idle loader ran */
  wanted: boolean
  setTier: (tier: Tier) => void
  degrade: () => void
  setCanvas: (status: CanvasStatus) => void
  want: () => void
}

const signals = (): DeviceSignals => {
  if (typeof window === 'undefined') return { width: 1440 }
  const nav = navigator as Navigator & { deviceMemory?: number }
  return { memory: nav.deviceMemory, cores: nav.hardwareConcurrency, width: window.innerWidth }
}

export const useQuality = create<QualityState>()((set, get) => ({
  tier: initialTier(signals()),
  canvas: 'idle',
  wanted: false,
  setTier: (tier) => {
    set({ tier })
  },
  degrade: () => {
    const tier = lowerTier(get().tier)
    if (tier !== get().tier) set({ tier })
  },
  setCanvas: (canvas) => {
    set({ canvas })
  },
  want: () => {
    if (!get().wanted) set({ wanted: true })
  },
}))
