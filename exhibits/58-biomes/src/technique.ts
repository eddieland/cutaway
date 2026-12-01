/**
 * E58 Biomes: two slow fields choose the rules, and the borders are blended.
 *
 * E51 made terrain from one recipe everywhere. Real places change: desert, then grassland, then forest, then snow.
 * Each is its own recipe for the ground: how high, how rough, what colour, what grows. The question is which recipe
 * applies where, and what happens where two meet.
 *
 *   temperature(x, z)   noise, very slow: tens of metres from warm to cold
 *   moisture(x, z)      the same, with another seed
 *   biome               the one whose (temperature, moisture) is nearest
 *
 * A border is where the nearest biome changes. Switch from one recipe to the next there, at once, and the ground
 * jumps: a desert at 2 m beside mountains at 16 m is a cliff that nothing in either recipe asked for. So weigh every
 * biome by how near it is, and mix the recipes by those weights. Deep inside a biome its own weight is nearly 1; near
 * a border two or three share it, and the heights, colours and plants cross over smoothly. How wide the crossing is,
 * is the blend.
 */
import { fractalNoise2 } from '@cutaway/core'

export interface Biome {
    readonly name: string
    /** Where it sits in (temperature, moisture), each 0 to 1. */
    readonly temperature: number
    readonly moisture: number
    /** Its ground: a base height, how much the detail noise adds, and how rough that noise is. */
    readonly baseM: number
    readonly reliefM: number
    readonly roughness: number
    /** Its colour, from the kit's palette (sRGB, 0 to 1), and how many bushes a square metre. */
    readonly rgb: readonly [number, number, number]
    readonly bushesPerM2: number
}

export const BIOMES: readonly Biome[] = [
    {
        name: 'desert',
        temperature: 0.85,
        moisture: 0.15,
        baseM: 1.5,
        reliefM: 2,
        roughness: 0.3,
        rgb: [0.86, 0.7, 0.51],
        bushesPerM2: 0,
    },
    {
        name: 'grassland',
        temperature: 0.55,
        moisture: 0.45,
        baseM: 3,
        reliefM: 3,
        roughness: 0.45,
        rgb: [0.2, 0.62, 0.3],
        bushesPerM2: 0.004,
    },
    {
        name: 'forest',
        temperature: 0.5,
        moisture: 0.85,
        baseM: 4,
        reliefM: 5,
        roughness: 0.5,
        rgb: [0.05, 0.42, 0.33],
        bushesPerM2: 0.06,
    },
    {
        name: 'swamp',
        temperature: 0.9,
        moisture: 0.8,
        baseM: 0.4,
        reliefM: 0.6,
        roughness: 0.4,
        rgb: [0, 0.47, 0.47],
        bushesPerM2: 0.01,
    },
    {
        name: 'snow',
        temperature: 0.1,
        moisture: 0.45,
        baseM: 9,
        reliefM: 10,
        roughness: 0.55,
        rgb: [0.86, 0.88, 0.89],
        bushesPerM2: 0,
    },
]

/** The terrain: a square of this many grid points a side, a metre apart. */
export const SIDE = 129
export const SPACING_M = 1
/** How far apart warm and cold are: the fields' wavelength. Much wider than the hills. */
export const CLIMATE_WAVELENGTH_M = 110
export const DETAIL_WAVELENGTH_M = 28
export const BLEND_STEPS = [0, 0.04, 0.08, 0.12, 0.18, 0.25] as const
export const DEFAULT_BLEND = 0.18

/** The two slow fields at a point, each 0 to 1. Written to `out[0]` and `out[1]`. */
export function climate(seed: number, x: number, z: number, out: Float32Array): void {
    const t = fractalNoise2(seed, x / CLIMATE_WAVELENGTH_M, z / CLIMATE_WAVELENGTH_M, 2, 0.5)
    const m = fractalNoise2(seed + 101, x / CLIMATE_WAVELENGTH_M, z / CLIMATE_WAVELENGTH_M, 2, 0.5)
    // Two octaves sum to within about -1.5..1.5; most of it is well inside that.
    out[0] = Math.min(1, Math.max(0, 0.5 + t * 0.55))
    out[1] = Math.min(1, Math.max(0, 0.5 + m * 0.55))
}

/**
 * Each biome's weight at a climate, into `weights`; they sum to 1. With `blend` at 0, the nearest biome takes all of
 * it: that is the hard switch, the break-it. Otherwise a biome's weight falls with its distance in climate, and
 * `blend` is how far it reaches: the width of the crossing at a border. Returns the nearest biome.
 */
export function biomeWeights(temperature: number, moisture: number, blend: number, weights: Float32Array): number {
    let nearest = 0
    let nearestD2 = Infinity
    for (let b = 0; b < BIOMES.length; b++) {
        const biome = BIOMES[b]
        const dt = temperature - (biome?.temperature ?? 0)
        const dm = moisture - (biome?.moisture ?? 0)
        const d2 = dt * dt + dm * dm
        weights[b] = d2
        if (d2 < nearestD2) {
            nearestD2 = d2
            nearest = b
        }
    }
    let sum = 0
    for (let b = 0; b < BIOMES.length; b++) {
        // Measured from the nearest, so the nearest always weighs 1 before normalising and the far ones fade to 0.
        const extra = (weights[b] ?? 0) - nearestD2
        const w = blend === 0 ? (b === nearest ? 1 : 0) : Math.exp(-extra / (blend * blend))
        weights[b] = w
        sum += w
    }
    for (let b = 0; b < BIOMES.length; b++) {
        weights[b] = (weights[b] ?? 0) / sum
    }
    return nearest
}

/** Each biome's own height at a point: its base, plus its detail noise. */
export function biomeHeightM(seed: number, biome: Biome, x: number, z: number): number {
    const detail = fractalNoise2(seed + 7, x / DETAIL_WAVELENGTH_M, z / DETAIL_WAVELENGTH_M, 4, biome.roughness)
    return biome.baseM + biome.reliefM * detail
}

export interface Terrain {
    /** Per grid point: height, colour (rgb), the two fields, the nearest biome and its weight. */
    readonly heightM: Float32Array
    readonly rgb: Float32Array
    readonly fields: Float32Array
    readonly nearest: Uint8Array
    readonly nearestWeight: Float32Array
    /** Per grid point: bushes a square metre, mixed like everything else. */
    readonly bushes: Float32Array
    /** Per biome, the share of the grid where it is nearest. */
    readonly share: Float32Array
}

export function createTerrain(): Terrain {
    const points = SIDE * SIDE
    return {
        heightM: new Float32Array(points),
        rgb: new Float32Array(points * 3),
        fields: new Float32Array(points * 2),
        nearest: new Uint8Array(points),
        nearestWeight: new Float32Array(points),
        bushes: new Float32Array(points),
        share: new Float32Array(BIOMES.length),
    }
}

const scratchClimate = new Float32Array(2)
const scratchWeights = new Float32Array(BIOMES.length)

/** The whole terrain: every point's climate, its biome weights, and the recipes mixed by them. */
export function fillTerrain(seed: number, blend: number, out: Terrain): void {
    out.share.fill(0)
    for (let j = 0; j < SIDE; j++) {
        for (let i = 0; i < SIDE; i++) {
            const p = j * SIDE + i
            const x = i * SPACING_M
            const z = j * SPACING_M
            climate(seed, x, z, scratchClimate)
            const t = scratchClimate[0] ?? 0
            const m = scratchClimate[1] ?? 0
            const nearest = biomeWeights(t, m, blend, scratchWeights)
            let height = 0
            let r = 0
            let g = 0
            let b = 0
            let bushes = 0
            for (let k = 0; k < BIOMES.length; k++) {
                const w = scratchWeights[k] ?? 0
                const biome = BIOMES[k]
                if (w < 1e-4 || biome === undefined) {
                    continue
                }
                height += w * biomeHeightM(seed, biome, x, z)
                r += w * biome.rgb[0]
                g += w * biome.rgb[1]
                b += w * biome.rgb[2]
                bushes += w * biome.bushesPerM2
            }
            out.bushes[p] = bushes
            out.heightM[p] = height
            out.rgb[p * 3] = r
            out.rgb[p * 3 + 1] = g
            out.rgb[p * 3 + 2] = b
            out.fields[p * 2] = t
            out.fields[p * 2 + 1] = m
            out.nearest[p] = nearest
            out.nearestWeight[p] = scratchWeights[nearest] ?? 1
            out.share[nearest] = (out.share[nearest] ?? 0) + 1 / (SIDE * SIDE)
        }
    }
}

/** What biome `b`'s own recipe, alone, steps between grid points (i, j) and (ni, nj). */
function ownStepM(seed: number, b: number, i: number, j: number, ni: number, nj: number): number {
    const biome = BIOMES[b]
    if (biome === undefined) {
        return Infinity
    }
    return Math.abs(
        biomeHeightM(seed, biome, i * SPACING_M, j * SPACING_M) -
            biomeHeightM(seed, biome, ni * SPACING_M, nj * SPACING_M),
    )
}

/**
 * The worst seam at a border: for two neighbouring grid points whose nearest biomes differ, how much more the ground
 * steps between them than it would under either biome's own recipe. Hills are steep by design; a seam is the step
 * nobody's recipe asked for. Without blending it is a cliff of several metres; with it, nearly nothing. `out.borders`
 * gets the number of neighbouring pairs that cross a border.
 */
export function worstSeamM(seed: number, terrain: Terrain, out: { borders: number }): number {
    let worst = 0
    let borders = 0
    for (let j = 0; j < SIDE; j++) {
        for (let i = 0; i < SIDE; i++) {
            const p = j * SIDE + i
            for (let d = 0; d < 2; d++) {
                const ni = d === 0 ? i + 1 : i
                const nj = d === 0 ? j : j + 1
                const q = nj * SIDE + ni
                if (ni >= SIDE || nj >= SIDE || terrain.nearest[p] === terrain.nearest[q]) {
                    continue
                }
                borders += 1
                const step = Math.abs((terrain.heightM[p] ?? 0) - (terrain.heightM[q] ?? 0))
                const natural = Math.min(
                    ownStepM(seed, terrain.nearest[p] ?? 0, i, j, ni, nj),
                    ownStepM(seed, terrain.nearest[q] ?? 0, i, j, ni, nj),
                )
                worst = Math.max(worst, step - natural)
            }
        }
    }
    out.borders = borders
    return worst
}
