import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    exploded: () => boolean
    shadows: () => boolean
    post: () => boolean
    timed: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'One picture, several passes. Pull the frame apart.',
            gate: { hint: 'Tap Explode', done: () => probe.exploded() },
        },
        { caption: 'Each layer is a pass. Its gap is its GPU time.' },
        {
            caption: 'Shadows off: their layer goes, and the stack gets shorter.',
            gate: { hint: 'Tap Shadows', done: () => !probe.shadows() },
        },
        {
            caption: 'Post off: bloom and composite go; the scene draws straight out.',
            gate: { hint: 'Tap Post', done: () => !probe.post() },
        },
        {
            caption: 'Time only the whole frame, and nothing says what to cut.',
            gate: { hint: 'Per-pass timing off', done: () => !probe.timed() },
        },
    ]
}
