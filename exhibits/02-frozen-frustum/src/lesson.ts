import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    frozen: () => boolean
    /** How far the frozen camera has been turned since Freeze, in radians. */
    turnedRad: () => number
    culling: () => boolean
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'This town has 50,000 objects. Only a few thousand are drawn.' },
        {
            caption: 'Step outside your own camera.',
            gate: { hint: 'Tap Freeze', done: () => probe.frozen() },
        },
        {
            caption: 'Only the wedge you were looking at is solid. Turn it.',
            gate: {
                hint: 'Turn the frozen camera: stick, two fingers, or A and D',
                done: () => probe.frozen() && probe.turnedRad() > 0.6,
            },
        },
        { caption: 'Six plane tests per object. Each red box failed one.' },
        {
            caption: 'Now switch culling off and watch the frame time.',
            gate: { hint: 'Tap Culling', done: () => !probe.culling() },
        },
    ]
}
