import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    practiceScore: () => number
    looked: () => boolean
    many: () => boolean
    passed: () => number
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning loop
 * (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        {
            caption: 'This crowd practices on one oval, until its champion gets round.',
            gate: { hint: 'Wait for practice to reach 100%', done: () => probe.practiceScore() >= 1 },
        },
        {
            caption: 'Then the champion meets twelve roads it never saw. Look closer.',
            gate: { hint: 'Tap a small road', done: probe.looked },
        },
        {
            caption: 'It learned the oval, not driving. Give it more roads.',
            gate: { hint: 'Turn “Many roads” on', done: probe.many },
        },
        {
            caption: 'Same network, same rule. Only the practice changed.',
            gate: { hint: 'Wait for 8 roads passed', done: () => probe.passed() >= 8 },
        },
        { caption: 'Now draw one road that teaches everything. Can you?' },
    ]
}
