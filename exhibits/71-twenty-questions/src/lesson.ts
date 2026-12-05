import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    frozen: () => boolean
    usesTree: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Fifty thousand boxes. Each ray asked fewer than a hundred.' },
        {
            caption: 'The Lens counts the tests each pixel made.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        {
            caption: 'Step outside and follow one ray through the boxes.',
            gate: { hint: 'Tap Freeze', done: () => probe.frozen() },
        },
        {
            caption: 'A missed box rules out everything inside. Now ask them all.',
            gate: { hint: 'Tap Use the tree', done: () => !probe.usesTree() },
        },
        { caption: 'Same picture in the strip. Fifty thousand tests a ray.' },
    ]
}
