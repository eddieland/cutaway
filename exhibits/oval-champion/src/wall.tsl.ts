import type { DataTexture } from 'three'
import {
    attribute,
    clamp,
    dot,
    float,
    floor,
    ivec2,
    mix,
    normalWorld,
    positionGeometry,
    smoothstep,
    texture,
    textureLoad,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { landPaint, landSide } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'
import { GRID_H, GRID_W, LAND_H_M, LAND_W_M } from '@cutaway/sim'

/**
 * Many small lands in one draw. Their roads lie side by side in one texture, `columns` by `rows` of them; each
 * instance says where on the board it lies, how large it is, which road is its own and how its exam went.
 */
export function createWallMaterial(stage: StageUniforms, fields: DataTexture, columns: number, rows: number) {
    const material = new MeshBasicNodeMaterial()
    /** x, z, scale, and which road. */
    const tile = attribute<'vec4'>('tilePlace', 'vec4')
    /** The road's length in meters, and how gray it is: 1 where the exam was failed. */
    const about = varying(attribute<'vec2'>('tileAbout', 'vec2'))
    material.positionNode = positionGeometry.mul(tile.z).add(vec3(tile.x, 0, tile.y))

    const place = varying(positionGeometry.xz)
    const which = floor(varying(tile.w).add(0.5)).toVar()
    const corner = vec2(which.mod(columns), floor(which.div(columns))).mul(vec2(GRID_W, GRID_H))
    // Held inside its own field: the next road is one texel away.
    const gridPoint = clamp(
        place.add(vec2(LAND_W_M / 2, LAND_H_M / 2)),
        vec2(0, 0),
        vec2(GRID_W - 1, GRID_H - 1),
    ).toVar()
    const size = vec2(GRID_W * columns, GRID_H * rows)
    const room = texture(fields, corner.add(gridPoint).add(0.5).div(size)).x.toVar()
    const along = textureLoad(fields, ivec2(corner.add(floor(gridPoint.add(0.5))))).y.toVar()
    const paint = landPaint(stage, place, room, along, about.x).toVar()

    // A failed road goes gray and dark; the cross on it says the same without the color.
    const gray = vec3(dot(paint, vec3(0.3, 0.59, 0.11)))
    const failed = mix(paint, gray, 0.75).mul(0.42)
    const top = mix(paint, failed, about.y)
    const up = smoothstep(0.4, 0.6, normalWorld.y)
    const side = landSide(stage).mul(mix(float(1), float(0.42), about.y))
    material.colorNode = vec4(mix(side, top, up), 1)
    material.fog = false
    return material
}
