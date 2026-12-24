/** The eight corners. Each has one idea, and the numbers are chosen so that the idea is what costs time. */
import { smooth } from './corner.ts'
import type { CornerSpec, Piece } from './corner.ts'

/** A bend that eases in, holds and eases out. `turn` is in degrees, left positive. */
function bend(radiusM: number, turn: number, easeM: number): Piece[] {
    const k = Math.sign(turn) / radiusM
    const holdM = Math.round((Math.abs(turn) * Math.PI * radiusM) / 180 - easeM)
    return [
        [easeM, 0, k],
        [holdM, k, k],
        [easeM, k, 0],
    ]
}

function straight(lengthM: number): Piece {
    return [lengthM, 0, 0]
}

/** A smooth hill of the given height, centered on a place. */
function hill(s: number, middleM: number, halfM: number, heightM: number): number {
    const t = Math.min(1, Math.abs(s - middleM) / halfM)
    return heightM * (0.5 + 0.5 * Math.cos(Math.PI * t))
}

function sum(pieces: readonly Piece[]): number {
    return pieces.reduce((total, piece) => total + piece[0], 0)
}

function build(
    spec: Omit<CornerSpec, 'pieces' | 'turnInM' | 'turnOutM'>,
    before: number,
    turns: readonly Piece[],
    after: number,
): CornerSpec {
    return {
        ...spec,
        pieces: [straight(before), ...turns, straight(after)],
        turnInM: before,
        turnOutM: before + sum(turns),
    }
}

export const CORNERS: readonly CornerSpec[] = [
    // Use all the road: outside, inside, outside.
    build({ id: 'elbow', name: 'The Elbow', startSpeed: 47, startN: 2.5 }, 135, bend(32, -90, 14), 125),
    // Slow in, early gas out: the straight after it is the prize.
    build({ id: 'goat', name: 'Goat Turn', startSpeed: 48, startN: -2.5 }, 150, bend(14, 178, 10), 135),
    // Hardly any brake: a breath, and trust.
    build({ id: 'wheat', name: 'Long Wheat', startSpeed: 56, startN: 2.5 }, 130, bend(112, -72, 34), 150),
    // It tightens: wait for the second half.
    build(
        { id: 'shell', name: 'The Shell', startSpeed: 48, startN: -2.5 },
        115,
        [
            [30, 0, 1 / 62],
            [28, 1 / 62, 1 / 50],
            [36, 1 / 50, 1 / 19],
            [16, 1 / 19, 1 / 19],
            [12, 1 / 19, 0],
        ],
        125,
    ),
    // Two that belong together: give the first away to own the second.
    build(
        { id: 'sisters', name: 'Two Sisters', startSpeed: 47, startN: -2 },
        115,
        [...bend(40, 58, 14), straight(4), ...bend(26, -92, 12)],
        125,
    ),
    // The road falls away just where one wants to turn: do the slowing before.
    build(
        {
            id: 'leap',
            name: 'Leap of Faith',
            startSpeed: 49,
            startN: 2.5,
            height: (s) => hill(s, 146, 78, 7.6) - 3 * smooth(170, 260, s),
        },
        150,
        bend(46, -76, 16),
        125,
    ),
    // Rain: the usual line is polished and slick, the rough outside still holds.
    build(
        {
            id: 'lantern',
            name: 'Lantern Rain',
            startSpeed: 42,
            startN: -2.5,
            grip: (s, n) => {
                // The dark band everyone drives on: outside, across to the inside, out again.
                const inBend = smooth(105, 150, s) * (1 - smooth(168, 215, s))
                const band = -3.4 + 7.4 * inBend
                const away = Math.abs(n - band)
                return 0.7 - 0.24 * (1 - smooth(1.4, 2.6, away))
            },
        },
        130,
        bend(27, 98, 12),
        120,
    ),
    // A bowl: the wall holds you, if you are high enough and early enough to lean on it.
    build(
        {
            id: 'bowl',
            name: 'The Bowl',
            startSpeed: 50,
            startN: -2,
            bank: (s) => -0.42 * smooth(105, 150, s) * (1 - smooth(208, 250, s)),
        },
        130,
        bend(33, 165, 20),
        120,
    ),
]
