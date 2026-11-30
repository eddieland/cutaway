import type { LessonStep } from '@cutaway/core'

export interface LessonProbe {
    lensOn: () => boolean
    connecting: () => boolean
    loopChance: () => number
}

/** First drafts; the human rewrites these (docs/ROADMAP.md, the learning loop). */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Cut the floor in two, again and again. Each piece: a room.' },
        {
            caption: 'Under the walls is a graph: rooms joined by corridors.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        { caption: 'Every cut joins its two halves once. Nothing is left out.' },
        {
            caption: 'Skip that step and rooms are sealed off for good.',
            gate: { hint: 'Tap Connect', done: () => !probe.connecting() },
        },
        {
            caption: 'Dashed lines are loops. More loops, fewer dead ends.',
            gate: { hint: 'Open Controls and raise Loop chance', done: () => probe.loopChance() >= 0.6 },
        },
    ]
}
