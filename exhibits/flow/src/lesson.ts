import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    /** Walls the viewer has built or cleared by tapping. */
    taps: () => number
    lensOn: () => boolean
    usingField: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the
 * learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Thousands of agents, one gate. Nobody is searching for a path.' },
        {
            caption: 'Drop a wall in their way.',
            gate: { hint: 'Tap the ground', done: () => probe.taps() > 0 },
        },
        {
            caption: 'One map answers for everyone: a distance and an arrow per cell.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        { caption: 'A new wall re-solves the map once: a ripple from the gate.' },
        {
            caption: 'Now make every agent search for itself.',
            gate: { hint: 'Tap Flow field', done: () => !probe.usingField() },
        },
    ]
}
