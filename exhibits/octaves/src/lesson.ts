import type { LessonStep } from '@cutaway/core'

export interface LessonProbe {
    exploded: () => boolean
    layering: () => boolean
    smoothing: () => boolean
}

/** First drafts; the human rewrites these (docs/ROADMAP.md, the learning loop). */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Hills, a coast and a town, all from one seed.' },
        {
            caption: 'The ground is a stack of layers. Lift them apart.',
            gate: { hint: 'Tap Explode', done: () => probe.exploded() },
        },
        { caption: 'Each layer is half as wide and half as strong.' },
        {
            caption: 'Keep only the first layer: smooth, and lifeless.',
            gate: { hint: 'Tap Layering', done: () => !probe.layering() },
        },
        {
            caption: 'Now skip the smoothing. Noise without it is static.',
            gate: { hint: 'Open Controls and tap Smoothing', done: () => !probe.smoothing() },
        },
    ]
}
