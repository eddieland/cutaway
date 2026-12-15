import { Color } from 'three'
import type { Texture } from 'three'
import {
    clamp,
    dot,
    fwidth,
    max,
    mix,
    select,
    smoothstep,
    sqrt,
    texture,
    uint,
    uniform,
    varying,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { LOD_RAMP, PALETTE } from '@cutaway/core'
import { CLUSTER_LIST_DRAWN, fogged, hatch, lensMask, lit, pullTriangle, swatch } from '@cutaway/gfx'
import type { ClusterDraw, StageUniforms } from '@cutaway/gfx'

import { HEIGHT_STEPS, NORMAL_SCALE, NORMAL_ZERO } from './heights.ts'

/** The island's heights as scene.ts uploads them (heights.ts packs the bytes), and what the bytes mean. */
export interface IslandGround {
    readonly heights: Texture
    /** Cells along the island's side: the picture has one texel more. */
    readonly side: number
    readonly sizeM: number
    /** The island's lowest ground, and how far above that its highest is. */
    readonly lowM: number
    readonly rangeM: number
}

// The art kit's own colors (its palette texture, read off once), so the island sits beside every other exhibit's
// ground: sand at the shore, grass, forest higher up, bare rock where it is steep, pale stone on the summits.
const SAND = 0xe2bb8a
const GRASS = 0x009257
const FOREST = 0x086c59
const ROCK = 0x8f867e
const SUMMIT = 0xbbc6cb
/** The shore is level ground within a hand of the sea: sand up to here. */
const SAND_TOP_M = 0.45
const FOREST_FROM_M = 5.2
const SUMMIT_FROM_M = 9.6
/** Ground whose normal's y is under this is bare rock: steeper than about 24 degrees. */
const ROCK_NORMAL_Y = 0.91
/**
 * How many times steeper than it is the light takes the ground to be. Half the island slopes under 8 degrees:
 * lit truly, a hill and a hollow differ by a few parts in a hundred and the island is a painted sheet.
 */
const RELIEF = 3
/** How much darker the steepest ground is than level ground, whichever way it faces: a crater's wall all round. */
const SLOPE_SHADE = 0.3
const CONTOUR_EVERY_M = 1
/** How much darker a contour line is than the ground it crosses. */
const CONTOUR_SHADE = 0.4

/** Of a drawn triangle's color under the Lens: the level's tint alone, its own facet, its cluster's shade. */
const TINT_SHARE = 0.75
const FACET_SHARE = 0.13
const PATCH_SHARE = 0.12
/**
 * How hard a facet's lean is pressed into its share. The ground is nearly level, and two facets that meet differ
 * by a degree or two: at a gain of 1 that is a part in a hundred, and no triangle would show.
 */
const FACET_GAIN = 6

const RAMP = LOD_RAMP.map((hex) => new Color(hex))

/**
 * The heat ramp's color for a level, as core's `lodRampHex` picks it: white is the island as modeled, and every
 * level past the ramp's end is its last color, deep red.
 */
function levelTint(level: Node<'uint'>): Node<'vec3'> {
    const last = RAMP.length - 1
    let tint: Node<'vec3'> = vec3(RAMP[last]?.r ?? 0, RAMP[last]?.g ?? 0, RAMP[last]?.b ?? 0)
    for (let step = last - 1; step >= 0; step--) {
        const color = RAMP[step]
        tint = select(level.equal(uint(step)), vec3(color?.r ?? 0, color?.g ?? 0, color?.b ?? 0), tint)
    }
    return tint
}

/** 0 below `edge` and 1 above it, with the step a pixel wide: sharp close up, and it does not crawl far away. */
function above(value: Node<'float'>, edge: number): Node<'float'> {
    const pixel = max(fwidth(value), 1e-5)
    return smoothstep(pixel.negate(), pixel, value.sub(edge))
}

/**
 * The island, two ways in one material.
 *
 * As the visitor sees it: shaded from its heights. Every pixel looks its normal and its height up in the picture
 * of the island by where it is in the world, so color and light do not depend on which triangles were drawn. A
 * coarser level moves the surface by under the allowed error, and what is painted on it by as little.
 *
 * Inside the Lens, and for the observer: the triangles really drawn. Each is tinted by its cluster's level on the
 * shared heat ramp, which carries three quarters of the color, so a level reads where a triangle is a sliver a
 * pixel thin. The rest is the triangle's own facet, lighter where it leans toward the light, and a shade of its
 * cluster's own, so near the eye the facets show and further off the clusters do, as patches that grow with
 * distance.
 */
export function createIslandMaterial(stage: StageUniforms, draw: ClusterDraw, ground: IslandGround) {
    const pulled = pullTriangle(draw, CLUSTER_LIST_DRAWN)
    const material = new MeshBasicNodeMaterial()
    material.positionNode = pulled.position
    const world = varying(pulled.position)

    // ----- Shaded from the heights: one filtered lookup a pixel -----
    const { side, sizeM } = ground
    // Vertex i is the middle of texel i (heights.ts's heightTextureCoordinate).
    const at = world.xz
        .div(sizeM)
        .add(0.5)
        .mul(side)
        .add(0.5)
        .div(side + 1)
    const texel = texture(ground.heights, at)
    const normalX = texel.r.mul(255).sub(NORMAL_ZERO).div(NORMAL_SCALE)
    const normalZ = texel.g.mul(255).sub(NORMAL_ZERO).div(NORMAL_SCALE)
    // Blending shortens a normal a little; the y that is left over makes it whole again.
    const normalY = sqrt(max(normalX.mul(normalX).add(normalZ.mul(normalZ)).oneMinus(), 0)).toVar()
    const heightM = texel.b
        .mul(255 * 256)
        .add(texel.a.mul(255))
        .mul(ground.rangeM / HEIGHT_STEPS)
        .add(ground.lowM)
        .toVar()
    // The bands are worked out here, from the blended height and slope, and not stored as colors: the shore's
    // edge is then sharp however large a texel is on the screen. It is the only edge. Grass thickens into forest
    // and thins to rock by degrees, or the island is a camouflage of flat patches whose outlines hide its shape.
    const green = mix(swatch(GRASS), swatch(FOREST), smoothstep(FOREST_FROM_M - 1.2, FOREST_FROM_M + 1.2, heightM))
    const high = mix(green, swatch(SUMMIT), smoothstep(SUMMIT_FROM_M - 0.8, SUMMIT_FROM_M + 0.8, heightM))
    const bare = mix(swatch(ROCK), high, smoothstep(ROCK_NORMAL_Y - 0.05, ROCK_NORMAL_Y + 0.05, normalY))
    const albedo = mix(swatch(SAND), bare, above(heightM, SAND_TOP_M))
    // A line every meter up, as on a map, the lowest along the shore: what tells the eye a hill from a hollow
    // when it stands on one. It is read from the heights like the rest, not carried by the triangles.
    const turns = heightM.sub(SAND_TOP_M).div(CONTOUR_EVERY_M)
    const turnsAPixel = max(fwidth(turns), 1e-5)
    const fromLinePx = turns.sub(0.5).fract().sub(0.5).abs().div(turnsAPixel)
    // Lines closer together than a few pixels would be a gray wash, and then a crawl: they fade out first. Each
    // falling step is one minus a rising one: with its edges the other way round, the shading languages leave
    // smoothstep undefined, whatever this adapter does with it.
    const line = smoothstep(0.4, 1.4, fromLinePx)
        .oneMinus()
        .mul(smoothstep(0.12, 0.35, turnsAPixel).oneMinus())
        .mul(above(heightM, SAND_TOP_M - 0.1))
    const steep = smoothstep(0.8, 1, normalY).oneMinus().mul(SLOPE_SHADE)
    const toned = albedo.mul(steep.oneMinus()).mul(line.mul(CONTOUR_SHADE).oneMinus())
    const shaded = lit(stage, toned, vec3(normalX.mul(RELIEF), normalY, normalZ.mul(RELIEF)))

    // ----- The triangles really drawn: worked out once a triangle, in the vertex stage -----
    // How far the facet leans toward the key light's side, which is what tells one facet from the next on
    // ground that is nearly level everywhere.
    const lean = clamp(dot(pulled.normal.xz, stage.keyDirection.xz).mul(FACET_GAIN).add(0.5), 0, 1)
    const patch = pulled.cluster.toFloat().mul(0.618034).fract()
    const drawn = varying(
        levelTint(pulled.word2).mul(lean.mul(FACET_SHARE).add(patch.mul(PATCH_SHARE)).add(TINT_SHARE)),
    )

    /** 1 while the Lens applies. 0 while frozen: the observer sees the triangles anyway, and the inset is the
     * frozen camera's own picture, whichever side of the Lens it lies on. */
    const lens = uniform(1)
    const diagnostic = max(lensMask(stage).mul(lens), stage.xray)
    material.colorNode = vec4(fogged(stage, mix(shaded, drawn, diagnostic), world), 1)
    material.fog = false
    return { material, lens }
}

/**
 * What shows through a hole: red hatching, the shared look of something that failed. It lies under the whole
 * island and is seen only where the surface tore. Never by the observer, whose culled clusters are see-through
 * hatching already: there it would show through all of them.
 */
export function createUnderlayMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const red = swatch(PALETTE.chunkFailed.hex)
    material.colorNode = vec4(mix(red.mul(0.25), red, hatch(9)), 1)
    material.maskNode = stage.xray.lessThan(0.5)
    material.fog = false
    return material
}
