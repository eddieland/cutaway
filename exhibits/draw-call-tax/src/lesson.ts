import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    /** Points measured so far on the plot. */
    points: () => number
    instancing: () => boolean
}

/** First drafts; the human rewrites these (docs/ROADMAP.md, the learning loop). */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Twenty thousand objects. Three draw calls.' },
        {
            caption: 'Put fewer objects in each call. The picture stays the same.',
            gate: { hint: 'Controls, then drag Objects per draw call', done: () => probe.points() >= 3 },
        },
        { caption: 'The plot above the park is a straight line.' },
        {
            caption: 'Its slope is the price of a call. Now pay it.',
            gate: { hint: 'Tap Instancing', done: () => !probe.instancing() },
        },
        { caption: 'Same triangles, same pixels. The CPU is paying per call.' },
    ]
}
