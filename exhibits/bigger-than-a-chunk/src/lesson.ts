import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    observing: () => boolean
    asking: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Chunks are made one at a time. The viaducts are five long.' },
        {
            caption: 'Watch from above: each new chunk asks nine regions.',
            gate: { hint: 'Tap Observer', done: () => probe.observing() },
        },
        { caption: 'A structure answers every chunk its box touches, the same way.' },
        {
            caption: 'Now let each chunk build only what starts inside it.',
            gate: { hint: 'Tap Ask regions', done: () => !probe.asking() },
        },
        { caption: 'Cut at every edge. No chunk can finish for its neighbor.' },
    ]
}
