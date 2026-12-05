import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    /** The finest level held by any photograph. */
    sharpest: () => number
    lensOn: () => boolean
    budgetMb: () => number
    streaming: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning
 * loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'Every photograph starts blurry: only its smallest levels have arrived.',
            gate: { hint: 'Walk up to a photograph, or wait', done: () => probe.sharpest() <= 1 },
        },
        {
            caption: 'Sharper levels load only for what fills the screen. Open the Lens.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        { caption: 'White is full size, red the smallest. Hatching means wanted sharper.' },
        {
            caption: 'Drag the memory budget down. Far photographs soften to make room.',
            gate: { hint: 'Controls, Memory budget, 16 MB or less', done: () => probe.budgetMb() <= 16 },
        },
        {
            caption: 'Now switch streaming off, and watch the bar.',
            gate: { hint: 'Streaming, in the action bar', done: () => !probe.streaming() },
        },
    ]
}
