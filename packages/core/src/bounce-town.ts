/**
 * E33 Bounce's scene, as plain data: a small town at dusk with one block cleared into a square, and a thin red wall
 * standing in it. The bake (tools/bake) and the exhibit both build it from here, so the probes are baked for exactly
 * the town that is drawn.
 */
import { buildBoxWorld } from './box-tracer.ts'
import type { BoxWorld } from './box-tracer.ts'
import type { SunAndSky } from './probe-gather.ts'
import type { ProbeGridShape } from './probe-grid.ts'
import { TOWN_KINDS, computeTownBounds, scatterTown, sortByKind } from './town.ts'
import type { KindBox, LoosePlacement, Placement, TownBounds, TownLayout } from './town.ts'

/** Objects scattered before the square is cleared: twelve blocks, three by four. */
export const BOUNCE_OBJECTS = 1500
/** The seed the bake uses. Any other seed has no baked probes and is gathered in the browser. */
export const BOUNCE_SEED = 1
/** Probe spacings the bake writes a grid for, sparse to dense. */
export const BOUNCE_SPACINGS_M = [3, 2, 1.5] as const
/** Rays a probe is gathered along, in the bake and in the browser alike. */
export const BOUNCE_RAYS = 192
/** Gather passes in the bake: the sun's light bounced twice. */
export const BOUNCE_PASSES = 2

/** The red wall: long, tall and much thinner than any probe spacing, which is what lets light leak through it. */
export const BOUNCE_WALL = {
    lengthM: 6,
    heightM: 2.4,
    thickM: 0.12,
    /** How far it slides either way along x from the middle of the square. */
    travelM: 3.4,
    albedo: [0.78, 0.07, 0.05],
} as const

/** Paving: pale, so the colour that lands on it shows. */
export const BOUNCE_GROUND_ALBEDO = [0.42, 0.41, 0.4] as const

const SUN_AZIMUTH_RAD = 0.42
const SUN_ELEVATION_RAD = 0.4

/** Dusk: a low orange sun in the south, a sky that is deep blue overhead and warm at the horizon. */
export const BOUNCE_LIGHT: SunAndSky = {
    sun: [
        Math.sin(SUN_AZIMUTH_RAD) * Math.cos(SUN_ELEVATION_RAD),
        Math.sin(SUN_ELEVATION_RAD),
        Math.cos(SUN_AZIMUTH_RAD) * Math.cos(SUN_ELEVATION_RAD),
    ],
    sunColor: [3, 1.6, 0.74],
    zenith: [0.05, 0.09, 0.2],
    horizon: [0.27, 0.17, 0.14],
}

export interface BounceTown {
    readonly layout: TownLayout
    /** The town with the square's block removed, sorted by kind as every town is. */
    readonly placement: Placement
    readonly bounds: TownBounds
    /** The square's middle, where the wall rests. */
    readonly squareX: number
    readonly squareZ: number
    /** Every object as a box, then the wall as the last, loose box. */
    readonly world: BoxWorld
    /** The wall's index in `world`. */
    readonly wallBox: number
}

/**
 * Build the town. `boxes[k]` is kind k's local bounding box and `albedo` its colour, three floats a kind, both in
 * `TOWN_KINDS` order.
 */
export function buildBounceTown(seed: number, boxes: readonly KindBox[], albedo: Float32Array): BounceTown {
    const full = scatterTown(seed, BOUNCE_OBJECTS)
    const { layout } = full
    // The square: block (1, 1), its sidewalks and the clutter on them included.
    const x0 = layout.originX + layout.pitchX - 0.05
    const x1 = x0 + layout.blockW + 0.1
    const z0 = layout.originZ + layout.pitchZ - 0.05
    const z1 = z0 + layout.blockD + 0.1
    const kept: LoosePlacement = { x: [], z: [], yaw: [], scale: [], kind: [] }
    for (let i = 0; i < full.count; i++) {
        const x = full.x[i] ?? 0
        const z = full.z[i] ?? 0
        if (x > x0 && x < x1 && z > z0 && z < z1) {
            continue
        }
        kept.x.push(x)
        kept.z.push(z)
        kept.yaw.push(full.yawRad[i] ?? 0)
        kept.scale.push(full.scale[i] ?? 1)
        kept.kind.push(full.kind[i] ?? 0)
    }
    const placement = sortByKind(kept, TOWN_KINDS.length, kept.kind.length)
    const bounds = computeTownBounds(placement, boxes)

    const count = placement.count + 1
    const min = new Float32Array(count * 3)
    const max = new Float32Array(count * 3)
    const colour = new Float32Array(count * 3)
    for (let i = 0; i < placement.count; i++) {
        const kind = placement.kind[i] ?? 0
        for (let axis = 0; axis < 3; axis++) {
            min[i * 3 + axis] = (bounds.center[i * 3 + axis] ?? 0) - (bounds.half[i * 3 + axis] ?? 0)
            max[i * 3 + axis] = (bounds.center[i * 3 + axis] ?? 0) + (bounds.half[i * 3 + axis] ?? 0)
            colour[i * 3 + axis] = albedo[kind * 3 + axis] ?? 0.5
        }
    }
    const wallBox = placement.count
    colour.set(BOUNCE_WALL.albedo, wallBox * 3)
    const town: BounceTown = {
        layout,
        placement,
        bounds,
        squareX: (x0 + x1) / 2,
        squareZ: (z0 + z1) / 2,
        world: buildBoxWorld({ min, max, albedo: colour, groundAlbedo: BOUNCE_GROUND_ALBEDO, loose: [wallBox] }),
        wallBox,
    }
    moveBounceWall(town, 0)
    return town
}

/** Slide the wall to `offsetM` along x from the square's middle. Only its box in `world` changes. */
export function moveBounceWall(town: BounceTown, offsetM: number): void {
    const { world, wallBox, squareX, squareZ } = town
    const x = squareX + offsetM
    world.min.set([x - BOUNCE_WALL.lengthM / 2, 0, squareZ - BOUNCE_WALL.thickM / 2], wallBox * 3)
    world.max.set([x + BOUNCE_WALL.lengthM / 2, BOUNCE_WALL.heightM, squareZ + BOUNCE_WALL.thickM / 2], wallBox * 3)
}

/** The lowest probes stand this far above the ground. */
const GRID_FLOOR_M = 0.3
/** The grid reaches this high: just over the tallest roof. */
const GRID_CEILING_M = 3.6
/** And this far beyond the outermost blocks. */
const GRID_MARGIN_M = 1.5

/**
 * The probe grid for a spacing: covering the town from the paving to the roofs, and placed so that the wall stands
 * half way between two rows of probes. That is the worst place for a thin wall to be, and the honest one to show:
 * the plain blend then takes half its light for a spot just behind the wall from the probes in front of it.
 */
export function bounceGridShape(layout: TownLayout, spacingM: number): ProbeGridShape {
    const widthM = layout.blocksX * layout.pitchX - layout.streetW + GRID_MARGIN_M * 2
    const depthM = layout.blocksZ * layout.pitchZ - layout.streetW + GRID_MARGIN_M * 2
    const nx = Math.ceil(widthM / spacingM) + 1
    const ny = Math.max(2, Math.ceil((GRID_CEILING_M - GRID_FLOOR_M) / spacingM) + 1)
    // Rows along z stand at the wall's z plus half a spacing, and every whole spacing from there.
    const wallZ = layout.originZ + layout.pitchZ + layout.blockD / 2
    const row = wallZ + spacingM / 2
    const originZ = row - Math.ceil((row + depthM / 2) / spacingM) * spacingM
    const nz = Math.ceil((depthM / 2 - originZ) / spacingM) + 1
    return {
        nx,
        ny,
        nz,
        // Centred along x: the town is centred on the origin.
        originX: (-(nx - 1) * spacingM) / 2,
        originY: GRID_FLOOR_M,
        originZ,
        spacingM,
    }
}
