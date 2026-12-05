import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the game to open its gates. */
export interface LessonProbe {
    towers: () => number
    lensOn: () => boolean
    blocking: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the
 * learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'They walk straight for the gate. Twenty-three steps.' },
        {
            caption: 'A tower is also a wall. Build some in their way.',
            gate: { hint: 'Tap the ground', done: () => probe.towers() >= 3 },
        },
        { caption: 'The path bent. A longer walk is longer under fire.' },
        {
            caption: 'See the path they will take.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        {
            caption: 'Now let them walk through your towers.',
            gate: { hint: 'Tap Towers block', done: () => !probe.blocking() },
        },
    ]
}
