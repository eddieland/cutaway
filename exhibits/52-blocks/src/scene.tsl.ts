import { DoubleSide, Vector3 } from 'three'
import type { Texture } from 'three'
import { faceDirection, float, mix, normalGeometry, positionWorld, step, texture, uniform, uv, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** 1 where a coordinate is within a hair of a whole number: on the boundary between two blocks. */
function onBoundary(coordinate: Node<'float'>): Node<'float'> {
    const within = coordinate.fract()
    return float(1).sub(step(0.045, within).mul(step(within, 0.955)))
}

/**
 * The voxel surface, coloured from the kit's palette.
 *
 * Under the Lens the terrain is cut open: everything on the camera's side of a vertical
 * plane is not drawn, so the view goes inside. What shows there is the back of the surface,
 * drawn as blueprint, and nothing else, because nothing else was ever built. Beyond the cut
 * the surface wears its block edges.
 *
 * `cut` is the plane: x and y are its horizontal normal (pointing at the camera), z its
 * distance term, so a point is on the camera's side when x * px + y * pz + z > 0.
 */
export function createVoxelMaterial(stage: StageUniforms, palette: Texture) {
    const material = new MeshBasicNodeMaterial()
    const cut = uniform(new Vector3(0, 1, 0))
    const lens = lensMask(stage)
    const cameraSide = step(0, positionWorld.x.mul(cut.x).add(positionWorld.z.mul(cut.y)).add(cut.z))
    material.maskNode = lens.mul(cameraSide).lessThan(0.5)
    material.side = DoubleSide

    const shaded = lit(stage, texture(palette, uv()).rgb, normalGeometry.toVarying())
    // A block edge is where at least two of the three coordinates sit on a block boundary.
    const boundaries = onBoundary(positionWorld.x).add(onBoundary(positionWorld.y)).add(onBoundary(positionWorld.z))
    const edge = step(1.5, boundaries)
    const ink = swatch(PALETTE.ink.hex)
    const outlined = mix(shaded.mul(0.55), ink, edge.mul(0.6))
    const front = mix(shaded, outlined, lens)
    // Back faces are only ever seen through the cut: the inside of the shell.
    const inside = mix(swatch(PALETTE.stage.hex).add(0.03), ink, edge.mul(0.45))
    const isBack = float(1).sub(faceDirection).mul(0.5)
    material.colorNode = vec4(fogged(stage, mix(front, inside, isBack), positionWorld), 1)
    material.fog = false
    return { material, cut }
}
