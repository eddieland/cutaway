import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    keysInOrder: () => boolean
    locksOnBridges: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning
 * loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'Three locked doors, three keys. The explorer always gets through.',
        },
        {
            caption: 'Open the Lens: rooms are ringed by the doors before them.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        {
            caption: 'Each key lies inside the rings of the door before it.',
        },
        {
            caption: 'Switch Keys in order off, then tap for new dungeons.',
            gate: { hint: 'Keys in order, in the action bar', done: () => !probe.keysInOrder() },
        },
        {
            caption: 'Locks on bridges off, in Controls: the explorer walks round them.',
            gate: { hint: 'Controls, Locks on bridges', done: () => !probe.locksOnBridges() },
        },
    ]
}
