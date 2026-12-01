import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    atDock: () => boolean
    staged: () => boolean
}

/** First drafts; the human rewrites these (docs/ROADMAP.md, the learning loop). */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'A town arriving over 3G. Blocks, shapes, colour, then light.' },
        {
            caption: 'Every file is a crate. Go and look at the dock.',
            gate: { hint: 'Tap Dock', done: () => probe.atDock() },
        },
        { caption: 'The first crate is code. Nothing is drawn before it lands.' },
        {
            caption: 'Now ship the same bytes as one big bundle.',
            gate: { hint: 'Tap Staged', done: () => !probe.staged() },
        },
        { caption: 'One crate, one wait, and a blank screen until it lands.' },
    ]
}
