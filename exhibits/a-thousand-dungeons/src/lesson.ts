import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    sorted: () => boolean
    loopsMoved: () => boolean
    test: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning
 * loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'A thousand dungeons from one generator. Tap Sort.',
            gate: { hint: 'Tap Sort', done: () => probe.sorted() },
        },
        {
            caption: 'Dead ends across, farthest room up. Odd ones sit at the edges.',
        },
        {
            caption: 'Drag Loop chance, in Controls: the whole cloud moves.',
            gate: { hint: 'Controls, Loop chance', done: () => probe.loopsMoved() },
        },
        {
            caption: 'Switch Test off: the levels that are too short stay.',
            gate: { hint: 'Test, in the action bar', done: () => !probe.test() },
        },
        {
            caption: 'Test on: each is made again until one passes.',
            gate: { hint: 'Test, in the action bar', done: () => probe.test() },
        },
    ]
}
