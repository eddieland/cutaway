/**
 * The rooms, as data. Lengths are tiles; a room's own top left is 0, 0. A cell of the map is 28 by 16 tiles.
 *
 * A room begins empty, inside a wall one tile thick. `solid` fills, then `holes` empties, then the rest is laid in.
 * `DOORS` are the openings, in tiles of the whole world: each cuts both rooms it lies between, so the two sides of a
 * door cannot disagree. `node tools/spike-twicelit/src/check/prove.ts --draw` prints what comes of it.
 */

export const CELL_W = 28
export const CELL_H = 16

export type Area = 'sill' | 'cistern' | 'kiln'
export type FoeKind = 'cobble' | 'flitch' | 'spoutling'
export type PowerName = 'back' | 'weight' | 'burst'

/** x, y, width, height. */
export type Rect = readonly [number, number, number, number]
/** x, y, width: one tile high. */
export type Row = readonly [number, number, number]
export type Spot = readonly [number, number]

export interface Gate {
    readonly id: string
    readonly at: Rect
}

export interface Hint {
    /** Shown while the hero is between these columns, `y` being the row it hangs in. */
    readonly from: number
    readonly to: number
    readonly says: string
}

export interface RoomData {
    readonly id: string
    readonly name: string
    readonly area: Area
    /** Column, row, width and height on the map, in cells. */
    readonly on: Rect
    readonly solid: readonly Rect[]
    readonly holes?: readonly Rect[]
    readonly ledges?: readonly Row[]
    readonly hazards?: readonly Row[]
    /** Walls that a burst breaks for good. */
    readonly cracked?: readonly Gate[]
    /** Shut until its lever is struck, or while something heavy stands on its plate. */
    readonly gates?: readonly Gate[]
    /** Column, row of the ground it lies on, width, and the gate it holds open. */
    readonly plates?: readonly { readonly at: Row; readonly gate: string }[]
    readonly levers?: readonly { readonly at: Spot; readonly gate: string }[]
    readonly sconces?: readonly Spot[]
    readonly beads?: readonly { readonly at: Spot; readonly id: string }[]
    readonly power?: { readonly at: Spot; readonly gives: PowerName }
    readonly foes?: readonly (readonly [FoeKind, number, number])[]
    readonly hints?: readonly Hint[]
    readonly boss?: Spot
    /** Shut while the boss is awake. */
    readonly arena?: readonly Rect[]
    /** The great lamp: the end. */
    readonly lamp?: Spot
}

/** `x`, `y` is the opening's first tile right of, or below, the seam it goes through. */
export interface Door {
    readonly way: 'side' | 'floor'
    readonly x: number
    readonly y: number
    readonly size: number
}

export const START = { room: 's1', at: [5, 12] } as const

export const ROOMS: readonly RoomData[] = [
    {
        id: 's1',
        name: 'The West Door',
        area: 'sill',
        on: [0, 3, 2, 1],
        solid: [
            [0, 0, 56, 2],
            [0, 12, 56, 4],
            [0, 0, 2, 16],
            [10, 10, 5, 2],
            [15, 8, 4, 4],
            [2, 4, 8, 1],
            [24, 10, 5, 2],
            [39, 10, 3, 2],
        ],
        holes: [
            [20, 12, 4, 3],
            [31, 12, 6, 3],
            [46, 12, 3, 4],
        ],
        ledges: [[46, 12, 3]],
        hazards: [
            [20, 14, 4],
            [31, 14, 6],
        ],
        gates: [{ id: 'hatch-sill', at: [46, 13, 3, 1] }],
        beads: [{ at: [3, 4], id: 'bead-shelf' }],
        hints: [
            { from: 2, to: 8, says: 'move' },
            { from: 8, to: 22, says: 'jump' },
            { from: 24, to: 38, says: 'dash' },
        ],
    },
    {
        id: 's2',
        name: 'The Long Nave',
        area: 'sill',
        on: [2, 3, 2, 1],
        solid: [
            [0, 0, 56, 2],
            [0, 12, 56, 4],
            [12, 10, 5, 2],
            [17, 8, 7, 4],
            [30, 9, 3, 3],
            [0, 2, 9, 3],
            [40, 2, 8, 2],
        ],
        holes: [
            [36, 12, 6, 3],
            [25, 12, 4, 3],
        ],
        ledges: [
            [25, 12, 4],
            [46, 9, 4],
        ],
        hazards: [[36, 14, 6]],
        foes: [
            ['cobble', 8, 12],
            ['cobble', 21, 8],
            ['cobble', 47, 12],
            ['flitch', 49, 6],
        ],
        hints: [{ from: 1, to: 11, says: 'strike' }],
    },
    {
        id: 's3',
        name: 'The Hanging Stair',
        area: 'sill',
        on: [4, 2, 1, 2],
        solid: [
            [0, 0, 28, 2],
            [0, 28, 28, 4],
            [2, 23, 5, 2],
            [0, 12, 6, 2],
            [22, 12, 6, 2],
            [0, 13, 1, 11],
            [24, 14, 4, 6],
        ],
        holes: [
            [20, 28, 3, 4],
            [12, 0, 3, 2],
        ],
        ledges: [
            [20, 28, 3],
            [9, 20, 4],
            [15, 17, 5],
            [9, 14, 4],
            [9, 9, 4],
            [15, 7, 4],
            [10, 4, 7],
        ],
        cracked: [{ id: 'crack-landing', at: [12, 0, 3, 2] }],
        sconces: [[9, 28]],
        hints: [{ from: 17, to: 24, says: 'down' }],
    },
    {
        id: 's4',
        name: 'The Cold Gallery',
        area: 'sill',
        on: [5, 2, 2, 1],
        solid: [
            [0, 0, 56, 2],
            [0, 12, 56, 4],
            [9, 2, 2, 4],
            [48, 2, 8, 6],
        ],
        holes: [
            [6, 12, 21, 3],
            [34, 12, 3, 4],
        ],
        ledges: [
            [34, 12, 3],
            [11, 10, 3],
            [19, 9, 3],
        ],
        hazards: [[6, 14, 21]],
        gates: [
            { id: 'hatch-font', at: [34, 13, 3, 1] },
            { id: 'gate-ash', at: [51, 8, 1, 4] },
        ],
        plates: [{ at: [40, 12, 2], gate: 'gate-ash' }],
        levers: [{ at: [53, 12], gate: 'gate-ash' }],
        foes: [
            ['spoutling', 31, 12],
            ['flitch', 15, 5],
            ['flitch', 24, 5],
            ['cobble', 30, 12],
            ['cobble', 44, 12],
        ],
    },
    {
        id: 's5',
        name: 'The Side Chapel',
        area: 'sill',
        on: [3, 2, 1, 1],
        solid: [
            [0, 0, 28, 2],
            [0, 12, 28, 4],
            [0, 2, 9, 6],
            [9, 2, 6, 3],
        ],
        gates: [{ id: 'gate-shelf', at: [8, 8, 1, 4] }],
        plates: [{ at: [18, 12, 2], gate: 'gate-shelf' }],
        levers: [{ at: [5, 12], gate: 'gate-shelf' }],
        beads: [{ at: [3, 12], id: 'bead-quiet' }],
        foes: [['flitch', 14, 7]],
    },
    {
        id: 'c1',
        name: 'The Drowned Well',
        area: 'cistern',
        on: [4, 4, 1, 2],
        solid: [
            [0, 0, 28, 2],
            [0, 28, 28, 4],
            [16, 4, 12, 2],
            [16, 6, 2, 5],
            [22, 12, 6, 2],
            [23, 14, 5, 4],
            [0, 14, 2, 10],
        ],
        holes: [[20, 0, 3, 2]],
        ledges: [
            [4, 25, 4],
            [9, 22, 4],
            [3, 19, 4],
            [9, 16, 4],
            [3, 13, 4],
            [8, 10, 4],
            [12, 7, 3],
            [15, 20, 4],
            [20, 18, 3],
            [18, 16, 4],
        ],
        sconces: [[23, 28]],
        foes: [
            ['spoutling', 20, 16],
            ['flitch', 8, 7],
            ['flitch', 12, 18],
            ['cobble', 14, 28],
        ],
    },
    {
        id: 'c2',
        name: 'Stillwater',
        area: 'cistern',
        on: [2, 5, 2, 1],
        solid: [
            [0, 0, 56, 2],
            [0, 12, 56, 4],
            [23, 10, 5, 2],
            [21, 2, 3, 3],
            [30, 2, 5, 2],
        ],
        holes: [
            [8, 12, 12, 3],
            [37, 12, 11, 3],
        ],
        ledges: [
            [12, 11, 3],
            [17, 10, 2],
            [44, 10, 2],
            [39, 10, 3],
        ],
        hazards: [
            [8, 14, 12],
            [37, 14, 11],
        ],
        beads: [{ at: [10, 14], id: 'bead-dive' }],
        foes: [
            ['cobble', 32, 12],
            ['cobble', 25, 10],
            ['flitch', 42, 5],
            ['flitch', 15, 5],
        ],
    },
    {
        id: 'c3',
        name: 'The Ossuary',
        area: 'cistern',
        on: [1, 4, 1, 2],
        solid: [
            [0, 0, 28, 2],
            [0, 28, 28, 4],
            [13, 26, 2, 2],
            [0, 20, 9, 2],
            [22, 22, 6, 2],
            [13, 17, 4, 2],
            [2, 13, 5, 2],
        ],
        holes: [
            [1, 28, 12, 2],
            [18, 0, 3, 2],
        ],
        ledges: [
            [9, 24, 3],
            [20, 17, 3],
            [9, 9, 4],
            [16, 5, 6],
        ],
        levers: [{ at: [17, 5], gate: 'hatch-sill' }],
        power: { at: [4, 30], gives: 'back' },
        sconces: [[17, 28]],
        foes: [
            ['cobble', 22, 5],
            ['flitch', 24, 9],
        ],
        hints: [{ from: 1, to: 13, says: 'back' }],
    },
    {
        id: 'c4',
        name: 'The Sluice',
        area: 'cistern',
        on: [5, 4, 1, 1],
        solid: [
            [0, 0, 28, 2],
            [0, 12, 28, 4],
            [11, 10, 4, 5],
            [11, 2, 4, 4],
        ],
        holes: [
            [6, 12, 5, 3],
            [15, 12, 6, 3],
        ],
        hazards: [
            [6, 14, 5],
            [15, 14, 6],
        ],
        foes: [
            ['cobble', 21, 12],
            ['spoutling', 24, 12],
            ['flitch', 18, 5],
        ],
    },
    {
        id: 'c5',
        name: 'The Font',
        area: 'cistern',
        on: [6, 3, 1, 2],
        solid: [
            [0, 0, 28, 2],
            [0, 28, 28, 4],
            [15, 20, 9, 4],
            [2, 5, 5, 1],
        ],
        holes: [[6, 0, 3, 2]],
        ledges: [
            [9, 25, 4],
            [4, 22, 4],
            [10, 18, 4],
            [3, 15, 4],
            [9, 12, 4],
            [15, 9, 5],
            [9, 6, 3],
        ],
        gates: [{ id: 'gate-font', at: [15, 24, 1, 4] }],
        plates: [{ at: [23, 28, 2], gate: 'gate-font' }],
        levers: [
            { at: [13, 28], gate: 'gate-font' },
            { at: [3, 5], gate: 'hatch-font' },
        ],
        power: { at: [19, 28], gives: 'weight' },
        sconces: [[5, 28]],
        foes: [
            ['cobble', 18, 20],
            ['spoutling', 19, 20],
            ['flitch', 8, 10],
        ],
        hints: [{ from: 16, to: 27, says: 'weight' }],
    },
    {
        id: 'k1',
        name: 'Ashwalk',
        area: 'kiln',
        on: [7, 2, 2, 1],
        solid: [
            [0, 0, 56, 2],
            [0, 12, 56, 4],
            [14, 9, 3, 3],
            [26, 10, 6, 2],
            [43, 8, 3, 4],
            [36, 2, 4, 3],
        ],
        holes: [
            [18, 12, 7, 3],
            [34, 12, 7, 3],
        ],
        ledges: [
            [21, 8, 2],
            [48, 9, 3],
        ],
        hazards: [
            [18, 14, 7],
            [34, 14, 7],
        ],
        foes: [
            ['cobble', 8, 12],
            ['spoutling', 29, 10],
            ['cobble', 48, 12],
            ['flitch', 38, 7],
            ['cobble', 52, 12],
        ],
    },
    {
        id: 'k2',
        name: 'The Flue',
        area: 'kiln',
        on: [9, 2, 1, 2],
        solid: [
            [0, 0, 28, 2],
            [0, 28, 28, 4],
            [0, 12, 8, 3],
            [19, 8, 9, 2],
            [20, 2, 2, 2],
            [12, 21, 6, 2],
            [0, 15, 2, 9],
        ],
        ledges: [
            [11, 14, 4],
            [18, 16, 4],
            [22, 20, 4],
            [21, 25, 4],
            [5, 25, 4],
            [4, 19, 4],
            [13, 10, 3],
        ],
        gates: [{ id: 'gate-flue', at: [20, 4, 1, 4] }],
        plates: [{ at: [13, 10, 2], gate: 'gate-flue' }],
        levers: [{ at: [23, 8], gate: 'gate-flue' }],
        beads: [{ at: [26, 8], id: 'bead-flue' }],
        sconces: [[17, 28]],
        foes: [
            ['flitch', 23, 18],
            ['flitch', 17, 11],
            ['spoutling', 15, 21],
            ['cobble', 10, 28],
        ],
    },
    {
        id: 'k3',
        name: 'The Long Furnace',
        area: 'kiln',
        on: [7, 3, 2, 1],
        solid: [
            [0, 0, 56, 2],
            [0, 12, 56, 4],
            [46, 9, 3, 3],
            [32, 2, 5, 6],
            [18, 9, 5, 3],
            [12, 2, 3, 5],
        ],
        holes: [
            [24, 12, 7, 3],
            [5, 12, 3, 4],
        ],
        hazards: [[24, 14, 7]],
        ledges: [
            [27, 9, 2],
            [5, 12, 3],
        ],
        gates: [{ id: 'gate-hearth', at: [36, 8, 1, 4] }],
        plates: [{ at: [46, 9, 2], gate: 'gate-hearth' }],
        levers: [{ at: [33, 12], gate: 'gate-hearth' }],
        foes: [
            ['cobble', 51, 12],
            ['spoutling', 20, 9],
            ['flitch', 27, 5],
            ['cobble', 13, 12],
            ['cobble', 10, 12],
        ],
    },
    {
        id: 'k4',
        name: 'The Crucible',
        area: 'kiln',
        on: [7, 4, 1, 1],
        solid: [
            [0, 0, 28, 2],
            [0, 12, 28, 4],
            [0, 2, 4, 6],
            [12, 10, 4, 2],
        ],
        holes: [[5, 0, 3, 2]],
        cracked: [{ id: 'crack-crucible', at: [2, 8, 2, 4] }],
        power: { at: [23, 12], gives: 'burst' },
        foes: [
            ['flitch', 10, 5],
            ['cobble', 18, 12],
            ['spoutling', 14, 10],
        ],
        hints: [{ from: 3, to: 27, says: 'burst' }],
    },
    {
        id: 't1',
        name: 'The Cracked Stair',
        area: 'sill',
        on: [4, 0, 1, 2],
        solid: [
            [0, 0, 28, 2],
            [0, 28, 28, 4],
            [21, 23, 7, 5],
            [0, 15, 28, 2],
            [18, 12, 10, 3],
            [6, 2, 2, 13],
        ],
        holes: [[12, 28, 3, 4]],
        ledges: [
            [12, 28, 3],
            [14, 20, 4],
            [8, 19, 4],
        ],
        cracked: [
            { id: 'crack-stair', at: [9, 15, 3, 2] },
            { id: 'crack-niche', at: [6, 11, 2, 4] },
        ],
        beads: [{ at: [3, 15], id: 'bead-niche' }],
        sconces: [[22, 12]],
        foes: [
            ['flitch', 17, 5],
            ['cobble', 24, 12],
            ['cobble', 5, 28],
            ['flitch', 11, 24],
            ['spoutling', 24, 23],
        ],
    },
    {
        id: 't2',
        name: 'The Bell Loft',
        area: 'sill',
        on: [5, 0, 1, 1],
        solid: [
            [0, 0, 28, 1],
            [0, 12, 28, 4],
        ],
        ledges: [
            [4, 8, 4],
            [20, 8, 4],
        ],
        boss: [20, 12],
        arena: [
            [1, 8, 1, 4],
            [26, 8, 1, 4],
        ],
    },
    {
        id: 't3',
        name: 'The Great Lamp',
        area: 'sill',
        on: [6, 0, 1, 1],
        solid: [
            [0, 0, 28, 1],
            [0, 12, 28, 4],
            [13, 11, 8, 1],
            [14, 10, 6, 1],
        ],
        lamp: [17, 10],
    },
]

export const DOORS: readonly Door[] = [
    { way: 'side', x: 56, y: 56, size: 4 },
    { way: 'side', x: 112, y: 56, size: 4 },
    { way: 'side', x: 112, y: 40, size: 4 },
    { way: 'side', x: 140, y: 40, size: 4 },
    { way: 'side', x: 196, y: 40, size: 4 },
    { way: 'side', x: 252, y: 40, size: 4 },
    { way: 'side', x: 252, y: 56, size: 4 },
    { way: 'floor', x: 201, y: 64, size: 3 },
    { way: 'side', x: 196, y: 72, size: 4 },
    { way: 'floor', x: 174, y: 48, size: 3 },
    { way: 'side', x: 168, y: 72, size: 4 },
    { way: 'side', x: 140, y: 72, size: 4 },
    { way: 'floor', x: 132, y: 64, size: 3 },
    { way: 'side', x: 112, y: 88, size: 4 },
    { way: 'side', x: 56, y: 88, size: 4 },
    { way: 'floor', x: 46, y: 64, size: 3 },
    { way: 'floor', x: 124, y: 32, size: 3 },
    { way: 'side', x: 140, y: 8, size: 4 },
    { way: 'side', x: 168, y: 8, size: 4 },
]
