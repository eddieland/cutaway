import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    observing: () => boolean
    divided: () => boolean
}

/** First drafts; the human rewrites these (docs/ROADMAP.md, the learning loop). */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Half a million objects. A few thousand tests find what you see.' },
        {
            caption: 'The Lens shows the boxes that were tested.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        {
            caption: 'From above: green taken whole, red skipped whole, yellow cut open.',
            gate: { hint: 'Tap Observer', done: () => probe.observing() },
        },
        {
            caption: 'Now test every object, one by one, as E2.2 did.',
            gate: { hint: 'Tap Hierarchy', done: () => !probe.divided() },
        },
        { caption: 'Same picture. The cost now follows what exists.' },
    ]
}
