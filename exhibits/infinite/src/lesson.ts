import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    observing: () => boolean
    workerGeneration: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Walk anywhere. There is no edge, and nothing is downloaded.' },
        {
            caption: 'Now watch from above. You have seen this before.',
            gate: { hint: 'Tap Observer', done: () => probe.observing() },
        },
        { caption: 'E3.3’s conveyor. Where it fetched, this one generates, in workers.' },
        {
            caption: 'Take the workers away. Generate inside the frame.',
            gate: { hint: 'Tap Workers', done: () => !probe.workerGeneration() },
        },
        { caption: 'Every red flag is a frame that made a chunk.' },
    ]
}
