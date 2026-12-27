/**
 * Keeps the frames coming by drawing fewer pixels. Fed the time of every frame, it answers with a new share of the
 * full resolution when that should change. It knows nothing of the screen, so a test can play a slow phone.
 */
export interface Pace {
    /** The new share of full resolution, or null to leave it. */
    frame: (elapsedMs: number) => number | null
}

const WINDOW = 45
/** Below about 48 frames a second. */
const SLOW_MS = 21
const GOOD_MS = 17.5
const STEP = 0.8
/** Three steps down, about a quarter of the pixels. */
export const LEAST = STEP ** 3
/** After this many good windows in a row it tries a step back up. When that was too much, it waits twice as long. */
const PATIENCE = 12
const MOST_PATIENCE = 200
/** Two frame times closer than this are the same: the sharper picture wins. */
const SAME = 0.07
/** Once it has found the best it can do and that is still slow, it looks again when frames get this much slower. */
const WORSE = 1.25
/** Longer than any frame of play: the page was away. A single shorter hitch does not move the median. */
const PAUSE_MS = 1000

export const createPace = (): Pace => {
    let share = 1
    let patience = PATIENCE
    let climbed = false
    let times: number[] = []
    let good = 0
    /** What each step down brought. A screen rounds a frame up to its next beat, so a single step can show nothing. */
    let tried: { share: number; ms: number }[] = []
    /** The frame time it has settled for, when even the least pixels are slow. */
    let settledMs = 0

    const change = (to: number): number => {
        share = to
        good = 0
        return share
    }
    const down = (ms: number): number | null => {
        if (ms < settledMs * WORSE) {
            return null
        }
        settledMs = 0
        tried.push({ share, ms })
        if (share > LEAST * 1.01) {
            patience = climbed ? Math.min(MOST_PATIENCE, patience * 2) : patience
            climbed = false
            return change(Math.max(LEAST, share * STEP))
        }
        // Low power mode holds a phone at 30 frames whatever is drawn. Then it may as well be sharp.
        const quickest = Math.min(...tried.map((one) => one.ms))
        const best = tried.find((one) => one.ms <= quickest * (1 + SAME)) ?? { share, ms }
        tried = []
        settledMs = best.ms
        return best.share === share ? null : change(best.share)
    }

    return {
        frame(elapsedMs) {
            if (elapsedMs > PAUSE_MS || elapsedMs <= 0) {
                return null
            }
            times.push(elapsedMs)
            if (times.length < WINDOW) {
                return null
            }
            const ms = times.toSorted((a, b) => a - b)[Math.floor(WINDOW / 2)] ?? 0
            times = []
            if (ms > SLOW_MS) {
                good = 0
                return down(ms)
            }
            tried = []
            settledMs = 0
            good = ms < GOOD_MS ? good + 1 : 0
            if (good < patience || share >= 1) {
                return null
            }
            climbed = true
            return change(Math.min(1, share / STEP))
        },
    }
}
