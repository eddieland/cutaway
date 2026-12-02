import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    /** True once the viewer has steered the swarm. */
    steered: () => boolean
    lensOn: () => boolean
    onGpu: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the
 * learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Half a million particles. The CPU moves none of them.' },
        {
            caption: 'Lead them with a finger or the mouse.',
            gate: { hint: 'Drag across the scene', done: () => probe.steered() },
        },
        {
            caption: 'Colour is speed. Every particle is updated every frame.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        { caption: 'The corner panel is the buffer itself: one pixel per particle.' },
        {
            caption: 'Now step them in script, and upload the buffer each frame.',
            gate: { hint: 'Tap Update on GPU', done: () => !probe.onGpu() },
        },
    ]
}
