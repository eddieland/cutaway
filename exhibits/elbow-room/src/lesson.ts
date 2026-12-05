import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    spacing: () => boolean
    ranked: () => boolean
    passesMoved: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning
 * loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'A park with no two things closer than the radius.' },
        {
            caption: 'Open the Lens: every cell proposed one point. The outranked ones lost.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        {
            caption: 'More passes let losers try again. Watch the gaps fill.',
            gate: { hint: 'Controls, Passes', done: () => probe.passesMoved() },
        },
        {
            caption: 'Switch spacing off: a plain threshold. Clumps and bare patches.',
            gate: { hint: 'Keep their distance, in the action bar', done: () => !probe.spacing() },
        },
        {
            caption: 'Darts in arrival order keep their distance, and move the park.',
            gate: { hint: 'Controls, Ranked by hash, off', done: () => !probe.ranked() },
        },
    ]
}
