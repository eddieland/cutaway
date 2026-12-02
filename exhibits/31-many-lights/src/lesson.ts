import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    frozen: () => boolean
    clustering: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning loop
 * (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Hundreds of lights, and each pixel asks only a few.' },
        {
            caption: 'The Lens colours each pixel by the lights its cell holds.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        {
            caption: 'Freeze: the view is cut into slices, deeper as they go.',
            gate: { hint: 'Tap Freeze', done: () => probe.frozen() },
        },
        {
            caption: 'One cell for everything: every pixel now asks every light.',
            gate: { hint: 'Tap Clustering', done: () => !probe.clustering() },
        },
        { caption: 'This is three’s own addon, read back and counted.' },
    ]
}
