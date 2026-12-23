import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    examples: () => number
    copiesDrive: () => boolean
    slips: () => boolean
    rounds: () => number
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning loop
 * (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'Drive a lap. A small network writes down everything you do.',
            gate: { hint: 'Finish a lap', done: () => probe.copiesDrive() && probe.examples() > 0 },
        },
        {
            caption: 'A hundred copies of you, each knocked a little off your line.',
            gate: { hint: 'Watch one round', done: () => probe.rounds() >= 1 },
        },
        {
            caption: 'It learned your lap, not your corrections. Show it some slips.',
            gate: { hint: 'Turn “Show it slips” on', done: () => probe.slips() },
        },
        { caption: 'Now it misses your moves by more, and drives better. Why?' },
        { caption: 'Drive again. Wobble on purpose. What do they copy?' },
    ]
}
