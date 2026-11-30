import { streetCenterX, streetCenterZ } from '@cutaway/core'
import type { Rng, TownLayout } from '@cutaway/core'

/**
 * The hook's walker: strolls the street grid, turning at intersections, until the viewer
 * takes over. Deterministic: it only ever asks the seeded generator.
 */
export class StreetWalker {
    x: number
    z: number
    /** Yaw in the walk rig's convention: forward is (-sin yaw, -cos yaw). */
    yawRad: number
    speedMPerS = 1.5

    readonly #layout: TownLayout
    readonly #rng: Rng
    #column: number
    #row: number
    #dirX = 1
    #dirZ = 0

    constructor(layout: TownLayout, rng: Rng) {
        this.#layout = layout
        this.#rng = rng
        this.#column = Math.max(0, Math.floor((layout.blocksX - 2) / 2))
        this.#row = Math.max(0, Math.floor((layout.blocksZ - 2) / 2))
        this.x = streetCenterX(layout, this.#column)
        this.z = streetCenterZ(layout, this.#row)
        this.yawRad = Math.atan2(-this.#dirX, -this.#dirZ)
        this.#chooseNext(true)
    }

    /** Pick the next intersection: mostly straight on, sometimes a turn, never off the map. */
    #chooseNext(first: boolean): void {
        const maxColumn = Math.max(0, this.#layout.blocksX - 2)
        const maxRow = Math.max(0, this.#layout.blocksZ - 2)
        const left = [this.#dirZ, -this.#dirX] as const
        const right = [-this.#dirZ, this.#dirX] as const
        const straight = [this.#dirX, this.#dirZ] as const
        const roll = first ? 0 : this.#rng.next()
        const order =
            roll < 0.6 ? [straight, left, right] : roll < 0.8 ? [left, right, straight] : [right, left, straight]
        for (const [dx, dz] of [...order, [-this.#dirX, -this.#dirZ] as const]) {
            const column = this.#column + dx
            const row = this.#row + dz
            if (column < 0 || column > maxColumn || row < 0 || row > maxRow) {
                continue
            }
            this.#dirX = dx
            this.#dirZ = dz
            this.#column = column
            this.#row = row
            return
        }
    }

    step(dtS: number): void {
        const targetX = streetCenterX(this.#layout, this.#column)
        const targetZ = streetCenterZ(this.#layout, this.#row)
        const remaining = Math.abs(targetX - this.x) + Math.abs(targetZ - this.z)
        const distance = this.speedMPerS * dtS
        if (remaining <= distance) {
            this.x = targetX
            this.z = targetZ
            this.#chooseNext(false)
        } else {
            this.x += this.#dirX * distance
            this.z += this.#dirZ * distance
        }
        // Ease the head round the corner instead of snapping.
        const wanted = Math.atan2(-this.#dirX, -this.#dirZ)
        let delta = wanted - this.yawRad
        delta -= Math.round(delta / (Math.PI * 2)) * Math.PI * 2
        this.yawRad += delta * Math.min(1, dtS * 2.2)
    }
}
