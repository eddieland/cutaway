import { createRng } from '@cutaway/core'
import type { Rng } from '@cutaway/core'

// Cell coordinates are also world coordinates. The flag is at (0,0), the sea in negative Z.
export const HALF = 40
export const OFFSHORE = 28
export const WIDTH = 2 * HALF + 1
export const ROWS = OFFSHORE + 21
const SIZE = WIDTH * ROWS
export const FLAG = OFFSHORE * WIDTH + HALF
export const HZ = 30
export const PERIOD = 300
export const BUDGET = 18
export const SPACING = 1.35
export const LOW = -1.3
export type Tool = 'dig' | 'heap' | 'pat' | 'gift'
export type Find = 'stick' | 'shell' | 'stone'
export interface Treasure {
    kind: Find
    x: number
    z: number
}

function field(): Float32Array {
    return new Float32Array(SIZE)
}

export function sample(a: Float32Array, x: number, z: number): number {
    const u = Math.max(0, Math.min(WIDTH - 1.001, x + HALF))
    const v = Math.max(0, Math.min(ROWS - 1.001, z + OFFSHORE))
    const i = Math.floor(u) + Math.floor(v) * WIDTH
    const fx = u % 1
    const fz = v % 1
    return (
        ((a[i] ?? 0) * (1 - fx) + (a[i + 1] ?? 0) * fx) * (1 - fz) +
        ((a[i + WIDTH] ?? 0) * (1 - fx) + (a[i + WIDTH + 1] ?? 0) * fx) * fz
    )
}

function bell(r: number): number {
    return Math.exp(-r * r)
}

export class Beach {
    readonly bed = field()
    readonly loose = field()
    readonly sand = field()
    readonly wet = field()
    readonly water = field()
    readonly foam = field()
    readonly packed = field()
    readonly armor = field()
    readonly gifts: Treasure[] = []
    private readonly rng: Rng
    private readonly finds: Rng
    readonly east = field()
    readonly south = field()
    private readonly level = field()
    private readonly sediment = field()
    private readonly change = field()
    private readonly swell = new Float32Array(WIDTH)
    private lastX = 0
    private lastZ = 0
    private scooping = false
    private readonly delay = new Float32Array(WIDTH)
    score = 0
    tick = 0
    budget = BUDGET
    lost = false
    gift: Find | undefined
    aim = 0
    surf = 0
    hiss = 0

    constructor(seed: number) {
        this.rng = createRng(seed)
        this.finds = this.rng.fork('finds')
        const phase = this.rng.range(0, 6.28)
        const inlet = this.rng.range(-13, 13)
        const slope = this.rng.range(0.068, 0.087)
        // Broad streaks of pale, loose sand cut across firmer ochre banks.
        const soil = this.rng.fork('bars')
        const ridge = soil.range(-8, 8)
        const skew = soil.range(-1.2, 1.2)
        const width = soil.range(2, 6)
        for (let i = 0; i < SIZE; i++) {
            const x = (i % WIDTH) - HALF
            const z = Math.floor(i / WIDTH) - OFFSHORE
            const r2 = x * x + z * z
            const bars =
                0.19 * Math.cos(x * 0.25 + z * 0.13 + phase) +
                0.08 * Math.sin(z * 0.42 - x * 0.21 + phase) -
                0.38 * bell((x - inlet - 3 * Math.sin(z * 0.23)) / 4)
            const h = z * slope + (1 - bell(r2 / 31)) * (bars + this.rng.range(-0.04, 0.04)) + 0.29 * bell(r2 / 42)
            this.loose[i] = bell((x + skew * z - ridge) / width)
            this.bed[i] = h
            this.sand[i] = h
            this.water[i] = Math.max(0, LOW - h)
            this.wet[i] = Math.min(1, Math.max(0, (LOW + 0.48 - h) * 2.8))
        }
        // The keep pins its foundation. Otherwise sediment builds an unbounded spire under the pole.
        this.armor[FLAG] = 1
        this.forecast()
    }

    private forecast(): void {
        this.aim = this.rng.range(-14, 14)
        const spread = this.rng.range(9, 23)
        const amplitude = 3.56 + 0.2 * this.score + 0.05 * Math.max(0, this.score - 4) ** 2
        for (let j = 0; j < WIDTH; j++) {
            const dx = j - HALF - this.aim
            this.swell[j] = amplitude * (0.67 + 0.33 * bell(dx / spread))
            this.delay[j] = Math.round(12 * (1 - bell(dx / 18)) + this.aim * dx * 0.015)
        }
    }

    lift(): void {
        this.scooping = false
    }

    // All input, including the headless players, goes through this brush. A dig casts spoil
    // onto the lip of the cut. Patting binds grains and permits a steeper angle of repose.
    dab(tool: Tool, x: number, z: number): boolean {
        if (
            this.lost ||
            (tool === 'gift' ? !this.gift : !this.budget) ||
            Math.abs(x) > HALF - 4 ||
            z < -22 ||
            z > 15 ||
            x * x + z * z < 25
        ) {
            return false
        }
        // When cutting down the beach, throw the spoil sideways onto the inside bank.
        // Otherwise a long channel immediately fills itself back in.
        const along = this.scooping && Math.abs(z - this.lastZ) > Math.abs(x - this.lastX)
        this.lastX = x
        this.lastZ = z
        this.scooping = tool === 'dig'
        const lipX = along ? (x < 0 ? 3.2 : -3.2) : 0
        const lipZ = along ? 0 : 3.2
        const kind = this.gift
        if (tool === 'gift' && kind) {
            this.gifts.push({ x, z, kind })
            this.gift = undefined
        } else {
            this.budget--
        }
        for (let v = Math.round(z) - 4; v <= Math.round(z) + 5; v++) {
            for (let u = Math.round(x) - 5; u <= Math.round(x) + 5; u++) {
                if (Math.abs(u) > HALF || u * u + v * v < 13) {
                    continue
                }
                const i = FLAG + v * WIDTH + u
                const dx = u - x
                const dz = v - z
                const d = dx * dx + dz * dz
                const f = Math.max(0, 1 - d / 7)
                const base = this.bed[i] ?? 0
                const h = this.sand[i] ?? 0
                if (tool === 'gift') {
                    const rx = kind === 'stick' ? 4 : kind === 'stone' ? 2.8 : 2
                    if ((dx / rx) ** 2 + (dz / (kind === 'stick' ? 1 : 1.6)) ** 2 <= 1) {
                        this.armor[i] = 1
                        this.sand[i] = Math.max(h, base + 1.5)
                    }
                } else if (!(this.armor[i] ?? 0)) {
                    if (tool === 'pat') {
                        this.packed[i] = Math.min(1, (this.packed[i] ?? 0) + f * 1.5)
                    } else {
                        const lip = Math.max(0, 1 - ((dx - lipX) ** 2 + (dz - lipZ) ** 2) / 6)
                        // Fresher, damp spoil holds together. The two quadratic profiles have
                        // nearly equal volume (1.22 × 6 and 1.05 × 7) before clipping.
                        const delta = tool === 'heap' ? 0.65 * f * f : 1.22 * lip * lip - 1.05 * f * f
                        this.sand[i] = Math.max(base - 2.4, Math.min(base + 3.4, h + delta))
                        this.packed[i] = delta === 0 ? (this.packed[i] ?? 0) : tool === 'dig' ? lip * 0.6 : 0
                    }
                }
            }
        }
        return true
    }

    private slump(): void {
        const { sand, packed, armor, loose } = this
        for (let i = WIDTH; i < SIZE - WIDTH; i++) {
            if (armor[i] === 1) {
                continue
            }
            const h = sand[i] ?? 0
            const limit = 0.69 - 0.43 * (loose[i] ?? 0) + 0.64 * (packed[i] ?? 0)
            for (let j = i + 1; j <= i + WIDTH; j += WIDTH - 1) {
                const dh = h - (sand[j] ?? 0)
                if (Math.abs(dh) < 0.26 || armor[j] === 1 || (j === i + 1 && j % WIDTH === 0)) {
                    continue
                }
                const excess = dh > 0 ? dh - limit : dh + 0.69 - 0.43 * (loose[j] ?? 0) + 0.64 * (packed[j] ?? 0)
                if (dh * excess > 0) {
                    sand[i] = (sand[i] ?? 0) - excess * 0.22
                    sand[j] = (sand[j] ?? 0) + excess * 0.22
                }
            }
        }
    }

    private tide(): void {
        let surge = 0
        for (let j = 0; j < WIDTH; j++) {
            const t = (this.tick - 105 - (this.delay[j] ?? 0)) / (68 + Math.max(0, this.score - 5) * 3)
            const crest = Math.abs(t) < 0.5 ? Math.cos(Math.PI * t) ** 2 : 0
            const height = LOW + crest * (this.swell[j] ?? 0)
            this.water[j] = Math.max(0, height - (this.sand[j] ?? 0))
            surge = Math.max(surge, crest)
        }
        this.surf = surge
    }

    // Inertial pipes. One signed discharge per shared face. The surface gradient accelerates
    // water and the higher bed acts as a sill. No water can be drawn out of a dry cell.
    private flux(i: number, j: number, old: number): number {
        const a = this.level[i] ?? 0
        const b = this.level[j] ?? 0
        const difference = a - b
        const head =
            difference > 0 ? Math.min(difference, this.water[i] ?? 0) : Math.max(difference, -(this.water[j] ?? 0))
        const flow = old * 0.946 + 0.19 * head
        const depth = flow > 0 ? (this.water[i] ?? 0) : (this.water[j] ?? 0)
        return Math.min(depth * 0.6, Math.max(-depth * 0.6, flow))
    }

    private flow(): void {
        const { sand, level, water, east, south, wet, foam, packed, armor, bed, sediment, change } = this
        for (let i = 0; i < SIZE; i++) {
            level[i] = (sand[i] ?? 0) + (water[i] ?? 0)
        }
        for (let i = 0; i < SIZE - WIDTH; i++) {
            if (water[i] === 0 && water[i + 1] === 0 && water[i + WIDTH] === 0) {
                east[i] = 0
                south[i] = 0
                continue
            }
            if (i % WIDTH !== WIDTH - 1) {
                east[i] = this.flux(i, i + 1, east[i] ?? 0)
            }
            south[i] = this.flux(i, i + WIDTH, south[i] ?? 0)
        }
        // Scale all outgoing faces together so the donor cannot go negative, even at a fork.
        for (let i = 0; i < SIZE; i++) {
            const d = water[i] ?? 0
            if (!d) {
                continue
            }
            const r = east[i] ?? 0
            const l = east[i - 1] ?? 0
            const b = south[i] ?? 0
            const t = south[i - WIDTH] ?? 0
            const out = Math.max(0, r) - Math.min(0, l) + Math.max(0, b) - Math.min(0, t)
            if (out > d) {
                const k = d / out
                if (r > 0) {
                    east[i] = r * k
                }
                if (l < 0) {
                    east[i - 1] = l * k
                }
                if (b > 0) {
                    south[i] = b * k
                }
                if (t < 0) {
                    south[i - WIDTH] = t * k
                }
            }
        }
        let runoff = 0
        change.fill(0)
        for (let i = WIDTH; i < SIZE; i++) {
            const d = water[i] ?? 0
            const r = east[i] ?? 0
            const l = east[i - 1] ?? 0
            const b = south[i] ?? 0
            const t = south[i - WIDTH] ?? 0
            if (!d && !r && !l && !b && !t && wet[i] === 0) {
                continue
            }
            const delta = l - r + t - b
            const next = Math.max(0, d + delta - 0.0025)
            water[i] = next
            wet[i] = next > 0.01 ? 1 : Math.max(0, (wet[i] ?? 0) - 0.0016)
            foam[i] = Math.max(0, (foam[i] ?? 0) - 0.009)
            if (!next && !d) {
                if (armor[i] !== 1) {
                    sand[i] = (sand[i] ?? 0) + (sediment[i] ?? 0)
                    sediment[i] = 0
                }
                continue
            }
            const speed = (Math.abs(l + r) + Math.abs(b + t)) * 0.5
            if (next < 0.25 && delta > 0.007) {
                foam[i] = Math.min(1, (foam[i] ?? 0) + delta * 5 + 0.08)
            }
            if (i < WIDTH * 9) {
                continue
            }
            runoff += speed
            // Moving water scours loose grains. Suspended load settles in slack pools
            // and is advected to the next cell in the dominant direction of discharge.
            const h = sand[i] ?? 0
            const raised = Math.max(0, h - (bed[i] ?? 0))
            const capacity = speed * (0.1 + raised * (0.43 + 1.8 * (this.loose[i] ?? 0)))
            const load = sediment[i] ?? 0
            const erode =
                armor[i] === 1
                    ? 0
                    : Math.min(
                          Math.max(0, h - (bed[i] ?? 0) + 0.34),
                          Math.max(0, capacity - load) * 0.22 * (1 - 0.87 * (packed[i] ?? 0)),
                      )
            const settle = armor[i] === 1 ? 0 : Math.max(0, load - capacity) * 0.12
            sand[i] = h - erode + settle
            const carried = load + erode - settle
            const horizontal = Math.abs(r + l) > Math.abs(b + t)
            const to = i + (horizontal ? Math.sign(r + l) : WIDTH * Math.sign(b + t))
            const offBeach = horizontal && Math.floor(to / WIDTH) !== Math.floor(i / WIDTH)
            const amount = carried * Math.min(0.5, speed / (0.01 + d))
            sediment[i] = carried - amount
            if (!offBeach && to >= 0 && to < SIZE) {
                change[to] = (change[to] ?? 0) + amount
            }
        }
        for (let i = 0; i < SIZE; i++) {
            sediment[i] = (sediment[i] ?? 0) + (change[i] ?? 0)
        }
        this.hiss = Math.min(1, runoff / 90)
    }

    step(): void {
        if (this.lost) {
            return
        }
        this.tide()
        if (this.tick % 3 === 0) {
            this.slump()
        }
        this.flow()
        this.tick++
        if ((this.water[FLAG] ?? 0) > 0.12) {
            this.lost = true
        } else if (this.tick === PERIOD) {
            this.lift()
            this.score++
            this.tick = 0
            this.budget = BUDGET
            if (this.score % 2 === 0) {
                const find = (['stick', 'shell', 'stone'] as const)[this.finds.int(3)]
                this.gift ??= find
            }
            this.forecast()
        }
    }
}
