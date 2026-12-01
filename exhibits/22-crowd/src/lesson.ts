import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    /** Characters the viewer has tapped. */
    picks: () => number
    lensOn: () => boolean
    baked: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the
 * learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Thousands of skeletons, each on its own clip and its own beat.' },
        {
            caption: 'Pick one out.',
            gate: { hint: 'Tap a skeleton', done: () => probe.picks() > 0 },
        },
        { caption: 'Its pose is one column of that wall, which is a texture.' },
        {
            caption: 'Each vertex reads its own bone from the column.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        {
            caption: 'Now animate them the ordinary way: a skeleton each.',
            gate: { hint: 'Tap Baked poses', done: () => !probe.baked() },
        },
    ]
}
