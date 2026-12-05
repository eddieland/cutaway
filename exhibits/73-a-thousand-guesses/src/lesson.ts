import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    frozen: () => boolean
    averaging: () => boolean
    bounces: () => number
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Each frame adds one guess a pixel. Hold still and they average.' },
        {
            caption: "Step outside: one pixel's last 64 guesses, as paths.",
            gate: { hint: 'Tap Freeze', done: () => probe.frozen() },
        },
        {
            caption: 'Most end in the sky. A few find the sunlit wall.',
            gate: { hint: 'Tap Average', done: () => !probe.averaging() },
        },
        {
            caption: 'Only the last guess is kept: the picture never settles.',
            gate: { hint: 'Average on, Bounces 0', done: () => probe.averaging() && probe.bounces() === 0 },
        },
        { caption: 'No bounces: what the sun cannot reach is black.' },
    ]
}
