/**
 * How the hero moves. One function, `stepBody`, steps one body by one frame of 1/60 s. The game calls it, and so do
 * the prover and the bot: what they find out about the rooms is true for the player's own hands.
 *
 * The move that is this game's own: a dash leaves a cast of you behind, in wax, where the dash began. Later the flame
 * can leap back into it (`Power.back`), the cast has weight (`Power.weight`) and it bursts as you leave it
 * (`Power.burst`).
 *
 * Lengths are pixels of the inner picture, times are frames. `x` is the middle of the body, `y` is under its feet.
 */

export const TILE = 16
export const HALF_W = 5
export const BODY_H = 20

export const Cell = { empty: 0, solid: 1, ledge: 2, hazard: 3, cracked: 4, shut: 5 } as const

export const Key = { left: 1, right: 2, down: 4, jump: 8, dash: 16, strike: 32, up: 64 } as const

export const Power = { back: 1, weight: 2, burst: 4 } as const

/** What happened in a step, for sound, dust and the tests. */
export const Did = { jump: 1, land: 2, dash: 4, leave: 8, arrive: 16, bump: 32, hop: 64 } as const

export const RUN = 1.9
const RUN_UP = 0.3
const RUN_STOP = 0.36
const AIR_UP = 0.24
const AIR_STOP = 0.12
/** Faster than a run, after a dash: how quickly that is lost. */
const FAST_GROUND = 0.3
const FAST_AIR = 0.05

const JUMP = 4.75
const RISE = 0.21
const FALL = 0.32
const TOP = 0.7
const FALL_MAX = 5.2
/** A jump let go early keeps this much of its rise. */
const CUT = 0.42
/** Not before the rise has slowed to this, so that the smallest jump is still a jump. */
const CUT_FROM = -JUMP + 5 * RISE

/** Grace: a jump still counts this long after the edge, and this long before the ground. */
const COYOTE = 7
const EARLY = 8
/** The head slips past a corner this far, and a dash climbs a lip this high. */
const SLIP = 5
const LIP = 6

export const DASH_FRAMES = 9
const DASH = 5.2
const DASH_OUT = 2.6
const DASH_JUMP = 3.3
const DASH_REST = 14
const DASH_EARLY = 8

/** How long a cast hangs before it is only a puddle. */
export const CAST_FRAMES = 84
const BACK_FRAMES = 5
const HOP = 3.6

/** How fast one is thrown up out of a hole in the floor of the room above. */
export const THROUGH_FLOOR = -5.7

export interface Grid {
    readonly w: number
    readonly h: number
    readonly cells: Uint8Array
}

export interface Body {
    x: number
    y: number
    vx: number
    vy: number
    face: number
    ground: boolean
    coyote: number
    early: number
    /** The keys of the last frame, to notice a press. */
    held: number
    /** Rising in a jump that can still be cut short. */
    rising: boolean
    dash: number
    charge: boolean
    rest: number
    dashEarly: number
    /** Frames that ledges are ignored, to fall through one. */
    drop: number
    cast: number
    castX: number
    castY: number
    castAir: boolean
    /** Frames left of the leap back into the cast. */
    back: number
}

export function createBody(x: number, y: number): Body {
    return {
        x,
        y,
        vx: 0,
        vy: 0,
        face: 1,
        ground: false,
        coyote: 0,
        early: 0,
        held: 0,
        rising: false,
        dash: 0,
        charge: true,
        rest: 0,
        dashEarly: 0,
        drop: 0,
        cast: 0,
        castX: 0,
        castY: 0,
        castAir: false,
        back: 0,
    }
}

export function cellAt(grid: Grid, col: number, row: number): number {
    // Beyond the room is open: only a door leads there.
    return col < 0 || row < 0 || col >= grid.w || row >= grid.h ? Cell.empty : (grid.cells[row * grid.w + col] ?? 0)
}

export function isSolid(cell: number): boolean {
    return cell === Cell.solid || cell === Cell.cracked || cell === Cell.shut
}

/** Whether a box `halfW` to each side of `x`, standing on `y` and `h` high, touches something solid. */
export function boxHits(grid: Grid, x: number, y: number, halfW: number, h: number): boolean {
    const right = Math.ceil((x + halfW) / TILE) - 1
    const bottom = Math.ceil(y / TILE) - 1
    for (let row = Math.floor((y - h) / TILE); row <= bottom; row++) {
        for (let col = Math.floor((x - halfW) / TILE); col <= right; col++) {
            if (isSolid(cellAt(grid, col, row))) {
                return true
            }
        }
    }
    return false
}

/** Whether feet that go from `y` to `below` meet a ledge, which is solid only from above. */
export function ledgeUnder(grid: Grid, x: number, y: number, below: number, halfW: number): boolean {
    const row = Math.ceil(below / TILE) - 1
    if (y > row * TILE + 0.01) {
        return false
    }
    const right = Math.ceil((x + halfW) / TILE) - 1
    for (let col = Math.floor((x - halfW) / TILE); col <= right; col++) {
        if (cellAt(grid, col, row) === Cell.ledge) {
            return true
        }
    }
    return false
}

/** The hazard is a little smaller than it looks. */
export function inHazard(grid: Grid, x: number, y: number): boolean {
    const row = Math.floor((y - 1) / TILE)
    if (y - row * TILE < 7) {
        return false
    }
    const last = Math.floor((x + 3) / TILE)
    for (let col = Math.floor((x - 3) / TILE); col <= last; col++) {
        if (cellAt(grid, col, row) === Cell.hazard) {
            return true
        }
    }
    return false
}

function toward(value: number, goal: number, by: number): number {
    return value < goal ? Math.min(goal, value + by) : Math.max(goal, value - by)
}

/** Sideways, up to the wall. True when there was one. */
function goSideways(body: Body, grid: Grid, by: number): boolean {
    const to = body.x + by
    if (!boxHits(grid, to, body.y, HALF_W, BODY_H)) {
        body.x = to
        return false
    }
    if (body.dash > 0) {
        const top = (Math.ceil(body.y / TILE) - 1) * TILE
        if (body.y - top <= LIP && !boxHits(grid, to, top, HALF_W, BODY_H)) {
            body.x = to
            body.y = top
            return false
        }
    }
    body.x =
        by > 0
            ? (Math.ceil((to + HALF_W) / TILE) - 1) * TILE - HALF_W
            : (Math.floor((to - HALF_W) / TILE) + 1) * TILE + HALF_W
    return true
}

function goUp(body: Body, grid: Grid): number {
    const to = body.y + body.vy
    if (!boxHits(grid, body.x, to, HALF_W, BODY_H)) {
        body.y = to
        return 0
    }
    for (let slip = 1; slip <= SLIP; slip++) {
        for (const side of [slip, -slip]) {
            if (!boxHits(grid, body.x + side, to, HALF_W, BODY_H)) {
                body.x += side
                body.y = to
                return 0
            }
        }
    }
    body.y = (Math.floor((to - BODY_H) / TILE) + 1) * TILE + BODY_H
    body.vy = 0
    body.rising = false
    return Did.bump
}

function goDown(body: Body, grid: Grid): number {
    const to = body.y + body.vy
    const onLedge = body.drop === 0 && ledgeUnder(grid, body.x, body.y, to, HALF_W)
    if (!onLedge && !boxHits(grid, body.x, to, HALF_W, BODY_H)) {
        body.y = to
        body.ground = false
        return 0
    }
    body.y = (Math.ceil(to / TILE) - 1) * TILE
    const did = body.ground ? 0 : Did.land
    body.ground = true
    body.vy = 0
    return did
}

/** The flame on its way back. Nothing is in its way: it was there a moment ago. */
function leapBack(body: Body): number {
    body.x += (body.castX - body.x) / body.back
    body.y += (body.castY - body.y) / body.back
    body.back -= 1
    if (body.back > 0) {
        return 0
    }
    body.x = body.castX
    body.y = body.castY
    body.cast = 0
    body.vx = 0
    body.vy = body.castAir ? -HOP : 0
    body.rising = false
    body.ground = false
    body.coyote = 0
    body.rest = DASH_REST
    return Did.arrive | (body.castAir ? Did.hop : 0)
}

/** What the dash key does now: a dash away, or the leap back into the cast. */
function answerDash(body: Body, side: number, powers: number): number {
    const canDash = body.charge && body.rest === 0
    const wants = side === 0 ? body.face : side
    if ((powers & Power.back) !== 0 && body.cast > 0) {
        const facesCast = (body.castX - body.x) * wants > 4
        if (facesCast || (!body.ground && !body.charge)) {
            body.back = BACK_FRAMES
            body.dashEarly = 0
            return Did.leave
        }
    }
    if (!canDash) {
        return 0
    }
    body.face = wants
    body.dash = DASH_FRAMES
    body.dashEarly = 0
    body.charge = false
    body.rising = false
    body.vy = 0
    body.cast = CAST_FRAMES
    body.castX = body.x
    body.castY = body.y
    body.castAir = !body.ground
    return Did.dash
}

function dashOn(body: Body, grid: Grid): number {
    if (body.ground && body.early > 0) {
        // Out of a dash along the ground, a jump keeps some of its speed.
        body.dash = 0
        body.rest = DASH_REST
        body.vx = body.face * DASH_JUMP
        return 0
    }
    const wall = goSideways(body, grid, body.face * DASH)
    body.dash -= 1
    if (wall) {
        body.dash = 0
    }
    if (body.dash === 0) {
        body.rest = DASH_REST
        body.vx = wall ? 0 : body.face * DASH_OUT
    }
    if (body.ground) {
        // Follow the ground off its edge.
        body.vy = 0.1
        goDown(body, grid)
        body.vy = 0
    }
    return wall ? Did.bump : 0
}

function countDown(body: Body, pressed: number): void {
    body.early = (pressed & Key.jump) === 0 ? Math.max(0, body.early - 1) : EARLY
    body.dashEarly = (pressed & Key.dash) === 0 ? Math.max(0, body.dashEarly - 1) : DASH_EARLY
    body.rest = Math.max(0, body.rest - 1)
    body.drop = Math.max(0, body.drop - 1)
    body.coyote = body.ground ? COYOTE : Math.max(0, body.coyote - 1)
    if (body.back === 0) {
        body.cast = Math.max(0, body.cast - 1)
    }
}

function runOn(body: Body, side: number): void {
    const fast = Math.abs(body.vx) > RUN && side === Math.sign(body.vx)
    if (fast) {
        body.vx = toward(body.vx, side * RUN, body.ground ? FAST_GROUND : FAST_AIR)
    } else if (side === 0) {
        body.vx = toward(body.vx, 0, body.ground ? RUN_STOP : AIR_STOP)
    } else {
        body.vx = toward(body.vx, side * RUN, body.ground ? RUN_UP : AIR_UP)
    }
}

/** One frame. Changes `body` and says what it did. */
export function stepBody(body: Body, keys: number, grid: Grid, powers: number): number {
    const pressed = keys & ~body.held
    body.held = keys
    countDown(body, pressed)
    if (body.back > 0) {
        return leapBack(body)
    }
    const side = (keys & Key.right ? 1 : 0) - (keys & Key.left ? 1 : 0)
    let did = 0
    if (body.dash === 0) {
        if (side !== 0) {
            body.face = side
        }
        if (body.dashEarly > 0) {
            did |= answerDash(body, side, powers)
            if (body.back > 0) {
                return did
            }
        }
    }
    if (body.dash > 0) {
        did |= dashOn(body, grid)
        if (body.dash > 0 || body.early === 0) {
            if (body.ground) {
                body.charge = body.dash === 0
            }
            return did
        }
    }

    runOn(body, side)
    if (body.ground && (keys & Key.down) !== 0) {
        const row = Math.round(body.y / TILE)
        const onLedge = ledgeUnder(grid, body.x, body.y, body.y + 1, HALF_W)
        if (onLedge && !boxHits(grid, body.x, row * TILE + 1, HALF_W, BODY_H)) {
            body.drop = 6
            body.ground = false
            body.coyote = 0
        }
    }
    if (body.early > 0 && body.coyote > 0) {
        body.early = 0
        body.coyote = 0
        body.ground = false
        body.vy = -JUMP
        body.rising = true
        did |= Did.jump
    }
    if (body.rising && (keys & Key.jump) === 0 && body.vy > CUT_FROM) {
        body.vy *= CUT
        body.rising = false
    }
    if (body.vy >= 0) {
        body.rising = false
    }
    const floats = Math.abs(body.vy) < TOP && (keys & Key.jump) !== 0 && !body.ground
    body.vy = Math.min(FALL_MAX, body.vy + (body.vy < 0 ? RISE : FALL) * (floats ? 0.5 : 1))

    if (goSideways(body, grid, body.vx)) {
        body.vx = 0
    }
    did |= body.vy < 0 ? goUp(body, grid) : goDown(body, grid)
    if (body.ground) {
        body.charge = true
    }
    return did
}
