import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    occlusion: () => boolean
    twoPhase: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the
 * learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Most of the city is in view. Almost none of it is visible.' },
        {
            caption: 'The Lens sees through walls: orange is hidden, and never drawn.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        { caption: 'The panel is the depth image, shrunk: one read tests a whole box.' },
        {
            caption: 'Now test against last frame, and watch it whip round.',
            gate: { hint: 'Tap Two-phase', done: () => !probe.twoPhase() },
        },
        {
            caption: 'Turn occlusion off: everything in view is drawn again.',
            gate: { hint: 'Tap Occlusion', done: () => !probe.occlusion() },
        },
    ]
}
