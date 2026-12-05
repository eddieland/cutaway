import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    bounce: () => boolean
    visibility: () => boolean
    relight: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Sun and sky only. The red on the street is bounced.' },
        {
            caption: 'Each ball is a probe: light gathered there, ahead of time.',
            gate: { hint: 'Open the Lens', done: () => probe.lensOn() },
        },
        {
            caption: 'Bounce off: what the sun cannot reach has no light.',
            gate: { hint: 'Tap Bounce', done: () => !probe.bounce() },
        },
        {
            caption: 'Believe every nearby probe, and red leaks through the wall.',
            gate: { hint: 'Visibility off', done: () => probe.bounce() && !probe.visibility() },
        },
        {
            caption: 'Stop relighting, move the wall: the glow stays behind.',
            gate: { hint: 'Relight off', done: () => !probe.relight() },
        },
    ]
}
