import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    generation: () => number
    choosy: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning loop
 * (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'Nobody tells these cars how to drive. See who gets furthest.',
            gate: { hint: 'Wait for generation 2', done: () => probe.generation() >= 2 },
        },
        { caption: 'The furthest have children: copies, each changed a little at random.' },
        {
            caption: 'Now let anyone have children, good or bad.',
            gate: { hint: 'Turn “Best have children” off', done: () => !probe.choosy() },
        },
        {
            caption: 'Still changing, no longer learning. The choosing did the teaching.',
            gate: { hint: 'Turn it back on', done: () => probe.choosy() },
        },
        { caption: 'Draw an oval and let them master it. Then draw some bends.' },
    ]
}
