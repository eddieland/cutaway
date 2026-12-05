import { Vector2, Vector4 } from 'three'
import type { Texture } from 'three'
import {
    Fn,
    If,
    Loop,
    cos,
    float,
    floor,
    fract,
    length,
    min,
    mix,
    normalGeometry,
    positionGeometry,
    select,
    sin,
    storage,
    texture,
    uint,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, gpuCullLookup, lensMask, lit, swatch } from '@cutaway/gfx'
import type { GpuCullBuffers, StageUniforms } from '@cutaway/gfx'

function rotateY(v: Node<'vec3'>, yaw: Node<'float'>): Node<'vec3'> {
    const c = cos(yaw)
    const s = sin(yaw)
    return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
}

/**
 * The material for kind `kind`'s indirect draw. Instance N of the draw is the Nth survivor in that kind's stretch of
 * the visible list; its transform is read through that. Each object is turned by a hash of its number, so the field
 * is not rows of identical crates, and the sphere it was tested with covers it at any turn.
 */
export function createSieveMaterial(
    stage: StageUniforms,
    buffers: GpuCullBuffers,
    kind: number,
    palette: Texture,
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const object = gpuCullLookup(buffers, kind)
    const yaw = fract(object.id.toFloat().mul(0.618_034)).mul(Math.PI * 2)
    const world = rotateY(positionGeometry.mul(object.scale), yaw).add(object.position)
    material.positionNode = world
    const normal = rotateY(normalGeometry, yaw).toVarying()
    const shaded = lit(stage, texture(palette, uv()).rgb, normal)
    // Under the Lens, everything drawn is tinted the shared language's green: here that is every survivor.
    const drawn = mix(shaded, swatch(PALETTE.drawn.hex).mul(shaded.add(0.25)), 0.75)
    material.colorNode = vec4(fogged(stage, mix(shaded, drawn, lensMask(stage)), world.toVarying()), 1)
    material.fog = false
    return material
}

/** Instances sampled per strip pixel along each axis: 16 reads a pixel. */
const SAMPLES = 4

/**
 * The strip: the survival buffer as a picture, one cell of the field per instance, in buffer order. Because the
 * field is laid out in buffer order, the picture is a map, and what the frustum kept is a lit wedge in it. Each
 * pixel covers several instances and shows the share that survived. The culling camera is a dot.
 */
export function createStripMaterial(buffers: GpuCullBuffers) {
    /** The strip's corners in clip space: left, bottom, right, top. */
    const rect = uniform(new Vector4(-0.9, -0.9, -0.5, -0.5))
    const count = uniform(0, 'uint')
    const side = uniform(1)
    /** Instances across one pixel of the strip. */
    const cellsPerPx = uniform(1)
    /** The culling camera, as a fraction of the field across and down. */
    const camera = uniform(new Vector2(0.5, 0.5))
    const survived = storage(buffers.survived, 'uint', buffers.capacity).toReadOnly()

    const material = new MeshBasicNodeMaterial()
    const corner = positionGeometry.xy.add(0.5)
    material.vertexNode = vec4(mix(rect.xy, rect.zw, corner), 0, 1)

    const where = vec2(uv().x, float(1).sub(uv().y))
    const share = Fn(() => {
        const kept = float(0).toVar()
        const seen = float(0).toVar()
        Loop(SAMPLES * SAMPLES, ({ i }) => {
            const sx = i.mod(SAMPLES).toFloat().add(0.5).div(SAMPLES).sub(0.5)
            const sy = i.div(SAMPLES).toFloat().add(0.5).div(SAMPLES).sub(0.5)
            const cell = floor(where.mul(side).add(vec2(sx, sy).mul(cellsPerPx)))
            const index = uint(cell.y.mul(side).add(cell.x))
            const inField = cell.x.greaterThanEqual(0).and(cell.x.lessThan(side)).and(index.lessThan(count))
            If(inField, () => {
                seen.addAssign(1)
                kept.addAssign(survived.element(index).toFloat())
            })
        })
        return vec2(kept, seen)
    })()
    const shown = share.x.div(share.y.max(1))
    const empty = share.y.lessThan(0.5)
    const dark = swatch(PALETTE.stage.hex).mul(2.6)
    const map = mix(dark, swatch(PALETTE.drawn.hex), min(shown.mul(1.6), 1))
    const dot = length(where.sub(camera)).lessThan(0.025)
    const picture = select(dot, swatch(PALETTE.frustum.hex), select(empty, swatch(PALETTE.stage.hex), map))
    material.colorNode = vec4(picture, 1)
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    return { material, uniforms: { rect, count, side, cellsPerPx, camera } }
}

export type StripMaterial = ReturnType<typeof createStripMaterial>
