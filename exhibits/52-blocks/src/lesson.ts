import type { LessonStep } from '@cutaway/core'

export interface LessonProbe {
    lensOn: () => boolean
    hiding: () => boolean
    edits: () => number
}

/** First drafts; the human rewrites these (docs/ROADMAP.md, the learning loop). */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Two million blocks. Only their outer skin is drawn.' },
        {
            caption: 'Cut it open: inside, there is nothing to draw.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        { caption: 'Blue boxes are blocks that exist and have no face.' },
        {
            caption: 'Dig a block. Only its own chunk is rebuilt.',
            gate: { hint: 'Tap the ground', done: () => probe.edits() > 0 },
        },
        {
            caption: 'Now build every face of every block in the middle.',
            gate: { hint: 'Tap Hidden faces', done: () => !probe.hiding() },
        },
    ]
}
