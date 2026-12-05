/**
 * E7.2 Siege: the technique.
 *
 * A tower defense is E4.2's flow field with a player in it. The crowd asks the field where to go, exactly as
 * it does there. What is new is who draws the walls, and why.
 *
 *   A tower is a wall.     Building one changes the map, so the field is solved again and the crowd's path
 *                          bends round it. Nothing tells any agent about the tower.
 *   The path is the weapon. A tower only hurts what is in its range, for as long as it stays there. A longer
 *                          path past the same towers is more time under fire. So the player's real move is
 *                          not "put a gun here" but "make them walk further": two numbers on screen, steps
 *                          from the entrance to the gate, and how many of those steps are in range.
 *   One rule keeps it a game. A wall that would cut the gate off entirely is refused. Checking costs one
 *                          flood of the map (`wouldSeal` in packages/sim/src/flow-field.ts).
 *
 * The rules themselves (waves, money, lives, how a tower picks its target) are `packages/sim/src/siege.ts`,
 * which runs and is tested with no picture at all. This file is the little that sits between a finger and
 * those rules, and the two numbers.
 *
 * The break-it switch makes towers stop being walls. They still shoot; the crowd walks straight through
 * them, the path snaps back to a straight line, and the same towers that were winning lose.
 *
 * A note on `!`: TypeScript cannot prove that a typed-array index is in range, so reads are marked with `!`.
 */
import { UNREACHED, autoBuild, buildTower, sellTower, tickSiege } from '@cutaway/sim'
import type { BuildVerdict, FlowSolver, Siege } from '@cutaway/sim'

/** Ticks between the hands-free player's attempts to build. */
export const AUTOPLAY_EVERY_TICKS = 6

export interface TapResult {
    readonly action: 'built' | 'sold' | 'refused'
    readonly verdict: BuildVerdict
}

/** What a tap on a cell means: sell the tower that is there, or build one if the rules allow. */
export function tapCell(siege: Siege, scratch: FlowSolver, cx: number, cy: number): TapResult {
    if (siege.phase !== 'won' && siege.phase !== 'lost' && sellTower(siege, cx, cy)) {
        return { action: 'sold', verdict: 'ok' }
    }
    const verdict = buildTower(siege, scratch, cx, cy)
    return { action: verdict === 'ok' ? 'built' : 'refused', verdict }
}

/** Why a tower was refused, for a label at the cell. */
export function refusalText(verdict: BuildVerdict, price: number): string {
    switch (verdict) {
        case 'seals': {
            return 'that would seal the gate'
        }
        case 'money': {
            return `a tower costs ${price}`
        }
        case 'edge': {
            return 'not on the entrance or the gate'
        }
        case 'over': {
            return 'the game is over'
        }
        case 'occupied':
        case 'ok': {
            return ''
        }
    }
}

/**
 * The path a walker takes from the entrance: follow the field's arrows to the gate, writing each cell into
 * `out`. Returns how many cells were written. The X-ray draws this line; its length is the headline.
 */
export function tracePath(siege: Siege, out: Int32Array): number {
    const { field } = siege.solver
    const { width } = siege.grid
    let cell = siege.entrance
    let n = 0
    while (n < out.length && field.dist[cell] !== UNREACHED) {
        out[n++] = cell
        if (field.dist[cell] === 0) {
            break
        }
        cell += field.dirY[cell]! * width + field.dirX[cell]!
    }
    return n
}

/** Of the first `count` cells of a path, how many are within range of at least one tower. */
export function stepsUnderFire(siege: Siege, path: Int32Array, count: number): number {
    const { width } = siege.grid
    const rangeSq = siege.config.towerRangeCells ** 2
    let covered = 0
    for (let p = 0; p < count; p++) {
        const cx = path[p]! % width
        const cy = Math.floor(path[p]! / width)
        for (let t = 0; t < siege.towerCount; t++) {
            const dx = (siege.towerCell[t]! % width) - cx
            const dy = Math.floor(siege.towerCell[t]! / width) - cy
            if (dx * dx + dy * dy <= rangeSq) {
                covered += 1
                break
            }
        }
    }
    return covered
}

/** Play `ticks` of the game with the hands-free player: how a capture reaches the middle of a siege. */
export function fastForward(siege: Siege, scratch: FlowSolver, ticks: number, dtS: number): void {
    for (let t = 0; t < ticks; t++) {
        if (t % AUTOPLAY_EVERY_TICKS === 0) {
            autoBuild(siege, scratch)
        }
        tickSiege(siege, dtS)
    }
}
