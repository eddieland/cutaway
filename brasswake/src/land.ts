import { longPath, westBed } from './west/places.ts'
import { fabric } from './materials.ts'
import { Mesh, clamp, dice, shade } from './mesh.ts'
import type { Point } from './mesh.ts'

export const radius = 72
const stride = 2 * radius + 1
const count = stride ** 2
export const index = (x: number, z: number) => Math.round(x) + radius + (Math.round(z) + radius) * stride
export const east = (i: number) => (i % stride) - radius
export const south = (i: number) => Math.floor(i / stride) - radius
export const river = (x: number) => 28 + 4 * Math.sin(x * 0.126)
export const places = [
    { id: 'town', name: 'Bellwick', x: 0, z: 4, yaw: 0 },
    { id: 'frost', name: 'Crownfrost', x: 0, z: -27, yaw: 0.079 },
    { id: 'dunes', name: 'Ochre Reach', x: 35, z: 0, yaw: 1.58 },
    { id: 'fen', name: 'Lantern Fen', x: 24, z: 40, yaw: 2.13 },
    { id: 'cinder', name: 'Cinder Scar', x: -14, z: 36, yaw: -2.12 },
    { id: 'wood', name: 'Brambleholt', x: -37, z: 0, yaw: -1.64 },
]
export function region(x: number, z: number) {
    if (Math.max(Math.abs(x), Math.abs(z)) < 23) {
        return 0
    }
    if (z < -Math.abs(x) * 0.78) {
        return 1
    }
    if (z > river(x) - 2 || z > Math.abs(x) * 0.71) {
        return x > 0 ? 3 : 4
    }
    return x > 0 ? 2 : 5
}
// Two level landings west of Cairnback. The track turns twice below them.
export function saltRoad(z: number) {
    return -7 * clamp((-z - 28) / 7) - 3 * clamp((-z - 43) / 4)
}
export function landing(x: number, z: number) {
    return z <= -30 && z >= -58 && Math.abs(x - saltRoad(z)) < 6
}
function road(x: number, z: number) {
    const a = Math.abs(x)
    const b = Math.abs(z)
    const worn = ((x * 71 + z * 131) & 7) < 3
    return (
        a + b < (worn ? 12 : 11) ||
        a < (worn ? 2.1 : 1.9) ||
        b < (worn ? 2.3 : 1.9) ||
        (z > 30 && Math.abs(z - 39) < 2.1 && a < 36)
    )
}
const pigments = [0x71802d, 0xaec3c8, 0xcf9043, 0x638449, 0x70534a, 0x5a7228]
const water = 0x247dad
export class Land {
    color = new Uint32Array(count)
    floor = new Float32Array(count)
    blocked = new Uint8Array(count)
    wet = new Uint8Array(count)
    paving = new Mesh()
    constructor() {
        const roll = dice(163)
        for (let i = 0; i < count; i++) {
            const x = east(i)
            const z = south(i)
            const v = region(x, z)
            const r = Math.max(Math.abs(x), Math.abs(z))
            const hills = Math.sin(x * 0.27) * Math.cos(z * 0.19) + Math.sin(z * 0.35 + x * 0.24) * 0.44
            const bank = Math.abs(z - river(x))
            const mire = v === 3 && hills < 0.18 && !road(x, z)
            const stream = bank < 3.3 || mire || r >= 70
            const path = road(x, z)
            const bridge = stream && Math.abs(x) <= 2 && bank < 4
            const h =
                (1.75 + 1.2 * hills + roll() * 0.27 + Math.max(0, -z - 32) * 0.18 + Math.max(0, r - 56) * 0.49) *
                clamp((r - 21) / 10) *
                clamp((bank - 3) * 0.32)
            this.floor[i] = stream && !bridge ? -0.6 : h + (r <= 21 ? (roll() - 0.5) * (path ? 0.042 : 0.123) : 0)
            // The salt road crests just above the north parapet, then joins the existing snow line.
            if (z < -19 && z > -36 && Math.abs(x) < 8) {
                const crown = 5.12 * clamp((-z - 19) / 6) * clamp((z + 36) / 6) * clamp((8 - Math.abs(x)) / 5)
                this.floor[i] = Math.max(crown, this.floor[i] ?? 0)
            }
            // A shoulder beside the salt cart leads west from the gate.
            if (x < -3 && x >= -11 && z < -21 && z >= -33) {
                const shoulder = Math.min(clamp((x + 11) / 3), clamp((-z - 21) / 4))
                this.floor[i] = Math.max(this.floor[i] ?? 0, 4.9 * shoulder)
            }
            const verge = Math.abs(x - saltRoad(z))
            const bed = clamp((-z - 29) / 5) * clamp((z + 62) / 5) * clamp((9 - verge) / 4)
            if (bed > 0) {
                const level = 5.8 + 2.1 * clamp((-z - 44) / 3)
                this.floor[i] = (this.floor[i] ?? 0) * (1 - bed) + level * bed
            }
            // A windward bank behind the Well. Keep the ridge in Ochre
            // Reach, leaving the paving, the hollow and the road level.
            if (x > 27 && x < 62 && z < -15 && z > -32 && v === 2) {
                const crest = 23 + 1.8 * Math.sin(x * 0.33)
                const rise = clamp(1 - Math.abs(z + crest) / 7)
                const taper = clamp((x - 27) / 8) * clamp((62 - x) / 9) * clamp((x * 0.78 + z) / 5)
                this.floor[i] = (this.floor[i] ?? 0) + (6.2 + 1.1 * Math.sin(x * 0.45)) * rise * taper
            }
            const eastRoad = clamp((x - 22) / 5) * clamp((47 - x) / 6) * clamp((10 - Math.abs(z)) / 3)
            if (eastRoad) this.floor[i] = (this.floor[i] ?? 0) * (1 - eastRoad) + 1.72 * eastRoad
            if (westBed(x, z)) {
                const slope = clamp((-x - 23) / 7) * clamp((x + 65) / 5) * clamp((z + 12) / 3) * clamp((7 - z) / 3)
                const grade = 1.3 + 2.05 * clamp((-x - 38) / 11) + 0.48 * clamp((-z - 2) / 6)
                this.floor[i] = (this.floor[i] ?? 0) * (1 - slope) + grade * slope
            }
            this.blocked[i] = Number((stream && !bridge) || r >= 69)
            this.wet[i] = Number(stream && !bridge)
            const base = path ? (r < 17 ? 0xb49a70 : v === 1 ? 0x8e8e89 : 0xa48455) : (pigments[v] ?? 0)
            const track = landing(x, z) && verge < 2.4
            const ground = stream ? (bridge ? 0x88542c : water) : h > 6 && v === 1 ? 0xe8ece9 : base
            const trail = longPath(x, z)
            const c = eastRoad === 1 && !path ? 0x91933d : trail ? 0xae8c60 : track ? (z > -46 ? 0x81979c : 0xa98c75) : ground
            this.color[i] = shade(c, stream ? 1 : 0.86 + roll() * 0.29 + hills * (path ? 0.05 : 0.115))
        }
        const m = this.paving
        for (let z = -radius; z < radius; z++) {
            for (let x = -radius; x < radius; x++) {
                const i = index(x, z)
                const a: Point = [x, this.floor[i] ?? 0, z]
                const b: Point = [x + 1, this.floor[i + 1] ?? 0, z]
                const c: Point = [x + 1, this.floor[i + 1 + stride] ?? 0, z + 1]
                const d: Point = [x, this.floor[i + stride] ?? 0, z + 1]
                const ca = this.color[i] ?? 0
                const cb = this.color[i + 1] ?? 0
                const cc = this.color[i + stride + 1] ?? 0
                const cd = this.color[i + stride] ?? 0
                const v = region(x + 0.5, z + 0.5)
                if (
                    this.wet[i] === 1 &&
                    this.wet[i + 1] === 1 &&
                    this.wet[i + stride + 1] === 1 &&
                    this.wet[i + stride] === 1
                ) {
                    m.part = 4
                    m.surface = fabric.plain
                    m.quad(a, b, c, d, water)
                } else {
                    m.part = 11
                    m.surface = v === 1 ? fabric.snow : v === 2 ? fabric.sand : v === 4 ? fabric.ash : fabric.grass
                    m.quad(a, b, c, d, ca, cb, cc, cd)
                }
            }
        }
        m.surface = fabric.plain
        m.part = 4
        m.quad([-230, -0.63, -230], [230, -0.63, -230], [230, -0.63, 230], [-230, -0.63, 230], water)
    }
    height(x: number, z: number) {
        const i = index(Math.floor(x), Math.floor(z))
        const dx = x - Math.floor(x)
        const dz = z - Math.floor(z)
        const mid = dx > dz ? i + 1 : i + stride
        return (
            (this.floor[i] ?? 0) * (1 - Math.max(dx, dz)) +
            (this.floor[mid] ?? 0) * Math.abs(dx - dz) +
            (this.floor[i + stride + 1] ?? 0) * Math.min(dx, dz)
        )
    }
    fence(x: number, z: number, w: number, d: number) {
        for (let a = Math.ceil(x - w); a <= x + w; a++) {
            for (let b = Math.ceil(z - d); b <= z + d; b++) {
                this.blocked[index(a, b)] = 1
            }
        }
    }
    // One outward flood gives every resident a return route. User clicks reuse the queue and parent table.
    queue = new Int32Array(count)
    parent = new Int32Array(count)
    flood(start: number) {
        this.parent.fill(-1)
        this.parent[start] = start
        this.queue[0] = start
        let end = 1
        for (let i = 0; i < end; i++) {
            const p = this.queue[i] ?? 0
            for (let j = 0; j < 4; j++) {
                const n = p + (j === 0 ? 1 : j === 1 ? -1 : j === 2 ? stride : -stride)
                if (this.parent[n] === -1 && this.blocked[n] === 0) {
                    this.parent[n] = p
                    this.queue[end++] = n
                }
            }
        }
    }
    route(x: number, z: number, start: number) {
        let best = start
        let score = Infinity
        let approach = Infinity
        for (let k = 0; k <= radius * 2; k++) {
            for (let dx = -k; dx <= k; dx++) {
                for (let dz = -k; dz <= k; dz += Math.abs(dx) === k ? 1 : k * 2) {
                    const i = index(x + dx, z + dz)
                    if (Math.abs(east(i) - x) > k || (this.parent[i] ?? -1) < 0) {
                        continue
                    }
                    const d = (east(i) - x) ** 2 + (south(i) - z) ** 2
                    const a = (east(i) - east(start)) ** 2 + (south(i) - south(start)) ** 2
                    if (d < score || (d === score && a < approach)) {
                        approach = a
                        best = i
                        score = d
                    }
                }
            }
            if (score <= (k + 1) ** 2) {
                break
            }
        }
        const path = [best]
        while (best !== start) {
            best = this.parent[best] ?? start
            path.push(best)
        }
        return path.toReversed()
    }
}
