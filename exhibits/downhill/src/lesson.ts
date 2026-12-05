import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    tapped: () => boolean
    lensOn: () => boolean
    fill: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning
 * loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'Nobody drew these rivers. Tap the land to drop some rain.',
            gate: { hint: 'Tap the island', done: () => probe.tapped() },
        },
        {
            caption: 'It runs down to the sea. The lit land drains through here.',
        },
        {
            caption: 'Open the Lens: every cell points at its lowest neighbor.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        {
            caption: 'Count what passes through each cell. Enough is a river.',
        },
        {
            caption: 'Switch Fill hollows off: rivers die in every dip.',
            gate: { hint: 'Fill hollows, in the action bar', done: () => !probe.fill() },
        },
    ]
}
