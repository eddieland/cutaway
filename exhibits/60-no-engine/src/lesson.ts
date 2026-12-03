import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    lensOn: () => boolean
    pieces: () => boolean
    bundled: () => boolean
    reuse: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'One town, two renderers. Right of the line, no engine.' },
        {
            caption: 'Each colour is one draw call. The list is everything it needs.',
            gate: { hint: 'Open the Lens', done: () => probe.lensOn() },
        },
        {
            caption: 'Fewer objects a draw: same picture, thousands more commands.',
            gate: { hint: 'Objects per draw: 32', done: () => probe.pieces() },
        },
        {
            caption: 'Record the commands once, replay them: one command a frame.',
            gate: { hint: 'Tap Bundle', done: () => probe.bundled() },
        },
        {
            caption: 'Keep nothing between frames, and every frame builds a renderer.',
            gate: { hint: 'Reuse off', done: () => !probe.reuse() },
        },
    ]
}
