import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    governed: () => boolean
    layers: () => number
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Fog rolls in. The green staircase is the resolution, giving way.' },
        {
            caption: 'Fewer pixels, the same picture? Bring out the Lens.',
            gate: { hint: 'Tap Lens', done: () => probe.lensOn() },
        },
        { caption: 'Inside the Lens is every pixel. Outside is what you were shown.' },
        {
            caption: 'Now lock it at native and thicken the fog.',
            gate: {
                hint: 'Governor off, then Fog past 40',
                done: () => !probe.governed() && probe.layers() >= 40,
            },
        },
        { caption: 'A warm phone runs slower. This is how it keeps up.' },
    ]
}
