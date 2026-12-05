import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    slid: () => boolean
    dug: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning
 * loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'The hill from Caves, with slopes where it had steps.' },
        {
            caption: 'Open the Lens. Each crossed cell holds one vertex.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        { caption: 'Green corners are rock, hollow ones air. The vertex sits between.' },
        {
            caption: 'Stop sliding the vertices. Every one snaps to its cell: blocks.',
            gate: { hint: 'Slide vertices, in the action bar', done: () => !probe.slid() },
        },
        {
            caption: 'Tap the rock to dig. Only the chunks you touch are meshed.',
            gate: { hint: 'Tap the hill', done: () => probe.dug() },
        },
    ]
}
