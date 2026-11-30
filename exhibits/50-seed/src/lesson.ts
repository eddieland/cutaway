import type { LessonStep } from '@cutaway/core'

export interface LessonProbe {
    lensOn: () => boolean
    seedChanged: () => boolean
    hashing: () => boolean
}

/** First drafts; the human rewrites these (docs/ROADMAP.md, the learning loop). */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Thousands of objects, and none of them is stored anywhere.' },
        {
            caption: 'Each cell is one number, computed from its position.',
            gate: { hint: 'Turn the Lens on and zoom in', done: () => probe.lensOn() },
        },
        {
            caption: 'Move the seed by one. Every number changes.',
            gate: { hint: 'Open Controls and drag Seed', done: () => probe.seedChanged() },
        },
        {
            caption: 'Now take the numbers from one shared stream instead.',
            gate: { hint: 'Tap Position hash', done: () => !probe.hashing() },
        },
        { caption: 'Leave and come back. Red crosses mark cells that changed.' },
    ]
}
