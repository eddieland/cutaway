import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    observing: () => boolean
    /** How far the traveller has moved since the exhibit opened, in metres. */
    travelledM: () => number
    standIns: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Three kilometres of city, every way you look. Count the triangles.' },
        {
            caption: 'Now look down on how it is drawn.',
            gate: { hint: 'Tap Observer', done: () => probe.observing() },
        },
        { caption: 'Each square is one mesh. Far squares replace thousands of buildings.' },
        {
            caption: 'Fly. Squares split ahead of you and merge behind.',
            gate: { hint: 'Fly 400 m: the stick, or W', done: () => probe.travelledM() > 400 },
        },
        {
            caption: 'Switch the stand-ins off, then try to see far.',
            gate: { hint: 'Tap Stand-ins', done: () => !probe.standIns() },
        },
    ]
}
