import { tileToWorldX, tileToWorldZ } from '@cutaway/core'
import type { Dungeon, Rng } from '@cutaway/core'

/** A walk through the dungeon as straight legs between waypoints, in metres. */
export interface Tour {
    readonly x: Float32Array
    readonly z: Float32Array
    readonly count: number
}

/**
 * Plan the hook's walk: from room to room along corridors, preferring rooms seen least. Each
 * hop is three straight legs (to the doorway, down the corridor, to the next room's middle),
 * and every leg stays on the floor because rooms and corridors are rectangles.
 */
export function planTour(dungeon: Dungeon, rng: Rng, hops: number): Tour {
    const { rooms, corridors } = dungeon
    const doors: number[][] = rooms.map(() => [])
    corridors.forEach((corridor, k) => {
        doors[corridor.a]?.push(k)
        doors[corridor.b]?.push(k)
    })
    const visits = new Uint32Array(rooms.length)
    const x: number[] = []
    const z: number[] = []
    const middle = (r: number): void => {
        const room = rooms[r]
        if (room !== undefined) {
            x.push(tileToWorldX(dungeon, (room.x0 + room.x1) / 2))
            z.push(tileToWorldZ(dungeon, (room.z0 + room.z1) / 2))
        }
    }
    let at = 0
    middle(at)
    for (let hop = 0; hop < hops; hop++) {
        visits[at] = (visits[at] ?? 0) + 1
        const ways = doors[at] ?? []
        if (ways.length === 0) {
            break
        }
        // The least-visited neighbour; the generator breaks ties.
        let best = -1
        let bestScore = Infinity
        for (const k of ways) {
            const corridor = corridors[k]
            const other = corridor?.a === at ? corridor.b : (corridor?.a ?? at)
            const score = (visits[other] ?? 0) + rng.next() * 0.9
            if (score < bestScore) {
                bestScore = score
                best = k
            }
        }
        const corridor = corridors[best]
        if (corridor === undefined) {
            break
        }
        const forward = corridor.a === at
        // Half a tile inside each room, on the corridor's own line.
        const nearX = corridor.alongX ? corridor.x0 - 0.5 : corridor.x0 + 0.5
        const nearZ = corridor.alongX ? corridor.z0 + 0.5 : corridor.z0 - 0.5
        const farX = corridor.alongX ? corridor.x1 + 0.5 : corridor.x0 + 0.5
        const farZ = corridor.alongX ? corridor.z0 + 0.5 : corridor.z1 + 0.5
        x.push(tileToWorldX(dungeon, forward ? nearX : farX), tileToWorldX(dungeon, forward ? farX : nearX))
        z.push(tileToWorldZ(dungeon, forward ? nearZ : farZ), tileToWorldZ(dungeon, forward ? farZ : nearZ))
        at = forward ? corridor.b : corridor.a
        middle(at)
    }
    return { x: new Float32Array(x), z: new Float32Array(z), count: x.length }
}

/** Follows a tour at walking pace, turning to face each leg before striding down it. */
export class TourWalker {
    x: number
    z: number
    yawRad = 0
    speedMPerS = 1.5
    turnRadPerS = 2.4

    readonly #tour: Tour
    #next = 1
    #direction = 1

    constructor(tour: Tour) {
        this.#tour = tour
        this.x = tour.x[0] ?? 0
        this.z = tour.z[0] ?? 0
        this.yawRad = this.#bearing()
    }

    /** The yaw that faces the next waypoint. A walk rig's forward is (-sin yaw, -cos yaw). */
    #bearing(): number {
        const dx = (this.#tour.x[this.#next] ?? this.x) - this.x
        const dz = (this.#tour.z[this.#next] ?? this.z) - this.z
        return Math.hypot(dx, dz) < 1e-6 ? this.yawRad : Math.atan2(-dx, -dz)
    }

    step(dtS: number): void {
        const tour = this.#tour
        if (tour.count < 2) {
            return
        }
        // Turn the short way round toward the next waypoint.
        let turn = this.#bearing() - this.yawRad
        turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2
        const most = this.turnRadPerS * dtS
        this.yawRad += Math.min(most, Math.max(-most, turn))
        // Stride only once roughly facing the way: no walking sideways through a door.
        const facing = Math.max(0, Math.cos(turn))
        const dx = (tour.x[this.#next] ?? this.x) - this.x
        const dz = (tour.z[this.#next] ?? this.z) - this.z
        const left = Math.hypot(dx, dz)
        const stride = this.speedMPerS * dtS * facing ** 3
        if (left <= stride) {
            this.x += dx
            this.z += dz
            // At the end of the tour, turn round and walk it backwards.
            if (this.#next + this.#direction < 0 || this.#next + this.#direction >= tour.count) {
                this.#direction = -this.#direction
            }
            this.#next += this.#direction
        } else {
            this.x += (dx / left) * stride
            this.z += (dz / left) * stride
        }
    }
}
