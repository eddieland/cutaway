import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    edits: () => number
    lensOn: () => boolean
    onlyChanges: () => boolean
    updated: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'Stop, then tap the ground. Each block costs the save three bytes.',
            gate: { hint: 'Tap to dig', done: () => probe.edits() > 0 },
        },
        {
            caption: 'The Lens shows everything that is stored: only your blocks.',
            gate: { hint: 'Turn the Lens on', done: () => probe.lensOn() },
        },
        {
            caption: 'Now save every chunk you touched, whole.',
            gate: { hint: 'Tap Only changes', done: () => !probe.onlyChanges() },
        },
        {
            caption: 'Ship a terrain update. Your edits stay; the ground moves.',
            gate: { hint: 'Tap Terrain update', done: () => probe.updated() },
        },
        { caption: 'A save this small trusts the function never to change.' },
    ]
}
