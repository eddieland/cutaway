import { Color, Vector3 } from 'three'
import {
    cameraPosition,
    dot,
    float,
    length,
    max,
    mix,
    normalize,
    screenCoordinate,
    smoothstep,
    step,
    uniform,
    vec3,
} from 'three/tsl'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'

/**
 * The stage: one light rig, one fog, one Lens, shared by every material in every exhibit.
 * "Same world, new lens" starts here.
 */
export function createStageUniforms() {
    return {
        /** Simulated time from the fixed clock, so sway is identical on every run. */
        timeS: uniform(0),
        /** Distance fog. Set per view: the observer needs to see further than the player. */
        fogNearM: uniform(40),
        fogFarM: uniform(80),
        /** Dioramas fade into the dark beyond this distance from the world origin. */
        islandRadiusM: uniform(1e6),
        /** 1 while rendering an X-ray view (the observer), where flags show without the Lens. */
        xray: uniform(0),
        /** Lens circle in physical pixels: centre x, centre y, radius. */
        lensCircle: uniform(new Vector3(0, 0, 0)),
        /** Which Lens shape is on: x = circle, y = wipe (diagnostic left of centre x), z = full. */
        lensMode: uniform(new Vector3(0, 0, 0)),
        stageColor: uniform(new Color(PALETTE.stage.hex)),
        keyDirection: uniform(new Vector3(0.45, 0.8, 0.35).normalize()),
        keyColor: uniform(new Color(1, 0.86, 0.68)),
        skyColor: uniform(new Color(0.34, 0.44, 0.62)),
        groundColor: uniform(new Color(0.16, 0.13, 0.12)),
    }
}

export type StageUniforms = ReturnType<typeof createStageUniforms>

/** 1 inside the Lens, 0 outside. One shared uniform; no second render of the scene. */
export function lensMask(stage: StageUniforms): Node<'float'> {
    const toCentre = screenCoordinate.xy.sub(stage.lensCircle.xy)
    const circle = float(1).sub(step(stage.lensCircle.z, length(toCentre)))
    const wipe = step(screenCoordinate.x, stage.lensCircle.x)
    return max(max(circle.mul(stage.lensMode.x), wipe.mul(stage.lensMode.y)), stage.lensMode.z).toVar()
}

/** Warm key light plus a cool sky fill. No shadow maps: cheap, and the same on every device. */
export function lit(stage: StageUniforms, albedo: Node<'vec3'>, normalWorld: Node<'vec3'>): Node<'vec3'> {
    const n = normalize(normalWorld)
    const key = max(dot(n, stage.keyDirection), 0)
    const fill = mix(stage.groundColor, stage.skyColor, n.y.mul(0.5).add(0.5))
    return albedo.mul(stage.keyColor.mul(key).mul(1.25).add(fill))
}

/** Fade to the dark stage with distance from the camera and from the diorama's centre. */
export function fogged(stage: StageUniforms, color: Node<'vec3'>, positionWorld: Node<'vec3'>): Node<'vec3'> {
    const distance = length(positionWorld.sub(cameraPosition))
    const byDistance = smoothstep(stage.fogNearM, stage.fogFarM, distance)
    const fromCentre = length(positionWorld.xz)
    const byEdge = smoothstep(stage.islandRadiusM.mul(0.82), stage.islandRadiusM, fromCentre)
    return mix(color, stage.stageColor, max(byDistance, byEdge))
}

/** Diagonal hatch in screen space. Pairs with colour so flags survive colour blindness. */
export function hatch(periodPx = 9): Node<'float'> {
    const diagonal = screenCoordinate.x.add(screenCoordinate.y)
    return step(0.5, diagonal.div(periodPx).fract())
}

export function swatch(hex: number): Node<'vec3'> {
    const c = new Color(hex)
    return vec3(c.r, c.g, c.b)
}
