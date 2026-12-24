/**
 * A corner as numbers: a center line sampled every meter, with its bend, height, bank and grip. Positions along it are
 * `s` (meters driven down the middle) and `n` (meters left of the middle). No DOM and no three, so that the solver in
 * tools/one-corner drives exactly the road the player does.
 */

/** Half the road, white line to white line. A car whose middle is past this is off. */
export const HALF_ROAD_M = 5.5
const GRAVITY = 9.81

/** Length in meters, bend at its start and at its end in 1/m (left is positive). */
export type Piece = readonly [lengthM: number, bendIn: number, bendOut: number]

export interface CornerSpec {
    readonly id: string
    readonly name: string
    readonly pieces: readonly Piece[]
    readonly startSpeed: number
    /** Meters left of the middle at the start: where a careful driver would already be. */
    readonly startN: number
    /** Where the bend itself begins and ends, for the camera and the coach. */
    readonly turnInM: number
    readonly turnOutM: number
    /** Height of the road, and its side slope (left side up is positive), by distance. */
    readonly height?: (s: number) => number
    readonly bank?: (s: number) => number
    /** Tire grip by place, 1 is a dry road. */
    readonly grip?: (s: number, n: number) => number
}

export interface Corner {
    readonly spec: CornerSpec
    readonly lengthM: number
    readonly x: Float32Array
    readonly y: Float32Array
    readonly heading: Float32Array
    readonly bend: Float32Array
    readonly height: Float32Array
    readonly grade: Float32Array
    /** How fast the grade changes: negative over a crest, where the car goes light. */
    readonly dip: Float32Array
    readonly bank: Float32Array
}

export function smooth(from: number, to: number, value: number): number {
    const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
    return t * t * (3 - 2 * t)
}

export function layCorner(spec: CornerSpec): Corner {
    // A little road past the finish, so that nothing ends in view.
    const lengthM = spec.pieces.reduce((sum, piece) => sum + piece[0], 0)
    const count = lengthM + 260
    const make = (): Float32Array => new Float32Array(count)
    const corner: Corner = {
        spec,
        lengthM,
        x: make(),
        y: make(),
        heading: make(),
        bend: make(),
        height: make(),
        grade: make(),
        dip: make(),
        bank: make(),
    }
    let i = 0
    for (const [pieceM, bendIn, bendOut] of spec.pieces) {
        for (let m = 0; m < pieceM; m++) {
            corner.bend[i] = bendIn + ((bendOut - bendIn) * m) / pieceM
            i += 1
        }
    }
    const heightAt = (s: number): number => spec.height?.(s) ?? 0
    let heading = 0
    let x = 0
    let y = 0
    for (let s = 0; s < count; s++) {
        corner.x[s] = x
        corner.y[s] = y
        corner.heading[s] = heading
        const bend = corner.bend[s] ?? 0
        x += Math.cos(heading + bend / 2)
        y += Math.sin(heading + bend / 2)
        heading += bend
        corner.height[s] = heightAt(s)
        corner.grade[s] = (heightAt(s + 1) - heightAt(s - 1)) / 2
        corner.dip[s] = heightAt(s + 1) - 2 * heightAt(s) + heightAt(s - 1)
        corner.bank[s] = spec.bank?.(s) ?? 0
    }
    return corner
}

/** A table of one number a meter, read between its entries. */
export function readAt(table: Float32Array, s: number): number {
    const place = Math.min(table.length - 1.001, Math.max(0, s))
    const i = Math.floor(place)
    const a = table[i] ?? 0
    return a + ((table[i + 1] ?? 0) - a) * (place - i)
}

/** Where a point of the road is: `s` along, `n` left of the middle. */
export function placeOnRoad(corner: Corner, s: number, n: number): { x: number; y: number; z: number } {
    const heading = readAt(corner.heading, s)
    return {
        x: readAt(corner.x, s) - Math.sin(heading) * n,
        y: readAt(corner.y, s) + Math.cos(heading) * n,
        z: readAt(corner.height, s) + n * readAt(corner.bank, s),
    }
}

/** Weight per kilogram on the tires here: less over a crest, more in a dip. */
export function weightAt(corner: Corner, s: number, speed: number): number {
    return Math.max(1, GRAVITY + readAt(corner.dip, s) * speed * speed)
}

export function gripAt(corner: Corner, s: number, n: number): number {
    const edge = Math.abs(n)
    const road = corner.spec.grip?.(s, n) ?? 1
    // Past the curb there is grass.
    return road + (Math.min(road, 0.5) - road) * smooth(HALF_ROAD_M + 0.4, HALF_ROAD_M + 1.4, edge)
}
