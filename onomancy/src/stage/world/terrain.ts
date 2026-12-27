import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three'

import { clamp01, lerp, smoothstep } from '../core/rng.ts'
import { noise2 } from './mold.ts'

export type PlaceId =
    | 'meadow'
    | 'jar'
    | 'house'
    | 'barn'
    | 'trough'
    | 'pond'
    | 'haul'
    | 'leap'
    | 'ponder'
    | 'swim'
    | 'balance'
    | 'brace'
    | 'orchard'
    | 'gate'
    | 'ring'
    | 'bowl'

/** Where an animal stands to use a place, and the way it then looks (0 is +z). `radius` is the room it has. */
export interface Place {
    x: number
    z: number
    heading: number
    radius: number
}

/** Where the things themselves are. +z is toward the default camera, +x to the right. */
export const SITE = {
    house: { x: -2.5, z: -10.6, turn: 0.17 },
    armchair: { x: -4.75, z: -8.5, turn: 0.42 },
    jar: { x: 2.05, z: -7.5, turn: -0.2 },
    garden: { x: 1.75, z: -12, turn: 0.02 },
    barn: { x: -11.2, z: -3.2, turn: 1.2 },
    trough: { x: -8.6, z: 2.7, turn: 1.75 },
    sacks: { x: -9.1, z: 4.55, turn: 1.2 },
    pond: { x: 9.9, z: -2.7, turn: -1.3 },
    bathhouse: { x: 12, z: -7.4, turn: -0.95 },
    ponder: { x: 7.1, z: -9.4, turn: -0.55 },
    leap: { x: 10.7, z: 3.1, turn: 0 },
    orchard: { x: 8.4, z: 8.6, turn: -2.35 },
    balance: { x: 2.6, z: 10.9, turn: 1.45 },
    gate: { x: -2.4, z: 14.4, turn: 0.16 },
    haul: { x: -7.6, z: 7.4, turn: 2.3 },
    brace: { x: -8, z: -8.6, turn: 0.75 },
    ring: { x: -11.4, z: 17.2, turn: 0.6 },
    partner: { x: -11.43, z: 23.1, turn: 3.14 },
} as const

/** Radius of the high ground round the middle, and of its lobe under the sparring ring. */
export const RIM_M = 15.4
export const RING_RIM_M = 7.4
/** The mask texture covers this square: its low corner and its side. */
export const MASK = { x: -24, z: -20, sizeM: 46, texels: 368 } as const

export const PLACES: Record<PlaceId, Place> = {
    meadow: { x: 0, z: 0, heading: 0, radius: 7 },
    jar: { x: 1.75, z: -5.5, heading: 3, radius: 1.3 },
    house: { x: -1.9, z: -7.6, heading: -2.9, radius: 1.4 },
    barn: { x: -9.7, z: -2.6, heading: 1.2, radius: 1.5 },
    trough: { x: -7.4, z: 2.5, heading: -1.45, radius: 1.2 },
    pond: { x: 6.3, z: -1.9, heading: 1.75, radius: 1.3 },
    /** In the water, up to the middle, with its face to the grass. */
    swim: { x: 9.2, z: -2.5, heading: -1.1, radius: 1 },
    haul: { x: -6.2, z: 6.1, heading: -0.85, radius: 1.5 },
    leap: { x: 8.7, z: 3, heading: 1.55, radius: 1.3 },
    ponder: { x: 6, z: -7.4, heading: 2.6, radius: 1.3 },
    balance: { x: 2.4, z: 8.9, heading: 0.1, radius: 1.3 },
    brace: { x: -6.6, z: -7.1, heading: -2.4, radius: 1.4 },
    orchard: { x: 7.3, z: 7.3, heading: 0.85, radius: 1.8 },
    gate: { x: -2.1, z: 12, heading: -0.12, radius: 1.5 },
    ring: { x: -11.4, z: 17.2, heading: 0.6, radius: 4.5 },
    /** An animal stands here and looks toward the camera's side; its bowl is in front of it, at `BOWL`. */
    bowl: { x: -0.7, z: 0.5, heading: 0.38, radius: 1.1 },
}

const REACH_M = 1.3
/** Where supper is put down. */
export const BOWL = {
    x: PLACES.bowl.x + Math.sin(PLACES.bowl.heading) * REACH_M,
    z: PLACES.bowl.z + Math.cos(PLACES.bowl.heading) * REACH_M,
} as const

/** The stream, from the pond's lip to the edge of the world. */
export const STREAM: readonly (readonly [number, number])[] = [
    [10.2, -0.4],
    [9.9, 1],
    [10.6, 2.6],
    [10.7, 4],
    [12.1, 5],
    [14.2, 5.2],
    [16.4, 6],
    [18, 6.6],
]
const DITCH: readonly (readonly [number, number])[] = [
    [1.9, 9.7],
    [2.6, 10.9],
    [2.8, 12.4],
]
/** Trodden earth. Width in meters. */
const PATHS: readonly { line: readonly (readonly [number, number])[]; width: number }[] = [
    {
        line: [
            [-2.6, 17],
            [-2.4, 14.4],
            [-2, 12],
            [-0.6, 9.4],
            [-0.2, 7.6],
        ],
        width: 0.75,
    },
    // The way to the sparring ring.
    {
        line: [
            [-2.2, 12.9],
            [-4.4, 13.3],
            [-6.6, 14.6],
            [-8.4, 15.6],
        ],
        width: 0.6,
    },
    {
        line: [
            [-2.2, -8.4],
            [-1.7, -7],
            [-0.6, -5.9],
            [1, -5.6],
            [2.4, -6],
        ],
        width: 0.55,
    },
    {
        line: [
            [-1.5, -6.8],
            [-3.6, -5.9],
            [-5.8, -5],
            [-8, -3.3],
            [-9.6, -2.6],
        ],
        width: 0.5,
    },
    {
        line: [
            [-8.4, -2.6],
            [-7.7, -0.4],
            [-7.4, 2.4],
        ],
        width: 0.5,
    },
    {
        line: [
            [2.6, -5.8],
            [4.2, -5.2],
            [5.6, -3.6],
            [6.5, -2],
        ],
        width: 0.4,
    },
    {
        line: [
            [-0.2, -7.2],
            [0.6, -9],
            [0.9, -10.6],
        ],
        width: 0.35,
    },
]

const toLine = (line: readonly (readonly [number, number])[], x: number, z: number): number => {
    let best = 1e9
    for (let i = 0; i < line.length - 1; i++) {
        const [ax, az] = line[i]
        const dx = line[i + 1][0] - ax
        const dz = line[i + 1][1] - az
        const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))
        const d = Math.hypot(x - ax - dx * t, z - az - dz * t)
        if (d < best) {
            best = d
        }
    }
    return best
}

/** Flat ground for things to stand on: center, radius, height. */
const PADS: readonly (readonly [number, number, number, number])[] = [
    [SITE.house.x, SITE.house.z, 3.1, 0.34],
    [SITE.jar.x, SITE.jar.z, 1.5, 0.22],
    [SITE.garden.x, SITE.garden.z, 2.1, 0.36],
    [SITE.barn.x, SITE.barn.z, 2.9, 0.26],
    [SITE.bathhouse.x, SITE.bathhouse.z, 2, 0.42],
    [SITE.ponder.x, SITE.ponder.z, 1.4, 0.34],
    [SITE.ring.x, SITE.ring.z, 5.2, 0.5],
]

/** Signed distance to the edge of the high ground: negative inside. Wavers, so that the edge is no circle. */
export function edgeAt(x: number, z: number): number {
    const a = Math.atan2(z, x)
    const waver = (noise2(Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2 + 4) - 0.5) * 2
    const main = Math.hypot(x, z) - RIM_M - waver
    const ring = Math.hypot(x - SITE.ring.x, z - SITE.ring.z) - RING_RIM_M - waver * 0.5
    const h = clamp01(0.5 + (ring - main) / 5)
    return lerp(ring, main, h) - 2.5 * h * (1 - h)
}

export function pondRadius(angle: number): number {
    return 2.75 + Math.sin(angle * 2 + 0.6) * 0.28 + Math.sin(angle * 3 - 1.1) * 0.2
}

/** Height of the water in the pond, by how good the pond is. Level 0 is a sad puddle. */
export const pondLevel = (upgrade: number): number => (upgrade <= 0 ? -0.36 : -0.06)

export function heightAt(x: number, z: number): number {
    const r = Math.hypot(x, z)
    const edge = edgeAt(x, z)
    let h = (noise2(x * 0.35 + 3, z * 0.35) - 0.5) * 0.12
    const roll = smoothstep(7.5, 13, r)
    h += roll * (0.14 + 0.62 * noise2(x * 0.19 + 11, z * 0.19 + 5))
    for (const [px, pz, pr, ph] of PADS) {
        const d = Math.hypot(x - px, z - pz)
        if (d < pr * 1.7) {
            h = lerp(ph + (h - ph) * 0.12, h, smoothstep(pr * 0.85, pr * 1.7, d))
        }
    }
    // The pond's bowl.
    const px = x - SITE.pond.x
    const pz = z - SITE.pond.z
    const pd = Math.hypot(px, pz)
    if (pd < 5) {
        const at = pd / pondRadius(Math.atan2(pz, px))
        h = lerp(h, 0.12, smoothstep(1.6, 1.05, at))
        h -= 0.82 * smoothstep(1.12, 0.35, at)
    }
    if (x > 8 && z > -1.5 && z < 9) {
        const s = toLine(STREAM, x, z)
        if (s < 1.6) {
            h = lerp(Math.min(h, 0.14) - 0.42, h, smoothstep(0.42, 1.4, s))
        }
    }
    if (x > 0 && x < 5 && z > 8 && z < 14) {
        const s = toLine(DITCH, x, z)
        h -= 0.5 * smoothstep(1, 0.2, s) * smoothstep(8.7, 10, z)
    }
    // Past the edge the ground lets go.
    const over = edge + 0.4
    if (over > 0) {
        h -= over < 5 ? 0.17 * over * over : 4.25 + (over - 5) * 1.5
        h += (noise2(x * 0.5, z * 0.5) - 0.5) * Math.min(1.4, over * 0.5)
    }
    return h
}

const RINGS = [0, 0.9, 1.9, 3, 4.1, 5.2, 6.2, 7]

/** The ground: a wheel of triangles, fine where things happen. Attribute `aEdge` is the distance past the rim. */
export function groundGeometry(detail: number): BufferGeometry {
    const segments = detail < 1 ? 76 : 100
    const radii = [...RINGS]
    const step = detail < 1 ? 0.6 : 0.46
    for (let r = 7 + step; r < 16.4; r += step) {
        radii.push(r)
    }
    let gap = 0.9
    for (let r = 17.2; r < 38; r += gap) {
        radii.push(r)
        gap *= 1.17
    }
    const count = radii.length * (segments + 1)
    const position = new Float32Array(count * 3)
    const normal = new Float32Array(count * 3)
    const edge = new Float32Array(count)
    const index: number[] = []
    let o = 0
    for (let j = 0; j < radii.length; j++) {
        for (let i = 0; i <= segments; i++) {
            const a = ((i % segments) / segments) * Math.PI * 2 + j * 0.02
            const x = Math.cos(a) * radii[j]
            const z = Math.sin(a) * radii[j]
            const h = heightAt(x, z)
            const e = 0.14
            const nx = h - heightAt(x + e, z)
            const nz = h - heightAt(x, z + e)
            const l = Math.hypot(nx, e, nz)
            position[o * 3] = x
            position[o * 3 + 1] = h
            position[o * 3 + 2] = z
            normal[o * 3] = nx / l
            normal[o * 3 + 1] = e / l
            normal[o * 3 + 2] = nz / l
            edge[o] = edgeAt(x, z)
            if (j > 0 && i < segments) {
                const p = o - segments - 1
                index.push(p, p + 1, o + 1)
                if (j > 1) {
                    index.push(p, o + 1, o)
                } else {
                    index.push(p, o + 1, o)
                }
            }
            o++
        }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    geometry.setAttribute('normal', new BufferAttribute(normal, 3))
    geometry.setAttribute('aEdge', new BufferAttribute(edge, 1))
    geometry.setIndex(index)
    return geometry
}

/**
 * What lies where, for the ground, the grass and anything planted. Channels: trodden earth, shade from things standing
 * on it, lamplight, and lushness (long grass and litter under trees).
 */
export class GroundMask {
    readonly data = new Uint8Array(MASK.texels * MASK.texels * 4)
    readonly texture: DataTexture
    /** The parts that never change, 0 to 1. */
    private readonly path = new Float32Array(MASK.texels * MASK.texels)
    private readonly lush = new Float32Array(MASK.texels * MASK.texels)
    readonly shade = new Float32Array(MASK.texels * MASK.texels)
    readonly lamp = new Float32Array(MASK.texels * MASK.texels)
    private readonly scratch = new Float32Array(MASK.texels * MASK.texels)

    constructor() {
        this.texture = new DataTexture(this.data, MASK.texels, MASK.texels, RGBAFormat, UnsignedByteType)
        this.texture.magFilter = LinearFilter
        this.texture.minFilter = LinearFilter
        this.texture.name = 'ground-mask'
        const { path, lush } = this
        for (const { line, width } of PATHS) {
            for (let i = 0; i < line.length - 1; i++) {
                const from = line[i]
                const to = line[i + 1]
                const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.18)
                for (let s = 0; s < steps; s++) {
                    const x = lerp(from[0], to[0], s / steps)
                    const z = lerp(from[1], to[1], s / steps)
                    stamp(path, x, z, width * (0.8 + 0.5 * noise2(x * 1.3, z * 1.3)) * 1.7, 1)
                }
            }
        }
        // Worn places.
        stamp(path, PLACES.trough.x, PLACES.trough.z, 1.7, 0.85)
        stamp(path, PLACES.barn.x, PLACES.barn.z, 2, 0.9)
        stamp(path, PLACES.jar.x, PLACES.jar.z - 0.6, 1.7, 0.75)
        stamp(path, SITE.brace.x + 0.9, SITE.brace.z + 1, 1.7, 0.7)
        stamp(path, PLACES.haul.x - 0.5, PLACES.haul.z + 0.4, 2, 0.65)
        stamp(path, PLACES.balance.x, PLACES.balance.z, 1.4, 0.55)
        stamp(path, PLACES.leap.x + 0.4, PLACES.leap.z, 1.3, 0.55)
        stamp(path, PLACES.ponder.x, PLACES.ponder.z, 1.3, 0.55)
        stamp(path, 0.2, 0.1, 3.4, 0.34)
        stamp(path, SITE.ring.x, SITE.ring.z, 5.6, 0.72)
        const { texels, sizeM } = MASK
        for (let j = 0; j < texels; j++) {
            for (let i = 0; i < texels; i++) {
                const x = MASK.x + ((i + 0.5) / texels) * sizeM
                const z = MASK.z + ((j + 0.5) / texels) * sizeM
                const r = Math.hypot(x, z)
                lush[j * texels + i] = clamp01(
                    smoothstep(5.5, 11, r) * 0.75 + (noise2(x * 0.45 + 20, z * 0.45) - 0.5) * 0.9 + 0.1,
                )
            }
        }
    }

    beginShade(): void {
        this.shade.fill(0)
        this.lamp.fill(0)
    }

    /** Softens the shade and packs everything for the graphics card. */
    pack(): void {
        const { path, shade, lamp, lush, data, scratch } = this
        blur(shade, scratch)
        blur(shade, scratch)
        for (let i = 0; i < path.length; i++) {
            data[i * 4] = path[i] * 255
            data[i * 4 + 1] = clamp01(shade[i]) * 255
            data[i * 4 + 2] = clamp01(lamp[i]) * 255
            data[i * 4 + 3] = lush[i] * 255
        }
        this.texture.needsUpdate = true
    }

    private at(field: Float32Array, x: number, z: number): number {
        const i = Math.round(((x - MASK.x) / MASK.sizeM) * MASK.texels - 0.5)
        const j = Math.round(((z - MASK.z) / MASK.sizeM) * MASK.texels - 0.5)
        return i < 0 || j < 0 || i >= MASK.texels || j >= MASK.texels ? 0 : field[j * MASK.texels + i]
    }
    pathAt = (x: number, z: number): number => this.at(this.path, x, z)
    lushAt = (x: number, z: number): number => this.at(this.lush, x, z)
    shadeAt = (x: number, z: number): number => this.at(this.shade, x, z)
}

/** Presses a soft disc into a field, keeping the stronger. `add` sums instead. */
export function stamp(field: Float32Array, x: number, z: number, radius: number, strength: number, add = false): void {
    const { texels, sizeM } = MASK
    const scale = texels / sizeM
    const cx = (x - MASK.x) * scale - 0.5
    const cz = (z - MASK.z) * scale - 0.5
    const r = radius * scale
    for (let j = Math.max(0, Math.floor(cz - r)); j <= Math.min(texels - 1, cz + r); j++) {
        for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(texels - 1, cx + r); i++) {
            const d = Math.hypot(i - cx, j - cz) / r
            if (d < 1) {
                const v = (1 - d * d) * (1 - d * d) * strength
                const o = j * texels + i
                field[o] = add ? field[o] + v : Math.max(field[o], v)
            }
        }
    }
}

function blur(field: Float32Array, scratch: Float32Array): void {
    const n = MASK.texels
    for (let j = 0; j < n; j++) {
        for (let i = 2; i < n - 2; i++) {
            const o = j * n + i
            scratch[o] =
                field[o - 2] * 0.12 + field[o - 1] * 0.23 + field[o] * 0.3 + field[o + 1] * 0.23 + field[o + 2] * 0.12
        }
    }
    for (let j = 2; j < n - 2; j++) {
        for (let i = 0; i < n; i++) {
            const o = j * n + i
            field[o] =
                scratch[o - 2 * n] * 0.12 +
                scratch[o - n] * 0.23 +
                scratch[o] * 0.3 +
                scratch[o + n] * 0.23 +
                scratch[o + 2 * n] * 0.12
        }
    }
}
