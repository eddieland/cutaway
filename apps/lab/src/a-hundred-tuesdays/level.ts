/** The one floor: walls, a locked door, two safes, a van, and two guards who walk the same loop every Tuesday. */

export interface Wall {
    readonly ax: number
    readonly ay: number
    readonly bx: number
    readonly by: number
}

export interface Safe {
    readonly id: 'near' | 'far'
    readonly x: number
    readonly y: number
    readonly take: number
    /** How long the plan allows for opening it. */
    readonly crackS: number
}

export interface Guard {
    readonly name: string
    /** Corners of the loop, walked in order. */
    readonly loop: readonly (readonly [number, number])[]
    readonly speedMps: number
    /** Seconds into the loop when the van arrives. */
    readonly startS: number
}

export const BOARD_W = 13
export const BOARD_H = 17
/** The building's front wall. South of it is the street. */
export const FRONT_Y = 14
export const VAN = { x: 6.5, y: 15.9 } as const
export const ALARM_S = 60
export const WALK_MPS = 1.25
export const LOCK_S = 3.5

const wall = (ax: number, ay: number, bx: number, by: number): Wall => ({ ax, ay, bx, by })

/** The locked door, as the piece of wall it fills. */
export const DOOR: Wall = wall(5.9, 10.2, 7.1, 10.2)

export const WALLS: readonly Wall[] = [
    // Outside, with the front door open in the middle.
    wall(0, 0, 13, 0),
    wall(0, 0, 0, 14),
    wall(13, 0, 13, 14),
    wall(0, 14, 5.8, 14),
    wall(7.2, 14, 13, 14),
    // The west rooms: the near safe's office, and a store room to hide in.
    wall(0, 10.2, 3, 10.2),
    wall(3, 10.2, 3, 9.6),
    wall(3, 8.3, 3, 5.6),
    wall(0, 6.8, 3, 6.8),
    wall(3, 4.3, 3, 3.6),
    wall(0, 3.6, 3, 3.6),
    // The archive in the middle, behind the locked door.
    wall(5, 10.2, 5.9, 10.2),
    wall(7.1, 10.2, 8, 10.2),
    wall(5, 10.2, 5, 3.6),
    wall(8, 10.2, 8, 3.6),
    wall(5, 3.6, 5.9, 3.6),
    wall(7.1, 3.6, 8, 3.6),
    // The east rooms: one long, open at both ends, so that it is a second way north.
    wall(10, 10.2, 13, 10.2),
    wall(10, 10.2, 10, 9.4),
    wall(10, 8.1, 10, 5.2),
    wall(10, 3.9, 10, 3.6),
    wall(10, 3.6, 13, 3.6),
    // The vault's corner.
    wall(10.4, 0, 10.4, 1.9),
    // A screen inside the front door.
    wall(4.9, 12.2, 8.1, 12.2),
]

export const SAFES: readonly Safe[] = [
    { id: 'near', x: 0.75, y: 7.6, take: 800, crackS: 6 },
    { id: 'far', x: 12.2, y: 0.8, take: 3000, crackS: 8 },
]

export const GUARDS: readonly Guard[] = [
    {
        name: 'Ring',
        loop: [
            [4, 11.2],
            [4, 2.6],
            [9, 2.6],
            [9, 11.2],
        ],
        speedMps: 1.25,
        startS: 0,
    },
    {
        name: 'Gallery',
        loop: [
            [1.2, 1.8],
            [8.6, 1],
            [8.6, 2.7],
            [1.2, 2.7],
        ],
        speedMps: 1.1,
        startS: 0,
    },
]

export const SIGHT_M = 4.4
export const SIGHT_HALF_RAD = (30 * Math.PI) / 180
/** This close, a guard notices anyone, also behind the back. */
export const TOUCH_M = 0.55
