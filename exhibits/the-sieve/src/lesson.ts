import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    frozen: () => boolean
    onGpu: () => boolean
    /** Counts measured on the CPU path, as points on the plot. */
    cpuPoints: () => number
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the
 * learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'A million objects. The CPU never looks at any of them.' },
        { caption: 'The strip is the buffer: one pixel per object, lit if it survived.' },
        {
            caption: 'Freeze the camera and step back to see the wedge.',
            gate: { hint: 'Tap Freeze', done: () => probe.frozen() },
        },
        {
            caption: 'Now cull them in script, as E2.2 does, and read the plot.',
            gate: { hint: 'Tap Cull on GPU', done: () => !probe.onGpu() },
        },
        {
            caption: 'Drag the count: one line climbs, the other stays flat.',
            gate: { hint: 'Drag Objects, or tap Sweep', done: () => probe.cpuPoints() >= 3 },
        },
    ]
}
