/**
 * The hall's floor plan, as numbers. Five bays in a row, each with a screen on its back wall, a plinth in front of
 * it, and a conveyor between the two. Everything a bay places is measured from its middle.
 */

export interface GameInfo {
    /** The value of the `game` parameter. */
    readonly id: string
    readonly title: string
    /** The exhibit that takes this game's one big decision further. */
    readonly deeper: string
}

/** The games, one a bay, in the order a visitor walks them. 'hall' is the view of all five from the door. */
export const GAMES: readonly GameInfo[] = [
    { id: 'platformer', title: '2D platformer', deeper: 'draw-call-tax' },
    { id: 'isometric', title: 'Isometric', deeper: 'divide-the-world' },
    { id: 'side-on', title: '2.5D side-on', deeper: 'frozen-frustum' },
    { id: 'blocks', title: 'Block world', deeper: 'blocks' },
    { id: 'shooter', title: '3D shooter', deeper: 'hide-and-seek' },
]

/** Meters from one bay's middle to the next. */
export const BAY_PITCH_M = 9.5

/** The x of bay `index`'s middle. The hall is centered on the origin. */
export function bayX(index: number): number {
    return (index - (GAMES.length - 1) / 2) * BAY_PITCH_M
}

/** The screen on a bay's back wall: 4 by 3, as the pictures are. */
export const SCREEN = { widthM: 4.4, heightM: 3.3, centerY: 3.35, z: -2.2 } as const
/** The plinth in front of it, which the game's world stands on. */
export const STAND = { z: 1.5, halfM: 1.6, heightM: 0.75 } as const
/** The wall the screens hang on: where its face is, and its size. */
export const WALL = { z: -2.6, heightM: 8, thickM: 0.4 } as const
/** The hall's floor: from the wall to its front edge, this far past the end bays, and where the benches stand. */
export const FLOOR = { frontZ: 10.5, marginM: 6, thickM: 0.4, benchZ: 7.2 } as const
/** The rail the lamps hang from, above each bay. */
export const LAMPS = { y: 6.9, z: 3.6 } as const

/**
 * The conveyor from the back of the plinth up to the foot of the screen: where it starts and ends, in a bay's own
 * x, and how wide it is.
 */
export const BELT = { fromY: 0.8, fromZ: -0.05, toY: 1.5, toZ: -2, halfM: 0.32 } as const
