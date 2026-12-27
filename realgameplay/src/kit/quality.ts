// Steps the picture down when frames run slow, and does not raise it again when they get quicker: a
// phone that is hot stays hot, and a game that keeps changing its mind looks worse than one that is
// a little soft. The exception: when a softer picture was no quicker at all, it was not the drawing
// that took the time (a browser saving power draws 30 frames a second, however easy they are), so
// the best picture that was as quick comes back.

export interface Quality {
  /** Device pixels a CSS pixel, at most. */
  pixels: number
  shadow: number
}
export const STEPS: readonly Quality[] = [
  { pixels: 2, shadow: 2048 },
  { pixels: 1.6, shadow: 1024 },
  { pixels: 1.25, shadow: 1024 },
  { pixels: 1, shadow: 512 },
]

export class Governor {
  step: number
  private seen: number[] = []
  private wait = 40
  /** Milliseconds a frame may take. */
  private limit = 21
  /** What a frame took at each step tried. */
  private readonly took: (number | undefined)[] = []

  constructor(step = 0) {
    this.step = step
  }

  /** A new stage: its first frames say nothing. */
  rest(): void {
    this.seen = []
    this.wait = 40
  }

  /** Tell it how long a frame took, in milliseconds. True when the quality just changed. */
  frame(ms: number): boolean {
    // Not a slow frame but a stall: a tab coming back, a shader compiling.
    if (ms > 400) return false
    if (this.wait > 0) {
      this.wait--
      return false
    }
    this.seen.push(ms)
    if (this.seen.length < 50) return false
    const middle = this.seen.sort((a, b) => a - b)[25]!
    this.seen = []
    if (middle < this.limit) {
      // Quick enough. What the other steps took belongs to a scene that is over: do not compare with it.
      this.took.length = 0
      return false
    }
    const was = this.step
    this.took[was] = middle
    if (was < STEPS.length - 1) this.step += middle > 40 && was < STEPS.length - 2 ? 2 : 1
    else {
      // Nothing left to give up. Keep only what helped, and call this pace normal from now on.
      this.step = this.took.findIndex((t) => t !== undefined && t < middle * 1.1)
      this.limit = middle * 1.25
      this.took.length = 0
    }
    this.wait = 30
    return this.step !== was
  }
}
