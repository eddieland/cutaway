import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    observing: () => boolean
    fog: () => boolean
    /** True when any of the three rules is switched off. */
    broken: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Fly anywhere. The world arrives ahead of you and leaves behind you.' },
        {
            caption: 'Now watch it happen from above.',
            gate: { hint: 'Tap Observer', done: () => probe.observing() },
        },
        { caption: 'Blue fetches, cyan decodes, yellow uploads. The inner ring must be full.' },
        {
            caption: 'Fog was hiding the edge. Switch it off.',
            gate: { hint: 'Tap Fog', done: () => !probe.fog() },
        },
        {
            caption: 'Each rule earns its place. Open Controls and break one.',
            gate: { hint: 'Controls, then a Break it switch', done: () => probe.broken() },
        },
    ]
}
