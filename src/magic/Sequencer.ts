/**
 * Runs one activity's steps in order on the character's frame clock: play a clip to its end (minus the
 * crossfade lead, so the next clip blends in before the pose freezes), hold a loop, wait, or call a function.
 * Cancelling (a more important activity took over) stops it at once; the next activity's crossfade hides the cut.
 */
import type { CharacterAnimationController, PlayOptions } from './CharacterAnimationController.ts'

export type Step =
  | { clip: string; opts?: PlayOptions; /** loops: seconds to hold (default: forever) */ hold?: number; until?: () => boolean }
  | { wait: number }
  | { call: () => void }

export class Sequencer {
  private steps: Step[] = []
  private index = -1
  private elapsed = 0
  private onDone: (() => void) | null = null
  private readonly anim: CharacterAnimationController

  constructor(anim: CharacterAnimationController) {
    this.anim = anim
  }

  get running(): boolean {
    return this.index >= 0
  }

  /** A step is playing and another one follows it (not yet on its last step). */
  get midway(): boolean {
    return this.index >= 0 && this.index < this.steps.length - 1
  }

  run(steps: Step[], onDone?: () => void): void {
    this.steps = steps
    this.index = -1
    this.onDone = onDone ?? null
    this.advance()
  }

  cancel(): void {
    this.steps = []
    this.index = -1
    this.onDone = null
  }

  private advance(): void {
    for (;;) {
      this.index++
      this.elapsed = 0
      const step = this.steps[this.index]
      if (!step) {
        const done = this.onDone
        this.cancel()
        done?.()
        return
      }
      if ('call' in step) {
        step.call()
        // the call may have started another sequence
        if (this.steps[this.index] !== step) return
        continue
      }
      if ('clip' in step) {
        if (!this.anim.has(step.clip)) continue
        this.anim.play(step.clip, step.opts)
      }
      return
    }
  }

  update(dt: number): void {
    const step = this.steps[this.index]
    if (!step) return
    this.elapsed += dt
    if ('wait' in step) {
      if (this.elapsed >= step.wait) this.advance()
      return
    }
    if ('clip' in step) {
      if (step.until?.()) {
        this.advance()
        return
      }
      if (step.opts?.loop) {
        if (step.hold !== undefined && this.elapsed >= step.hold) this.advance()
        return
      }
      // the next step's crossfade starts this long before the clip ends
      const lead = step.hold ?? 0.25
      if (this.anim.nearEnd(lead)) this.advance()
    }
  }
}
