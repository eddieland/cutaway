import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    volumetric: () => boolean
    thresholdMoved: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning
 * loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Ledges, arches, caves: rock with air beneath it. Count them above.' },
        {
            caption: 'Open the Lens to cut the hill open at the slice.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        { caption: 'Every point has a density. The yellow line is the threshold.' },
        {
            caption: 'Move the threshold: the line moves, and the rock follows it.',
            gate: { hint: 'Controls, Threshold', done: () => probe.thresholdMoved() },
        },
        {
            caption: 'Switch 3D noise off. One height per column: no overhangs.',
            gate: { hint: '3D noise, in the action bar', done: () => !probe.volumetric() },
        },
    ]
}
