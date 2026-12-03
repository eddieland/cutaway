/**
 * Gathering: what one light probe sees. This is the whole of a light bake, and E33 Bounce's stale-probe fix runs
 * the same function in the browser, a few probes a frame.
 *
 * A probe looks along a fixed set of directions. Along each, one ray:
 *
 *   the ray reaches the sky      the probe sees the sky's colour in that direction
 *   the ray hits a surface       the probe sees that surface, lit: its colour times the light arriving on it,
 *                                which is the sun (if a second ray from the surface reaches the sun) plus, from
 *                                the second pass on, whatever the probes already say arrives there
 *
 * Every answer is folded into the probe's spherical harmonics (`sh.ts`). The second kind of answer is the bounce:
 * a sunlit red wall is seen as red by every probe facing it, and those probes then light the street red.
 *
 * The same rays also tell the probe how far it can see in each direction, which the blend uses to stop light
 * leaking through walls (`probe-grid.ts`), and how many of them began inside something, which is how a probe
 * buried in a building is found.
 */
import { createRayHit, traceRay } from './box-tracer.ts'
import type { BoxWorld } from './box-tracer.ts'
import {
    DEPTH_FLOATS,
    DEPTH_REACH,
    DEPTH_SIDE,
    DEPTH_TEXELS,
    createProbeGrid,
    octDecode,
    probePosition,
    sampleProbes,
} from './probe-grid.ts'
import type { ProbeGrid, ProbeGridShape } from './probe-grid.ts'
import { SH_FLOATS, shAddSample, sphereDirections } from './sh.ts'

/** The lights of a scene lit only by the sun and the sky. Colours are linear RGB. */
export interface SunAndSky {
    /** Unit vector towards the sun. */
    readonly sun: readonly [number, number, number]
    /** The sun's light on a surface that faces it squarely. */
    readonly sunColor: readonly [number, number, number]
    /** The sky straight up, and at the horizon. */
    readonly zenith: readonly [number, number, number]
    readonly horizon: readonly [number, number, number]
}

/** A probe is called solid when more than this share of its rays began inside a box. */
export const SOLID_SHARE = 0.25
/** How tightly a ray's distance is tied to the texels near its direction: the power of the cosine between them. */
const DEPTH_SHARPNESS = 24
/** A surface's ray towards the sun starts this far off the surface. */
const SHADOW_BIAS_M = 0.01

/** The fixed rays every probe is gathered along, and the tables that go with them. Built once per ray count. */
export interface GatherRays {
    readonly count: number
    /** xyz per ray. */
    readonly directions: Float32Array
    /** Per depth texel, each ray's share of it: `DEPTH_TEXELS` rows of `count`, each row summing to 1. */
    readonly depthWeights: Float32Array
    /** Scratch: each ray's distance for the probe being gathered. */
    readonly distances: Float32Array
}

export function createGatherRays(count: number): GatherRays {
    const directions = sphereDirections(count)
    const depthWeights = new Float32Array(DEPTH_TEXELS * count)
    const texel = new Float32Array(3)
    for (let t = 0; t < DEPTH_TEXELS; t++) {
        octDecode(((t % DEPTH_SIDE) + 0.5) / DEPTH_SIDE, (Math.floor(t / DEPTH_SIDE) + 0.5) / DEPTH_SIDE, texel)
        let sum = 0
        for (let r = 0; r < count; r++) {
            const cosine =
                (texel[0] ?? 0) * (directions[r * 3] ?? 0) +
                (texel[1] ?? 0) * (directions[r * 3 + 1] ?? 0) +
                (texel[2] ?? 0) * (directions[r * 3 + 2] ?? 0)
            const weight = Math.max(0, cosine) ** DEPTH_SHARPNESS
            depthWeights[t * count + r] = weight
            sum += weight
        }
        for (let r = 0; r < count; r++) {
            depthWeights[t * count + r] = (depthWeights[t * count + r] ?? 0) / sum
        }
    }
    return { count, directions, depthWeights, distances: new Float32Array(count) }
}

/** The sky's colour along a direction that climbs `dy`: the horizon's at 0, the zenith's straight up. */
function skyChannel(light: SunAndSky, channel: 0 | 1 | 2, dy: number): number {
    const up = Math.sqrt(Math.max(0, dy))
    return light.horizon[channel] + (light.zenith[channel] - light.horizon[channel]) * up
}

const origin = new Float32Array(3)
const arriving = new Float32Array(3)
const hit = createRayHit()
const shadowHit = createRayHit()

/**
 * Gather probe `index` of `grid`: its light, its view distances and whether it is inside something.
 *
 * `bounceFrom` is the grid that says what light already arrives at a surface (it may be `grid` itself, mid-update);
 * with null a surface is lit by the sun alone, which is the first pass of a bake. Returns the number of rays cast,
 * shadow rays included.
 */
export function gatherProbe(
    world: BoxWorld,
    light: SunAndSky,
    rays: GatherRays,
    grid: ProbeGrid,
    index: number,
    bounceFrom: ProbeGrid | null,
): number {
    const { count, directions, distances, depthWeights } = rays
    const reach = DEPTH_REACH * grid.spacingM
    const shAt = index * SH_FLOATS
    const depthAt = index * DEPTH_FLOATS
    probePosition(grid, index, origin)
    const ox = origin[0] ?? 0
    const oy = origin[1] ?? 0
    const oz = origin[2] ?? 0
    const [sx, sy, sz] = light.sun
    // Each ray stands for an equal share of the sphere.
    const share = (4 * Math.PI) / count
    grid.sh.fill(0, shAt, shAt + SH_FLOATS)
    let cast = 0
    let began = 0

    for (let r = 0; r < count; r++) {
        const dx = directions[r * 3] ?? 0
        const dy = directions[r * 3 + 1] ?? 0
        const dz = directions[r * 3 + 2] ?? 0
        cast += 1
        if (!traceRay(world, ox, oy, oz, dx, dy, dz, Infinity, hit)) {
            // The sky.
            distances[r] = reach
            shAddSample(
                grid.sh,
                shAt,
                dx,
                dy,
                dz,
                skyChannel(light, 0, dy),
                skyChannel(light, 1, dy),
                skyChannel(light, 2, dy),
                share,
            )
            continue
        }
        distances[r] = Math.min(reach, hit.t)
        if (hit.inside) {
            // The inside of a box is not a surface anyone sees: no light from it.
            began += 1
            continue
        }
        // A surface. What light arrives on it?
        const px = ox + dx * hit.t
        const py = oy + dy * hit.t
        const pz = oz + dz * hit.t
        const { nx, ny, nz, box } = hit
        let er = 0
        let eg = 0
        let eb = 0
        const facingSun = nx * sx + ny * sy + nz * sz
        if (facingSun > 0) {
            cast += 1
            const bx = px + nx * SHADOW_BIAS_M
            const by = py + ny * SHADOW_BIAS_M
            const bz = pz + nz * SHADOW_BIAS_M
            if (!traceRay(world, bx, by, bz, sx, sy, sz, Infinity, shadowHit)) {
                er = light.sunColor[0] * facingSun
                eg = light.sunColor[1] * facingSun
                eb = light.sunColor[2] * facingSun
            }
        }
        if (bounceFrom !== null) {
            sampleProbes(bounceFrom, px, py, pz, nx, ny, nz, true, arriving)
            er += arriving[0] ?? 0
            eg += arriving[1] ?? 0
            eb += arriving[2] ?? 0
        }
        // A matt surface sends back its colour's share of what arrives, spread over the hemisphere: divide by pi.
        const ar = box < 0 ? world.groundAlbedo[0] : (world.albedo[box * 3] ?? 0)
        const ag = box < 0 ? world.groundAlbedo[1] : (world.albedo[box * 3 + 1] ?? 0)
        const ab = box < 0 ? world.groundAlbedo[2] : (world.albedo[box * 3 + 2] ?? 0)
        shAddSample(grid.sh, shAt, dx, dy, dz, (ar * er) / Math.PI, (ag * eg) / Math.PI, (ab * eb) / Math.PI, share)
    }

    const solid = began > count * SOLID_SHARE
    grid.solid[index] = solid ? 1 : 0
    if (solid) {
        // A buried probe holds no light and sees nothing, so the blend's visibility test gives it no say.
        grid.sh.fill(0, shAt, shAt + SH_FLOATS)
        grid.depth.fill(0, depthAt, depthAt + DEPTH_FLOATS)
        return cast
    }
    for (let t = 0; t < DEPTH_TEXELS; t++) {
        let mean = 0
        let meanSquare = 0
        const row = t * count
        for (let r = 0; r < count; r++) {
            const weight = depthWeights[row + r] ?? 0
            const distance = distances[r] ?? 0
            mean += weight * distance
            meanSquare += weight * distance * distance
        }
        grid.depth[depthAt + t * 2] = mean
        grid.depth[depthAt + t * 2 + 1] = meanSquare
    }
    return cast
}

export interface ProbeBake {
    readonly grid: ProbeGrid
    /** Rays cast in all, shadow rays included. */
    readonly rays: number
    readonly solid: number
}

/**
 * A whole bake: every probe gathered `passes` times. The first pass sees surfaces lit by the sun alone; each later
 * pass sees them lit by the sun and by the pass before, so light gets one more bounce each time round.
 */
export function bakeProbes(
    world: BoxWorld,
    light: SunAndSky,
    rays: GatherRays,
    shape: ProbeGridShape,
    passes: number,
): ProbeBake {
    let previous: ProbeGrid | null = null
    let grid = createProbeGrid(shape)
    let cast = 0
    for (let pass = 0; pass < passes; pass++) {
        if (pass > 0) {
            grid = createProbeGrid(shape)
        }
        for (let index = 0; index < grid.count; index++) {
            cast += gatherProbe(world, light, rays, grid, index, previous)
        }
        previous = grid
    }
    let solid = 0
    for (let index = 0; index < grid.count; index++) {
        solid += grid.solid[index] ?? 0
    }
    return { grid, rays: cast, solid }
}
