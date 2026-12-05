import type { LessonStep } from '@cutaway/core'

export interface LessonProbe {
    frozen: () => boolean
    doorsClosed: () => number
    portals: () => boolean
}

/** First drafts; the human rewrites these (docs/ROADMAP.md, the learning loop). */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'Sixty rooms. Only the few you can see into are drawn.' },
        {
            caption: 'Step outside and look at what your camera sees.',
            gate: { hint: 'Tap Freeze', done: () => probe.frozen() },
        },
        { caption: 'Each doorway narrows the view. Follow the shrinking pyramids.' },
        {
            caption: 'Close a door and the chain stops there.',
            gate: { hint: 'Tap a doorway', done: () => probe.doorsClosed() > 0 },
        },
        {
            caption: 'Without doors to follow, rooms are drawn through solid walls.',
            gate: { hint: 'Tap Portals', done: () => !probe.portals() },
        },
    ]
}
