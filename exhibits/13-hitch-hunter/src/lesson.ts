import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    workerDecode: () => boolean
    slicedUpload: () => boolean
    warmUp: () => boolean
    /** True once the viewer has opened a flag. */
    inspected: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'The strip is frame time. The coloured part is streaming work.' },
        {
            caption: 'Move decoding from the worker onto the main thread.',
            gate: { hint: 'Tap Worker decode', done: () => !probe.workerDecode() },
        },
        {
            caption: 'Every flag is a frame that went over. Open one.',
            gate: { hint: 'Tap a flag, or the arrows on the card', done: () => probe.inspected() },
        },
        {
            caption: 'Two more causes: whole-chunk uploads, and a cold pipeline.',
            gate: {
                hint: 'Tap Sliced upload or Warm-up',
                done: () => !probe.slicedUpload() || !probe.warmUp(),
            },
        },
        { caption: 'A worker, a budget, a warm-up. Switch them back on.' },
    ]
}
