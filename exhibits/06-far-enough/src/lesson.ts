import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    distanceM: () => number
    lensOn: () => boolean
    /** True when any of the three protections is switched off. */
    broken: () => boolean
    allowedPx: () => number
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'Fly out. Watch the triangle count, then the picture.',
            gate: { hint: 'Fly back past 300 m: stick down, pinch, or wait', done: () => probe.distanceM() > 300 },
        },
        {
            caption: 'The count fell a hundredfold. Wipe the Lens across to see why.',
            gate: { hint: 'Tap Lens until it says wipe', done: () => probe.lensOn() },
        },
        { caption: 'White is the full model. Redder is simpler, never a pixel wrong.' },
        {
            caption: 'Three things hide the switch. Open Controls and remove one.',
            gate: { hint: 'LOD, or Controls and a Break it switch', done: () => probe.broken() },
        },
        {
            caption: 'Now allow more error, until you can see it.',
            gate: { hint: 'Controls, Allowed error, 4 px or more', done: () => probe.allowedPx() >= 4 },
        },
    ]
}
