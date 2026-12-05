import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    frozen: () => boolean
    secondRay: () => boolean
    offSurface: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Every shadow here is a second ray that never reached the sun.' },
        {
            caption: 'Step outside the camera and watch where its rays go.',
            gate: { hint: 'Tap Freeze', done: () => probe.frozen() },
        },
        {
            caption: 'Solid lines reached the sun. Orange dashed ones were stopped.',
            gate: { hint: 'Tap Second ray', done: () => !probe.secondRay() },
        },
        {
            caption: 'Nobody asked, so everything is lit. Now start on the surface.',
            gate: { hint: 'Turn Second ray on, Off the surface off', done: () => !probe.offSurface() },
        },
        { caption: 'The wall stops its own ray: shadow in speckles.' },
    ]
}
