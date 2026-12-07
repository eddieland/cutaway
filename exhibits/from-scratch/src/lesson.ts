import type { LessonStep } from '@cutaway/core'

/**
 * The captions: the hall's from the door, then five for each game, swapped in as the visitor walks. First drafts;
 * the human rewrites these (docs/ROADMAP.md, the learning loop).
 */
export function createHallLesson(probe: { inBay: () => boolean }): LessonStep[] {
    return [
        { caption: 'Five kinds of game. Each bay takes one frame apart.' },
        { caption: 'On the wall, the frame. On the plinth, its world.' },
        {
            caption: 'Between them, a conveyor: every request the engine sends the card.',
            gate: { hint: 'Tap Game', done: () => probe.inBay() },
        },
    ]
}

/** The gate every game shares: slow the frame down until its order can be watched. */
function slowGate(slow: () => boolean): NonNullable<LessonStep['gate']> {
    return { hint: 'Tap Slow motion', done: slow }
}

const BY_GAME: Readonly<Record<string, (slow: () => boolean) => LessonStep[]>> = {
    platformer: (slow) => [
        { caption: 'The world is a grid of tile numbers. Sixteen columns fit.' },
        { caption: 'Columns outside the camera rectangle are never even looked at.' },
        { caption: 'No depth here. Backdrop, hills, tiles, then sprites: last copied wins.', gate: slowGate(slow) },
        { caption: 'Watch the screen fill in the order the engine hands it over.' },
        { caption: 'One sheet of art, sent once. Then four requests a frame.' },
    ],
    isometric: (slow) => [
        { caption: 'The same kind of grid, seen corner-on: each square becomes a diamond.' },
        { caption: 'Still no depth. The engine must decide what covers what.' },
        { caption: 'Column plus row grows towards you. Smallest is drawn first.', gate: slowGate(slow) },
        { caption: 'Watch the diagonals fill: far rows first, near rows last.' },
        { caption: 'Everything is one request. The order lives inside the list.' },
    ],
    'side-on': (slow) => [
        { caption: 'A real 3D street, but you only play along one line.' },
        { caption: 'Running and jumping only look at what touches that line.' },
        { caption: 'Nothing is sorted. The depth buffer keeps the nearest pixel.', gate: slowGate(slow) },
        { caption: 'Watch: a wall drawn after the posts still ends up behind them.' },
        { caption: 'Each building is one frustum test and one request.' },
    ],
    blocks: (slow) => [
        { caption: 'A 3D grid of block numbers, cut into chunks.' },
        { caption: 'Only faces touching air become triangles. Buried faces are never made.' },
        { caption: 'A block changes: only its chunk is rebuilt and sent. Yellow crates.' },
        { caption: 'Each chunk is one box test and one request.', gate: slowGate(slow) },
        { caption: 'Nearest chunks first, so far pixels fail the depth test early.' },
    ],
    shooter: (slow) => [
        { caption: 'Far more world than any frame can draw.' },
        { caption: 'Cheapest test first. Too far? Violet. Outside the view? Red.' },
        { caption: 'Walls drawn into a tiny depth picture hide what is behind. Orange.' },
        { caption: 'Far people become one box. Near ones keep their arms.', gate: slowGate(slow) },
        { caption: 'Depth first, then color, sky last, then a pass over everything.' },
    ],
}

export function gameLesson(id: string, slow: () => boolean): LessonStep[] {
    return BY_GAME[id]?.(slow) ?? []
}
