import type { LessonStep } from '@cutaway/core'

/** What the lesson reads of the exhibit to open its gates, and what it sets to stage a step. */
export interface LessonStage {
    frozen: () => boolean
    levelPerPart: () => boolean
    /** "Groups switch together". Off, with a level for each part, the surface is free to tear. */
    together: () => boolean
    /**
     * Triangles one simpler model of the whole island draws for a camera, and triangles the cut draws for it: two
     * counts of one frame. The second comes back from the GPU late, and the first has to be the one of its frame.
     */
    chainTriangles: () => number
    drawnTriangles: () => number
    setFrozen: (on: boolean) => void
    setLevelPerPart: (on: boolean) => void
    setTogether: (on: boolean) => void
    setAllowedPx: (px: number) => void
    setLens: (mode: 'off' | 'wipe') => void
    /** Put the camera back on the hill it starts from. */
    toHill: () => void
}

/**
 * The guided steps. First drafts: the human rewrites these in their own words as the last step of the learning loop
 * (docs/ROADMAP.md).
 *
 * A step sets the controls it needs when it becomes current, so each can be reached from a link or by stepping
 * back. The first sets nothing: it is current while the exhibit mounts, and would undo the link's own controls.
 *
 * A step reached by stepping back also undoes what the later steps staged or asked for, so that its caption is
 * true again: the fourth leaves 8 px of error and no Lens, and the fifth sends the camera to the far end. Reached
 * forward or by a link it leaves those alone: they are the visitor's, or the link's.
 */
export function createLesson(stage: LessonStage): LessonStep[] {
    // What the visitor has done since the step arrived: its gate sets each, and its `enter` clears it.
    let tore = false
    let caughtUp = false
    // The step that was current before this one, as the steps' own `enter` record it.
    let cameFrom = 0
    /** The fourth step's staging, taken back: a pixel of error, and the Lens that names the levels. */
    const unstage = (): void => {
        stage.setAllowedPx(1)
        stage.setLens('wipe')
    }
    return [
        {
            caption: 'Half a million triangles, one island. Freeze to see which are drawn.',
            gate: { hint: 'Tap Freeze', done: () => stage.frozen() },
        },
        {
            caption: 'Redder is coarser. One level for the whole island: which color?',
            gate: { hint: 'Tap Level per part', done: () => !stage.levelPerPart() },
            enter() {
                stage.setFrozen(true)
                // Stepping back, the question is asked again: with the answer still given this gate would be open
                // already and the lesson would move on at once. Arriving forward, an answer already given stands:
                // a link may freeze and choose one level in one go, and the lesson follows it.
                if (cameFrom > 1) {
                    stage.setLevelPerPart(true)
                    unstage()
                }
                cameFrom = 1
            },
        },
        {
            caption: 'White. The nearest ground sets the level, and the far shore pays.',
            enter() {
                if (cameFrom > 2) {
                    // "White" is the answer at a pixel of error and from the hill: at 8 px, or from where the
                    // visitor went looking for a hole, the one level is a coarser one.
                    unstage()
                    stage.toHill()
                }
                stage.setFrozen(true)
                stage.setLevelPerPart(false)
                cameFrom = 2
            },
        },
        {
            caption: 'Levels meet without a seam, because groups switch together. Switch that off.',
            // The visitor tears the surface and the visitor mends it. The switch is in the sheet, which on a phone
            // covers the ground: a gate that opened on a clock would mend the tear before it had been looked at.
            gate: {
                get hint() {
                    if (tore) {
                        return 'Find a hole, then switch it on'
                    }
                    // One level for the whole island cannot tear, whatever the other switch says.
                    return stage.levelPerPart() ? 'Controls, then Groups switch together' : 'Switch Level per part on'
                },
                done() {
                    // Only a cut judged part by part can tear; a whole level cannot.
                    tore ||= stage.levelPerPart() && !stage.together()
                    return tore && stage.together()
                },
            },
            enter() {
                tore = false
                stage.setLevelPerPart(true)
                stage.setFrozen(false)
                if (cameFrom > 3) {
                    // Back from the far end, where the island is a speck and a hole in it cannot be found.
                    stage.toHill()
                }
                // Coarse enough that the levels are few and large, and a tear between two of them is easy to find.
                stage.setAllowedPx(8)
                // Under the Lens a hole's red is lost among the coarse levels' reds.
                stage.setLens('off')
                cameFrom = 3
            },
        },
        {
            caption: 'Back away until one simpler model of the island does as well.',
            gate: {
                hint: 'Zoom out, or drag Distance',
                done() {
                    // Once is enough: further out the clusters are a little ahead again from some sides, and
                    // this is the last step, which nothing moves on from. Nothing is drawn before the GPU's first
                    // answer, and that is not the model doing as well.
                    caughtUp ||= stage.drawnTriangles() > 0 && stage.chainTriangles() <= stage.drawnTriangles()
                    return caughtUp
                },
            },
            enter() {
                caughtUp = false
                // The visitor has mended the surface by now, unless this step was reached by a link.
                stage.setTogether(true)
                stage.setAllowedPx(1)
                stage.setLens('wipe')
                cameFrom = 4
            },
        },
    ]
}
