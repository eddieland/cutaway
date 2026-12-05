/**
 * The tracks a sand table's magnet drives the ball along. Each is a closed curve on the unit disk, as a
 * function of one angle-like parameter; the ball walks it at a steady speed. Nothing here is the lesson: a
 * real table reads the same curves from a file of (angle, radius) pairs.
 */

import { BALL_RADIUS_CELLS, GRID, TABLE_RADIUS_CELLS } from './technique.ts'

export const TRACKS = ['star', 'rose', 'spiral'] as const
export type Track = (typeof TRACKS)[number]

export function isTrack(value: string): value is Track {
    return value === 'star' || value === 'rose' || value === 'spiral'
}

/** The ball's center stays this far inside the table, so the sand it pushes always lands on the table. */
const REACH_CELLS = TABLE_RADIUS_CELLS - BALL_RADIUS_CELLS - 3
const CENTER = (GRID - 1) / 2
/** Turns of the spiral from the middle to the rim: one groove per ball width. */
const SPIRAL_TURNS = REACH_CELLS / (BALL_RADIUS_CELLS * 2)

/** A point of the track, in cells. Written into, never allocated per call. */
export interface TrackPoint {
    x: number
    y: number
}

/** The point at parameter `u` on the unit disk, scaled to the table. */
export function trackPoint(track: Track, u: number, out: TrackPoint): TrackPoint {
    let px: number
    let py: number
    if (track === 'star') {
        // A spirograph: a wheel of radius 3 rolling inside a ring of 8, pen 5 from its hub. Eight points,
        // every stroke through the middle.
        px = (5 * Math.cos(u) + 5 * Math.cos((5 / 3) * u)) / 10
        py = (5 * Math.sin(u) - 5 * Math.sin((5 / 3) * u)) / 10
    } else if (track === 'rose') {
        // A rose of seven petals drawn over four turns, so they overlap like a dahlia.
        const r = Math.cos((7 / 4) * u)
        px = r * Math.cos(u)
        py = r * Math.sin(u)
    } else {
        // Out from the middle to the rim and back, a groove a ball wide: the pattern that erases the table.
        const phase = (u / (2 * Math.PI * SPIRAL_TURNS)) % 2
        const r = phase < 1 ? phase : 2 - phase
        px = r * Math.cos(u)
        py = r * Math.sin(u)
    }
    out.x = CENTER + px * REACH_CELLS
    out.y = CENTER + py * REACH_CELLS
    return out
}

const ahead: TrackPoint = { x: 0, y: 0 }
const here: TrackPoint = { x: 0, y: 0 }

/** The parameter a distance of `cells` further along the track. Steady speed, whatever the curve does. */
export function advance(track: Track, u: number, cells: number): number {
    const probe = 1e-3
    let at = u
    // Two half steps, each scaled by how fast the curve moves there.
    for (let i = 0; i < 2; i++) {
        trackPoint(track, at, here)
        trackPoint(track, at + probe, ahead)
        const speed = Math.max(1e-6, Math.hypot(ahead.x - here.x, ahead.y - here.y) / probe)
        at += cells / 2 / speed
    }
    return at
}
