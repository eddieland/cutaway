// Where a gate's number hangs, so that both rows a player has to think about can be read at once, over
// the row in front and over Milo's hair. Heights in metres; `near` is how far ahead of the crowd it is.

/** The running camera: how high, and how far behind the crowd. */
export const EYE = 4.5, BACK = 7.2
/** The top of a gate's bar, half a number with its ink, and the top of the eyes on the bar. */
export const TALL = 2.15, HALF = 0.6, EYES = TALL + 0.54
/** A row that is not the next one holds its numbers up over the bar, with the eyes on top of them. */
export const UP = 2.85
const LOW = 1.12

/** The lowest a thing can hang and still be seen over Milo, if he is right in front of it: over his curl
 *  too, and his jumping about, unless it is so near that it would hide the row behind it. */
export const clear = (near: number): number => EYE - 0.245 * (Math.max(0, near) + BACK) + 0.42 * Math.min(1, Math.max(0, near - 1.2) / 4)
/** How big: a near one is no bigger in the picture than it was further off, or it hides the next. */
export const scale = (near: number): number => Math.min(1, (Math.max(0, near) + BACK) / 13)
/** The middle of the number: in the gate, unless there is another row in front, or Milo. */
export const hang = (near: number, next: boolean, behindMilo: boolean): number =>
  !next ? UP : behindMilo ? Math.max(LOW, clear(near) + HALF * scale(near)) : LOW
