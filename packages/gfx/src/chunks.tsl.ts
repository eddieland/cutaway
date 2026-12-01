import type { Texture } from 'three'
import {
    cameraPosition,
    cos,
    float,
    length,
    mix,
    normalGeometry,
    positionWorld,
    smoothstep,
    step,
    texture,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { WORLD_STREET } from '@cutaway/core'

import { fogged, lensMask, lit } from './stage.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/**
 * Material for streamed chunk geometry. The vertices arrive in world layout already, so
 * there is no instancing here: one mesh per upload slice. The normal's length carries the
 * ambient occlusion the decode worker baked.
 *
 * `grade` multiplies the colour. It is how a district gets its own look, and (the reason it
 * exists) its own shader, and therefore its own pipeline to compile.
 */
export function createChunkMaterial(
    stage: StageUniforms,
    palette: Texture,
    grade?: readonly [number, number, number],
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const normal = normalGeometry.toVarying()
    const open = length(normal)
    const albedo = texture(palette, uv()).rgb
    const graded = grade === undefined ? albedo : albedo.mul(vec3(grade[0], grade[1], grade[2]))
    const shaded = lit(stage, graded, normal).mul(open)

    // Under the Lens every chunk wears its own hue, so the seams between them show.
    const hue = uniform(0).onObjectUpdate(({ object }) => {
        const value: unknown = object?.userData['hue']
        return typeof value === 'number' ? value : 0
    })
    const tint = cos(hue.add(vec3(0, 0.33, 0.67)).mul(6.2832))
        .mul(0.5)
        .add(0.5)
    const base = mix(shaded, tint.mul(shaded.add(0.18)), lensMask(stage).mul(0.72))
    material.colorNode = vec4(fogged(stage, base, positionWorld), 1)
    material.fog = false
    return material
}

/** Colour nothing, cull nothing: the cheapest material that still makes a draw happen. */
export function createUploadMaterial(): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.colorNode = vec4(0, 0, 0, 1)
    material.fog = false
    return material
}

function band(value: Node<'float'>, from: number, to: number): Node<'float'> {
    return step(from, value).mul(step(value, to))
}

/**
 * The streamed world's ground, painted from the chunk layout alone: a street along every
 * chunk edge, an alley through the middle, sidewalks and lots. One quad and no texture, so
 * the ground is there before any chunk is, and a missing chunk shows as empty lots.
 */
export function createWorldGroundMaterial(
    stage: StageUniforms,
    chunkSizeM: number,
    patternFadeM?: readonly [number, number],
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const edge = WORLD_STREET.halfWidthM
    const walk = WORLD_STREET.sidewalkM
    const blockD = (chunkSizeM - edge * 2 - WORLD_STREET.alleyM) / 2
    // Position inside the chunk. `fract` keeps it positive on both sides of the origin.
    const cell = positionWorld.xz.div(chunkSizeM).fract().mul(chunkSizeM)
    const inX = band(cell.x, edge, chunkSizeM - edge)
    const block0 = band(cell.y, edge, edge + blockD)
    const block1 = band(cell.y, chunkSizeM - edge - blockD, chunkSizeM - edge)
    const inBlock = inX.mul(block0.add(block1))
    const lotsX = band(cell.x, edge + walk, chunkSizeM - edge - walk)
    const lots0 = band(cell.y, edge + walk, edge + blockD - walk)
    const lots1 = band(cell.y, chunkSizeM - edge - blockD + walk, chunkSizeM - edge - walk)
    const inLots = lotsX.mul(lots0.add(lots1))

    // Centre-line dashes down the middle of the edge streets, which is the chunk boundary.
    const line = 0.03
    const onEdgeX = float(1).sub(band(cell.x, line, chunkSizeM - line))
    const onEdgeZ = float(1).sub(band(cell.y, line, chunkSizeM - line))
    const dashes = vec2(step(0.5, cell.y.mul(1.2).fract()), step(0.5, cell.x.mul(1.2).fract()))
    const dash = onEdgeX.mul(dashes.x).add(onEdgeZ.mul(dashes.y)).min(1)

    const asphalt = vec3(0.05, 0.055, 0.07)
    const sidewalk = vec3(0.19, 0.2, 0.23)
    const lots = vec3(0.065, 0.095, 0.08)
    const paint = vec3(0.75, 0.7, 0.5)
    const painted = mix(mix(asphalt, paint, dash), mix(sidewalk, lots, inLots), inBlock)
    // Seen from far off, streets a fraction of a pixel wide shimmer. With a fade distance given, the pattern
    // gives way to its own average colour between the two distances, which is what a mipmap would do.
    const average = vec3(0.077, 0.098, 0.097)
    const far =
        patternFadeM === undefined
            ? float(0)
            : smoothstep(patternFadeM[0], patternFadeM[1], length(positionWorld.sub(cameraPosition)))
    const albedo = mix(painted, average, far)
    const shaded = lit(stage, albedo, vec3(0, 1, 0))
    const dimmed = mix(shaded, shaded.mul(0.45), lensMask(stage))
    material.colorNode = vec4(fogged(stage, dimmed, positionWorld), 1)
    material.fog = false
    return material
}
