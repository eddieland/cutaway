import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    blending: () => boolean
    widthMoved: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning
 * loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Desert, grass, forest, swamp, snow: each its own recipe for ground.' },
        {
            caption: 'Open the Lens: two slow fields, warmth and wetness, choose which.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        { caption: 'Hatched bands are borders, where two recipes are mixed.' },
        {
            caption: 'Switch blending off. Borders become cliffs nobody asked for.',
            gate: { hint: 'Blending, in the action bar', done: () => !probe.blending() },
        },
        {
            caption: 'Now widen the blend, and watch the worst seam fall.',
            gate: { hint: 'Controls, Blend width', done: () => probe.widthMoved() },
        },
    ]
}
