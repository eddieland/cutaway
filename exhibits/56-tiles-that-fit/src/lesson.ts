import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    contradictions: () => number
    backtracking: () => boolean
    holes: () => number
    random: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning
 * loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'Each tile must fit its neighbours. Open the Lens to see options.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        { caption: 'Red cells could be anything; blue are nearly decided. Fewest goes first.' },
        {
            caption: 'Sometimes a cell runs out of options. Watch for a red cross.',
            gate: { hint: 'Wait, or tap New town', done: () => probe.contradictions() > 0 },
        },
        {
            caption: 'The solver undid its last choices. Switch backtracking off.',
            gate: { hint: 'Backtracking, in the action bar', done: () => !probe.backtracking() },
        },
        {
            caption: 'Now holes stay. Try choosing cells at random instead.',
            gate: { hint: 'Controls, Next cell, at random', done: () => probe.random() },
        },
    ]
}
