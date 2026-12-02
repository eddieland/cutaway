import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    /** True once the angle of repose has been lowered from where it started. */
    slumped: () => boolean
    sleeping: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the
 * learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'A steel ball ploughs the sand. Most of the table never moves.' },
        {
            caption: 'Green cells are awake: the only ones checked this tick.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        { caption: 'A cell wakes when its height, or a neighbour’s, changes.' },
        {
            caption: 'Lower the angle of repose and watch the table slump.',
            gate: { hint: 'Drag Angle of repose left', done: () => probe.slumped() },
        },
        {
            caption: 'Now check every cell, every tick. Same sand, far more work.',
            gate: { hint: 'Tap Sleeping sand', done: () => !probe.sleeping() },
        },
    ]
}
