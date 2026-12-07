/**
 * The magic sounds (owner, 2026-12-07): a chime for the intro's cast, a cork pop with a glitter for a potion, a
 * soft whoosh with an icy crackle for Frosty's breath, a small "achoo" for his sneeze. Main chunk, no three.js, no
 * audio file: every sound is made here with the Web Audio API, so there is nothing to download and nothing to
 * license.
 *
 * Rules:
 * - Sound is on by default. The speaker button (src/components/SoundToggle.tsx) mutes it, and the choice is kept
 *   in localStorage (every access wrapped: private windows and blocked storage throw).
 * - Nothing exists before the visitor's first real click, tap or key press: the AudioContext is made in that
 *   gesture, and play() does nothing until it has happened. A scripted event (isTrusted false) is no gesture, and
 *   neither is a scroll, a pointer move or a focus (round 6, A1).
 * - play() does nothing when muted or while the tab is hidden. A sound that is playing stops at once (a 30 ms
 *   fade, then its sources stop) when the visitor mutes, when the tab is hidden, and when the same sound is
 *   played again: there is never more than one voice of a sound (round 6, A2). A voice that fades is still a
 *   voice: the same sound played again starts only when the old voice has left the graph, about 50 ms later, so
 *   the two never sound together (round 7).
 * - Every node of a sound is taken out of the graph when it has ended (round 6, A3).
 * - Reduced motion does not mute: these are answers to a click, not motion, and the speaker button is their
 *   control. (Under reduced motion there is no intro and no 3D Frosty, so only the potion's pop can be heard.)
 * - Short: each sound ends within 1.5 s, nothing loops, there is no music. The master level is 0.36 (the owner
 *   found 0.2 a bit soft, 2026-12-07: about +5 dB), behind a limiter, so two sounds at once never clip.
 *
 * The graph: source > (filter) > its own gain > the voice's gain > master gain > limiter > speakers.
 */
import { useSyncExternalStore } from 'react'

export type SoundName = 'cast' | 'potion' | 'breath' | 'sneeze'

export const SOUND_KEY = 'magic:sound'
/** every sound goes through this gain */
export const MASTER = 0.36
/**
 * The limiter between the master gain and the speakers (a DynamicsCompressorNode): nothing above -6 dB gets
 * through unsquashed, with a fast attack. Below the threshold it changes nothing but the level, see VOICE.
 */
export const LIMITER = { threshold: -6, knee: 0, ratio: 20, attack: 0.003, release: 0.1 } as const
/**
 * A DynamicsCompressorNode adds a fixed make-up gain of its own (Web Audio: the 0.6 power of the inverse of what
 * its curve makes of a full-scale signal; about +3.4 dB with LIMITER). Each voice is turned down by exactly that,
 * so a sound leaves at the level it was written at times MASTER, and the louder level is the +5 dB that was asked.
 */
const fullScale = LIMITER.threshold - LIMITER.threshold / LIMITER.ratio
export const VOICE = 10 ** ((fullScale * 0.6) / 20)
/** a sound asked for while the context is still starting is played if it starts within this time (s) */
const FRESH_S = 0.5
/** a voice that must stop fades for this long (s), then its sources stop: no click, and no tail */
const FADE_S = 0.03

/** One playing sound: its own gain, and each of its sources with the nodes behind it. */
interface Voice {
  name: SoundName
  bus: GainNode
  chains: Map<AudioScheduledSourceNode, AudioNode[]>
  /** told to stop: it fades out and is then cleared. Until it has left the graph it is still a voice of its sound */
  stopped: boolean
}

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noise: AudioBuffer | null = null
/** the visitor has clicked, tapped or pressed a key */
let gesture = false
let muted = false
let loaded = false
const listeners = new Set<() => void>()
const voices = new Set<Voice>()
/** sounds asked for again while their last voice fades out: each starts when that voice has left the graph */
const waiting = new Set<SoundName>()
/** nodes of sounds that are connected right now (each voice's gain, its sources, filters and gains) */
let tracked = 0

/** Test seam (read through window.__sound behind ?debug=magic): what was played, by name. */
export const soundLog: Record<SoundName, number> = { cast: 0, potion: 0, breath: 0, sneeze: 0 }

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) === 'off'
  } catch {
    return false
  }
}

/** The stored choice, read once in the browser (never during the server render: the page is served unmuted). */
function load(): void {
  if (loaded || typeof window === 'undefined') return
  loaded = true
  muted = readMuted()
}

export function isMuted(): boolean {
  return muted
}

export function setMuted(next: boolean): void {
  load()
  muted = next
  if (next) stopAll()
  try {
    if (next) window.localStorage.setItem(SOUND_KEY, 'off')
    else window.localStorage.removeItem(SOUND_KEY)
  } catch {
    // storage blocked: the choice holds for this page only
  }
  for (const fn of listeners) fn()
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  // the stored choice is read after hydration, so the first render matches the server's (unmuted); React looks at
  // the snapshot again once it has subscribed
  load()
  return () => {
    listeners.delete(fn)
  }
}

/** Live muted state for components. */
export function useMuted(): boolean {
  return useSyncExternalStore(subscribe, isMuted, () => false)
}

/**
 * The events that are a gesture of the visitor (the ones a browser counts as user activation): the release of a
 * press or a touch, a click, a key going down. Not pointerdown (a touch that starts a scroll begins with one),
 * and never a scroll, a move or a focus.
 */
const UNLOCK = ['pointerup', 'touchend', 'click', 'keydown'] as const

/**
 * The first gesture: the context is made (and started) inside it. Later gestures start it if it still waits.
 * Only a real one counts: an event a script dispatched is not trusted, and where the browser says whether the
 * visitor has just acted (navigator.userActivation) it must agree (the Escape key, for one, is no activation).
 */
function unlock(event: Event): void {
  if (!event.isTrusted) return
  const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation
  if (activation && !activation.isActive) return
  gesture = true
  if (!ctx) {
    const Ctor = window.AudioContext as typeof AudioContext | undefined
    if (!Ctor) return
    try {
      ctx = new Ctor()
      master = ctx.createGain()
      master.gain.value = MASTER
      const limiter = ctx.createDynamicsCompressor()
      limiter.threshold.value = LIMITER.threshold
      limiter.knee.value = LIMITER.knee
      limiter.ratio.value = LIMITER.ratio
      limiter.attack.value = LIMITER.attack
      limiter.release.value = LIMITER.release
      master.connect(limiter)
      limiter.connect(ctx.destination)
    } catch {
      ctx = null
      master = null
      return
    }
  }
  if (ctx.state === 'running') {
    for (const type of UNLOCK) window.removeEventListener(type, unlock, true)
    return
  }
  void ctx.resume().catch(() => undefined)
}

/** One source of a voice has ended (or its voice was cleared): its nodes leave the graph, and with the last one the voice. */
function drop(voice: Voice, source: AudioScheduledSourceNode): void {
  const chain = voice.chains.get(source)
  if (!chain) return
  voice.chains.delete(source)
  for (const node of chain) node.disconnect()
  tracked -= chain.length
  if (voice.chains.size > 0) return
  voice.bus.disconnect()
  tracked--
  voices.delete(voice)
  // the same sound was asked for again while this voice faded: now that it is out of the graph, that one starts
  if (waiting.delete(voice.name)) begin(voice.name)
}

/** Ends a voice now: a short fade to nothing, then every source stops (also the ones that were still to start). */
function stop(voice: Voice): void {
  if (voice.stopped || !ctx) return
  voice.stopped = true
  const now = ctx.currentTime
  const gain = voice.bus.gain
  gain.cancelScheduledValues(now)
  gain.setValueAtTime(gain.value, now)
  gain.linearRampToValueAtTime(0, now + FADE_S)
  for (const source of voice.chains.keys()) {
    try {
      source.stop(now + FADE_S + 0.01)
    } catch {
      // a source that cannot be stopped is cleared below all the same
    }
  }
  // 'ended' takes each source out; this clears whatever did not report (a source stopped before it ever started)
  setTimeout(() => {
    for (const source of [...voice.chains.keys()]) drop(voice, source)
  }, (FADE_S + 0.02) * 1000)
}

/** Stops every voice (or those of one sound). A sound that waited for its turn no longer does. */
function stopAll(name?: SoundName): void {
  if (name) waiting.delete(name)
  else waiting.clear()
  for (const voice of voices) if (!name || voice.name === name) stop(voice)
}

/** Voices in the graph now, by name. One that fades out is still connected and still heard: it counts. */
function sounding(): Record<SoundName, number> {
  const out: Record<SoundName, number> = { cast: 0, potion: 0, breath: 0, sneeze: 0 }
  for (const voice of voices) out[voice.name]++
  return out
}

/** Makes a voice of a sound and starts it. Not when muted or hidden in the meantime (a sound that waited its turn). */
function begin(name: SoundName): void {
  if (muted || document.hidden || !ctx || !master) return
  const bus = ctx.createGain()
  bus.gain.value = VOICE
  bus.connect(master)
  tracked++
  const voice: Voice = { name, bus, chains: new Map(), stopped: false }
  voices.add(voice)
  SOUNDS[name](ctx, voice, ctx.currentTime + 0.01)
}

if (typeof window !== 'undefined') {
  for (const type of UNLOCK) window.addEventListener(type, unlock, { capture: true, passive: true })
  // a tab that goes to the background is silent at once
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAll()
  })
  if (new URLSearchParams(window.location.search).get('debug') === 'magic') {
    Object.defineProperty(window, '__sound', {
      configurable: true,
      get: () => {
        load()
        return { context: ctx !== null, state: ctx?.state ?? 'none', gesture, muted, played: { ...soundLog }, voices: sounding(), nodes: tracked }
      },
    })
  }
}

/** Plays a sound now. Nothing happens when muted, in a hidden tab, or before the visitor's first gesture. */
export function play(name: SoundName): void {
  if (typeof window === 'undefined') return
  load()
  if (muted || !gesture || document.hidden || !ctx || !master) return
  const audio = ctx
  const start = (): void => {
    soundLog[name]++
    // the same sound again: the voice that still plays fades out first (30 ms), and this one starts when that
    // voice is out of the graph (drop), so there is one voice of a sound at the most, a fading one counted
    if ([...voices].some((voice) => voice.name === name)) {
      stopAll(name)
      waiting.add(name)
      return
    }
    begin(name)
  }
  if (audio.state === 'running') {
    start()
    return
  }
  // a tap: the context starts with the finger's release, a moment after the press that asked for the sound
  const asked = performance.now()
  void audio
    .resume()
    .then(() => {
      if (!muted && !document.hidden && performance.now() - asked < FRESH_S * 1000) start()
    })
    .catch(() => undefined)
}

// ---------------------------------------------------------------- the sounds

type Make = (audio: AudioContext, out: Voice, at: number) => void

/** Wires one source through its nodes into the voice, and takes them all out again when the source has ended. */
function wire(voice: Voice, source: AudioScheduledSourceNode, rest: AudioNode[]): void {
  const chain: AudioNode[] = [source, ...rest]
  chain.forEach((node, i) => node.connect(chain[i + 1] ?? voice.bus))
  tracked += chain.length
  voice.chains.set(source, chain)
  source.addEventListener('ended', () => {
    drop(voice, source)
  })
}

/** One note: an oscillator with a fast attack and an exponential fall. */
function tone(audio: AudioContext, out: Voice, at: number, o: { type?: OscillatorType; from: number; to?: number; glide?: number; level: number; attack?: number; length: number; detune?: number }): void {
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.from, at)
  if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(o.to, at + (o.glide ?? o.length))
  if (o.detune) osc.detune.value = o.detune
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(o.level, at + (o.attack ?? 0.008))
  gain.gain.exponentialRampToValueAtTime(0.0001, at + o.length)
  wire(out, osc, [gain])
  osc.start(at)
  osc.stop(at + o.length + 0.02)
}

/** White noise, made once (1.5 s). */
function noiseBuffer(audio: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === audio.sampleRate) return noise
  const buffer = audio.createBuffer(1, Math.round(audio.sampleRate * 1.5), audio.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  noise = buffer
  return buffer
}

/** A stretch of filtered noise with its own level curve. */
function hiss(audio: AudioContext, out: Voice, at: number, o: { type: BiquadFilterType; from: number; to?: number; q: number; level: number; attack: number; length: number }): void {
  const src = audio.createBufferSource()
  const filter = audio.createBiquadFilter()
  const gain = audio.createGain()
  src.buffer = noiseBuffer(audio)
  filter.type = o.type
  filter.Q.value = o.q
  filter.frequency.setValueAtTime(o.from, at)
  if (o.to !== undefined) filter.frequency.exponentialRampToValueAtTime(o.to, at + o.length)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(o.level, at + o.attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + o.length)
  wire(out, src, [filter, gain])
  src.start(at, Math.random() * 0.4)
  src.stop(at + o.length + 0.02)
}

const SOUNDS: Record<SoundName, Make> = {
  /** A shimmering chime (a bright chord, each note twice and a little apart in pitch) under a rising sparkle. 1.3 s. */
  cast: (audio, out, at) => {
    for (const [i, hz] of [1318.5, 1661.2, 1975.5].entries()) {
      tone(audio, out, at + i * 0.045, { from: hz, level: 0.26, length: 1.1, detune: -7 })
      tone(audio, out, at + i * 0.045, { from: hz, level: 0.2, length: 1.1, detune: 7 })
      tone(audio, out, at + i * 0.045, { from: hz * 2.01, level: 0.07, length: 0.5 })
    }
    for (const [i, hz] of [2093, 2637, 3136, 3951, 4699, 5274].entries()) tone(audio, out, at + 0.2 + i * 0.075, { type: 'triangle', from: hz, level: 0.1, length: 0.3 })
  },
  /** A cork pop (a short falling thump with a puff of air), then a little glitter. 0.7 s. */
  potion: (audio, out, at) => {
    tone(audio, out, at, { from: 620, to: 170, glide: 0.07, level: 0.9, attack: 0.004, length: 0.13 })
    hiss(audio, out, at, { type: 'bandpass', from: 1800, q: 0.9, level: 0.35, attack: 0.004, length: 0.06 })
    for (let i = 0; i < 6; i++) tone(audio, out, at + 0.1 + i * 0.07 + Math.random() * 0.03, { from: 2600 + Math.random() * 3200, level: 0.09, length: 0.22 })
  },
  /** A soft whoosh that brightens as it goes, with thin icy crackles and a faint high shimmer. 1.15 s. */
  breath: (audio, out, at) => {
    hiss(audio, out, at, { type: 'bandpass', from: 500, to: 2600, q: 0.7, level: 0.55, attack: 0.18, length: 1.0 })
    hiss(audio, out, at + 0.05, { type: 'highpass', from: 5200, q: 0.5, level: 0.12, attack: 0.25, length: 0.9 })
    for (let i = 0; i < 16; i++) hiss(audio, out, at + 0.12 + Math.random() * 0.8, { type: 'highpass', from: 6000 + Math.random() * 3000, q: 1, level: 0.22, attack: 0.002, length: 0.02 + Math.random() * 0.025 })
    tone(audio, out, at + 0.15, { from: 3520, to: 4186, level: 0.035, attack: 0.2, length: 0.9 })
  },
  /**
   * A soft "achoo" with a sparkle (owner, 2026-12-07: the nose tap keeps its sneeze, and the sneeze is heard): a
   * short breath in that rises ("ah"), then the sneeze itself 0.2 s later, a quick puff of air that falls with a
   * small falling note under it ("choo"), and four tiny pings. 0.75 s.
   */
  sneeze: (audio, out, at) => {
    hiss(audio, out, at, { type: 'bandpass', from: 700, to: 1900, q: 1.1, level: 0.2, attack: 0.12, length: 0.19 })
    hiss(audio, out, at + 0.2, { type: 'bandpass', from: 3400, to: 1100, q: 0.8, level: 0.6, attack: 0.006, length: 0.2 })
    tone(audio, out, at + 0.2, { type: 'triangle', from: 940, to: 520, glide: 0.11, level: 0.22, attack: 0.006, length: 0.15 })
    for (let i = 0; i < 4; i++) tone(audio, out, at + 0.3 + i * 0.08 + Math.random() * 0.03, { from: 2900 + Math.random() * 2600, level: 0.08, length: 0.2 })
  },
}
