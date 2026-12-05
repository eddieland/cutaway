import type { LessonStep } from '@cutaway/core'

export interface LessonProbe {
    observing: () => boolean
    batching: () => boolean
}

/** First drafts; the human rewrites these (docs/ROADMAP.md, the learning loop). */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Drag across the island. The Lens shows what the renderer sees.' },
        { caption: 'Every exhibit has one number worth watching. Here: draw calls.' },
        {
            caption: 'Now watch your own camera from outside.',
            gate: { hint: 'Tap Observer', done: () => probe.observing() },
        },
        {
            caption: 'Every exhibit has a switch that breaks it. Try this one.',
            gate: { hint: 'Tap Batching', done: () => !probe.batching() },
        },
        { caption: 'One object, one draw call. The next exhibit shows the cost.' },
    ]
}
