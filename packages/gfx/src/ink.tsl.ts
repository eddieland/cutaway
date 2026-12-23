import { Vector2 } from 'three'
import {
    abs,
    attribute,
    float,
    fwidth,
    length,
    max,
    min,
    positionGeometry,
    smoothstep,
    uniform,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

/** One rounded box a shape: a line is a long one with round ends, a dot is one as long as it is wide. */
export function createInkMaterial(space: 'ground' | 'screen', heightM: number) {
    const material = new MeshBasicNodeMaterial()
    const screen = uniform(new Vector2(1, 1))
    const place = attribute<'vec4'>('inkPlace', 'vec4')
    const turn = attribute<'vec4'>('inkTurn', 'vec4')
    const tint = varying(attribute<'vec4'>('inkColor', 'vec4'))
    // A little larger than the shape, so that its soft edge has somewhere to fall off.
    const spread = space === 'screen' ? 1 : 0.15
    const inside = positionGeometry.xy.mul(place.zw.add(spread))
    const flat = place.xy.add(turn.xy.mul(inside.x)).add(vec2(turn.y.negate(), turn.x).mul(inside.y)).toVar()
    if (space === 'screen') {
        const clip = flat.div(screen).mul(2).sub(1)
        material.vertexNode = vec4(clip.x, clip.y.negate(), 0, 1)
    } else {
        material.positionNode = vec3(flat.x, float(heightM), flat.y)
    }
    const at = varying(inside)
    const half = varying(place.zw)
    const radius = varying(turn.z)
    const corner = abs(at).sub(half).add(radius)
    const distance = length(max(corner, 0))
        .add(min(max(corner.x, corner.y), 0))
        .sub(radius)
    const soft = fwidth(distance).max(1e-4)
    material.colorNode = vec4(tint.xyz, 1)
    material.opacityNode = tint.w.mul(float(1).sub(smoothstep(soft.negate(), soft, distance)))
    material.transparent = true
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    // The quad is turned to lie flat, and may face either way.
    material.side = 2
    return { material, screen }
}
