import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    founded: () => boolean
    lensOn: () => boolean
    slope: () => boolean
    share: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning
 * loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'Tap dry ground to found a village. Its roads find the others.',
            gate: { hint: 'Tap the island', done: () => probe.founded() },
        },
        {
            caption: 'Open the Lens: the search spreads like a ripple, cheapest ground first.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        {
            caption: 'Switch Price on slope off: every road goes straight over the hill.',
            gate: { hint: 'Price on slope, in the action bar', done: () => !probe.slope() },
        },
        {
            caption: 'Switch it back on, and Share roads off, in Controls.',
            gate: { hint: 'Controls, Share roads', done: () => probe.slope() && !probe.share() },
        },
        {
            caption: 'Every pair builds its own road: far more road, same villages.',
        },
    ]
}
