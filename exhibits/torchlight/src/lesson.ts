import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    placed: () => boolean
    taken: () => boolean
    lensOn: () => boolean
    local: () => boolean
    undo: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning
 * loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'Tap the rock to place a torch. Light floods out in rings.',
            gate: { hint: 'Tap the hill', done: () => probe.placed() },
        },
        {
            caption: 'Fifteen at the flame, one less each step. Open the Lens.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        {
            caption: 'Tap a torch to take it. Dark floods out, light flows back.',
            gate: { hint: 'Tap a flame', done: () => probe.taken() },
        },
        {
            caption: 'Switch Local relight off: every change redoes the whole hill.',
            gate: { hint: 'Local relight, in the action bar', done: () => !probe.local() },
        },
        {
            caption: 'Switch Flood the dark off: the lantern leaves its glow behind.',
            gate: { hint: 'Controls, Flood the dark', done: () => !probe.undo() },
        },
    ]
}
