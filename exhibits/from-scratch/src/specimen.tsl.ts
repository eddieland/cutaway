import {
    attribute,
    ceil,
    dot,
    float,
    floor,
    fwidth,
    max,
    min,
    mix,
    modelWorldMatrix,
    normalize,
    positionLocal,
    positionWorld,
    sin,
    smoothstep,
    uniform,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lensMask, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

import { BANDS, CHECKER_DARK, CHECKER_SQUARES, WAVE } from './programs.ts'

export interface SpecimenMaterial {
    readonly material: MeshBasicNodeMaterial
    /** Which fragment program runs: an index into `PROGRAM_NAMES`. */
    readonly program: { value: number }
    /** 1 blends what the corners carry across each triangle; 0 hands every pixel its triangle's first corner. */
    readonly blend: { value: number }
    /** 1 runs the vertex program that sways the model; 0 leaves the vertices where they are. */
    readonly wave: { value: number }
}

/** A direction in the model's space, turned into the world's. The model only turns and grows, so this is enough. */
function toWorld(direction: Node<'vec3'>): Node<'vec3'> {
    return normalize(modelWorldMatrix.mul(vec4(direction, 0)).xyz)
}

/**
 * The model as the graphics card draws it: programs.ts over again, as shaders. The vertex stage runs once for each
 * corner and may move it (the sway); what it passes on is blended across the triangle; the fragment stage runs
 * once for each pixel and turns its share into a color. `program` picks which of the four fragment programs.
 *
 * Under the Lens the triangles themselves show: thin lines on darkened geometry.
 */
export function createSpecimenMaterial(stage: StageUniforms): SpecimenMaterial {
    const material = new MeshBasicNodeMaterial()
    const program = uniform(2)
    const blend = uniform(1)
    const wave = uniform(0)

    // ----- The vertex program: one run per corner -----
    const height = positionLocal.y
    const sway = sin(height.mul(WAVE.perM).add(stage.timeS.mul(WAVE.perS)))
        .mul(height)
        .mul(WAVE.reachM)
        .mul(wave)
    material.positionNode = positionLocal.add(vec3(sway, 0, 0))

    // ----- What the corners hand on, blended or not -----
    const normal = mix(toWorld(attribute('cornerNormal', 'vec3')), toWorld(attribute('normal', 'vec3')), blend)
    const carried = mix(attribute('cornerColor', 'vec3'), attribute('color', 'vec3'), blend)
    const place = mix(attribute('cornerUv', 'vec2'), attribute('uv', 'vec2'), blend)

    // ----- The fragment programs: one run per pixel -----
    const square = floor(place.x.mul(CHECKER_SQUARES)).add(floor(place.y.mul(CHECKER_SQUARES)))
    const paint = square.mod(2).lessThan(0.5).select(1, CHECKER_DARK)
    const albedo = carried.mul(paint)
    const n = normalize(normal)
    const facing = max(dot(n, stage.keyDirection), 0).mul(1.25)
    const fill = mix(stage.groundColor, stage.skyColor, n.y.mul(0.5).add(0.5))
    const arriving = stage.keyColor.mul(facing).add(fill)
    const asColor = albedo
    const asNormal = n.mul(0.5).add(0.5)
    const asLight = albedo.mul(arriving)
    const asBands = albedo.mul(ceil(arriving.mul(BANDS)).div(BANDS))
    const shaded = program
        .lessThan(0.5)
        .select(asColor, program.lessThan(1.5).select(asNormal, program.lessThan(2.5).select(asLight, asBands)))

    // ----- The Lens: the triangles -----
    const corner = attribute('corner', 'vec3')
    const toEdge = min(corner.x, min(corner.y, corner.z))
    const line = float(1).sub(smoothstep(0, fwidth(toEdge).mul(1.6), toEdge))
    const blueprint = mix(shaded.mul(0.22), swatch(PALETTE.ink.hex), line)
    const color = mix(shaded, blueprint, lensMask(stage))
    material.colorNode = vec4(fogged(stage, color, positionWorld), 1)
    material.fog = false
    return { material, program, blend, wave }
}
