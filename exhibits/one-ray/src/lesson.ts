import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    frozen: () => boolean
    nearestWins: () => boolean
    pixelPx: () => number
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last
 * step of the learning loop (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'No triangles were drawn. Every pixel asked one question.' },
        {
            caption: 'Make the pixels big, then step outside the camera.',
            gate: { hint: 'Raise Pixel size, then tap Freeze', done: () => probe.frozen() && probe.pixelPx() >= 16 },
        },
        { caption: 'One ray a square. Each stops at the nearest box.' },
        {
            caption: 'Tap a ray: it asked every box. Now stop keeping the nearest.',
            gate: { hint: 'Tap Nearest wins', done: () => !probe.nearestWins() },
        },
        { caption: 'The last box asked wins. That was the depth test.' },
    ]
}
