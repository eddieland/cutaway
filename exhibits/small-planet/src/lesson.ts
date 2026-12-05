import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    unfolded: () => boolean
    lensOn: () => boolean
    even: () => boolean
    cube: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning
 * loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'A small planet. Its towns stand upright all the way round.' },
        {
            caption: 'Unfold it: a cube, then a cross of six squares.',
            gate: { hint: 'Tap Unfold twice', done: () => probe.unfolded() },
        },
        {
            caption: 'Open the Lens. Pale cells are large; red cells are small.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        {
            caption: 'Switch Even cells off. The corners shrink: five to one.',
            gate: { hint: 'Controls, Even cells', done: () => !probe.even() },
        },
        {
            caption: 'Now wrap a flat map instead. Find the seam and the poles.',
            gate: { hint: 'Cube faces, in the action bar', done: () => !probe.cube() },
        },
    ]
}
