import type { LessonStep } from '@cutaway/core'

/** What the lesson needs to know about the exhibit's state to open its gates. */
export interface LessonProbe {
    frozen: () => boolean
    culling: () => boolean
    /** Triangles a cluster holds at most, as the size control says. */
    clusterSize: () => number
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning loop
 * (docs/ROADMAP.md).
 */
export function createLesson(probe: LessonProbe): LessonStep[] {
    return [
        { caption: 'One mesh, cut into clusters. Each colour is one cluster.' },
        {
            caption: 'Freeze, then look behind it: the far side was never drawn.',
            gate: { hint: 'Tap Freeze and drag round', done: () => probe.frozen() },
        },
        { caption: 'Blue wire faced away from the camera. Red wire was outside its view.' },
        {
            caption: 'Turn cluster culling off and watch the triangle count.',
            gate: { hint: 'Tap Cluster culling', done: () => !probe.culling() },
        },
        {
            caption: 'Smaller clusters fit the edge better, and cost more to test.',
            gate: { hint: 'Change Cluster size', done: () => probe.clusterSize() !== 64 },
        },
    ]
}
