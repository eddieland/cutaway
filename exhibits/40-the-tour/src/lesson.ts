import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    paused: () => boolean
    lensOn: () => boolean
    /** How many of the systems' switches are off. */
    broken: () => number
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Every system from the gallery, running at once in one city.' },
        {
            caption: 'Pause anywhere. The flight stops; the instruments stay.',
            gate: { hint: 'Tap Tour to pause', done: () => probe.paused() },
        },
        {
            caption: 'Under the Lens: hidden walkers in orange, tiles by level.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        {
            caption: 'Break any one system. The others carry on without it.',
            gate: { hint: 'Switch one system off', done: () => probe.broken() > 0 },
        },
        { caption: 'Each chapter links to the exhibit that taught its system.' },
    ]
}
