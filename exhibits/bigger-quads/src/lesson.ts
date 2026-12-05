import type { LessonStep } from '@cutaway/core'

export interface LessonProbe {
    lensOn: () => boolean
    greedy: () => boolean
    mergeColors: () => boolean
}

/** First drafts; the human rewrites these (docs/ROADMAP.md, the learning loop). */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'The same hills as E6.3, in a third of the triangles.' },
        {
            caption: 'Every outline under the Lens is one quad.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        { caption: 'Flat ground merges into big rectangles. Slopes cannot.' },
        {
            caption: 'Now one quad per face again. Watch the picture, then the counters.',
            gate: { hint: 'Tap Greedy meshing', done: () => !probe.greedy() },
        },
        {
            caption: 'Merge across colors: fewer quads, and the wrong picture.',
            gate: { hint: 'Controls, then Merge across colors', done: () => probe.mergeColors() },
        },
    ]
}
