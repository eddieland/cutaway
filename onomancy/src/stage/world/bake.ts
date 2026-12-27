import { clamp01 } from '../core/rng.ts'
import type { Lamp } from './kit.ts'
import type { MoldResult } from './mold.ts'
import type { Foliage } from './plants.ts'
import type { GroundMask } from './terrain.ts'
import { MASK, heightAt, stamp } from './terrain.ts'

const CELL = 0.22
const NX = Math.ceil(MASK.sizeM / CELL)
const NY = 34
const LOW = -1
/** Ground height, sampled coarsely: enough for shade. */
const COARSE = 92
const STEP = MASK.sizeM / COARSE

let ground: Float32Array | null = null
const filled = new Uint8Array(NX * NX * NY)

function groundAt(x: number, z: number): number {
    if (!ground) {
        ground = new Float32Array(COARSE * COARSE)
        for (let j = 0; j < COARSE; j++) {
            for (let i = 0; i < COARSE; i++) {
                ground[j * COARSE + i] = heightAt(MASK.x + (i + 0.5) * STEP, MASK.z + (j + 0.5) * STEP)
            }
        }
    }
    const i = Math.min(COARSE - 1, Math.max(0, Math.floor((x - MASK.x) / STEP)))
    const j = Math.min(COARSE - 1, Math.max(0, Math.floor((z - MASK.z) / STEP)))
    return ground[j * COARSE + i]
}

function fill(x: number, y: number, z: number): void {
    const i = Math.floor((x - MASK.x) / CELL)
    const j = Math.floor((y - LOW) / CELL)
    const k = Math.floor((z - MASK.z) / CELL)
    if (i >= 0 && j >= 0 && k >= 0 && i < NX && j < NY && k < NX) {
        filled[(k * NX + i) * NY + j] = 1
    }
}

function isFilled(x: number, y: number, z: number): number {
    const i = Math.floor((x - MASK.x) / CELL)
    const j = Math.floor((y - LOW) / CELL)
    const k = Math.floor((z - MASK.z) / CELL)
    return i >= 0 && j >= 0 && k >= 0 && i < NX && j < NY && k < NX ? filled[(k * NX + i) * NY + j] : 0
}

const DIRECTIONS: [number, number, number][] = []
for (let i = 0; i < 14; i++) {
    const y = 1 - (2 * (i + 0.5)) / 14
    const r = Math.sqrt(1 - y * y)
    DIRECTIONS.push([Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r])
}
const REACH = [0.34, 0.62, 1.05] as const

/**
 * Works out what light the graphics card cannot: how closed-in every corner is, from a coarse block model of the whole
 * place, and how much each lamp gives. Both go into `light` on the props and into the ground mask.
 */
export function bake(results: readonly MoldResult[], foliage: Foliage, lamps: readonly Lamp[], mask: GroundMask): void {
    filled.fill(0)
    mask.beginShade()
    for (const { position, index } of results) {
        for (let t = 0; t < index.length; t += 3) {
            const a = index[t] * 3
            const b = index[t + 1] * 3
            const c = index[t + 2] * 3
            const size = Math.max(
                Math.abs(position[a] - position[b]) +
                    Math.abs(position[a + 1] - position[b + 1]) +
                    Math.abs(position[a + 2] - position[b + 2]),
                Math.abs(position[a] - position[c]) +
                    Math.abs(position[a + 1] - position[c + 1]) +
                    Math.abs(position[a + 2] - position[c + 2]),
            )
            const n = Math.min(12, Math.ceil(size / 0.2))
            for (let i = 0; i < n; i++) {
                for (let j = 0; i + j < n; j++) {
                    const u = (i + 0.33) / n
                    const v = (j + 0.33) / n
                    const w = 1 - u - v
                    fill(
                        position[a] * w + position[b] * u + position[c] * v,
                        position[a + 1] * w + position[b + 1] * u + position[c + 1] * v,
                        position[a + 2] * w + position[b + 2] * u + position[c + 2] * v,
                    )
                }
            }
        }
    }
    for (const { position, normal, light } of results) {
        for (let i = 0; i < position.length; i += 3) {
            const x = position[i]
            const y = position[i + 1]
            const z = position[i + 2]
            const nx = normal[i]
            const ny = normal[i + 1]
            const nz = normal[i + 2]
            const high = y - groundAt(x, z)
            let open = 0
            let total = 0
            for (const [dx, dy, dz] of DIRECTIONS) {
                const facing = dx * nx + dy * ny + dz * nz
                if (facing < 0.12) {
                    continue
                }
                total += facing
                const blockedAt = REACH.find(
                    (reach) =>
                        high + dy * reach < -0.05 ||
                        isFilled(x + nx * 0.2 + dx * reach, y + ny * 0.2 + dy * reach, z + nz * 0.2 + dz * reach) > 0,
                )
                open += blockedAt === undefined ? facing : facing * (blockedAt * 0.55 - 0.15)
            }
            light[(i / 3) * 2] = total > 0 ? clamp01((open / total) * 1.35) : 1
            let glow = 0
            for (const lamp of lamps) {
                const lx = lamp.x - x
                const ly = lamp.y - y
                const lz = lamp.z - z
                const d2 = lx * lx + ly * ly + lz * lz
                if (d2 < lamp.reachM * lamp.reachM) {
                    const d = Math.sqrt(d2)
                    const fade = 1 - d / lamp.reachM
                    const facing = d > 0.05 ? (lx * nx + ly * ny + lz * nz) / d : 1
                    glow += lamp.power * fade * fade * Math.max(0.12, 0.35 + 0.65 * facing)
                }
            }
            light[(i / 3) * 2 + 1] = Math.min(1.3, glow)
            if (high < 0.55 && high > -0.3) {
                stamp(mask.shade, x, z, 0.36, 0.1 * (1 - Math.max(0, high) / 0.55), true)
            }
        }
    }
    const { heartAt } = foliage
    for (let i = 0; i < heartAt.length; i += 4) {
        const r = heartAt[i + 3]
        const under = Math.max(0, heartAt[i + 1] - r - groundAt(heartAt[i], heartAt[i + 2]))
        stamp(mask.shade, heartAt[i], heartAt[i + 2], r * 1.35 + under * 0.25, 0.75 / (1 + under * 1.6), true)
    }
    for (const lamp of lamps) {
        const high = Math.max(0, lamp.y - groundAt(lamp.x, lamp.z))
        stamp(mask.lamp, lamp.x, lamp.z, lamp.reachM, (lamp.power * 0.8) / (1 + high * 0.35), true)
    }
    mask.pack()
}
