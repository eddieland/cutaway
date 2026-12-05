import {
    abs,
    clamp,
    dot,
    float,
    floor,
    int,
    ivec2,
    length,
    max,
    mix,
    normalize,
    select,
    texture,
    textureLoad,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import type { Node } from 'three/webgpu'

import { DEPTH_SIDE, NORMAL_BIAS, SH_Y0, SH_Y1 } from '@cutaway/core'

import { PROBE_DEPTH_PER_ROW, PROBE_SH_PER_ROW, PROBE_TILE } from './probe-field.ts'
import type { ProbeField } from './probe-field.ts'

/** The least spread a view distance is given, in spacings. The same number as in `core/probe-grid.ts`. */
const MIN_SPREAD = 0.06

/** A probe's twelve floats as the three texels they are stored in. */
interface ShTexels {
    a: Node<'vec4'>
    b: Node<'vec4'>
    c: Node<'vec4'>
}

/** What the blend reads a grid from: a `ProbeField`, or anything laid out as one (`live-probes.ts`). */
export type ProbeSource = Pick<ProbeField, 'lightNode' | 'depthNode' | 'capacity'> & {
    readonly uniforms: Pick<ProbeField['uniforms'], 'origin' | 'size' | 'spacingM' | 'visibility'>
}

function loadSh(field: ProbeSource, probe: Node<'int'>): ShTexels {
    const x = probe.mod(int(PROBE_SH_PER_ROW)).mul(int(3))
    const y = probe.div(int(PROBE_SH_PER_ROW))
    return {
        a: textureLoad(field.lightNode, ivec2(x, y)),
        b: textureLoad(field.lightNode, ivec2(x.add(int(1)), y)),
        c: textureLoad(field.lightNode, ivec2(x.add(int(2)), y)),
    }
}

/**
 * Spherical harmonics to the light on a normal: `shIrradiance` in `core/sh.ts`, on the GPU. The twelve floats run
 * coefficient by coefficient, so the four colors straddle the texels.
 */
function shToIrradiance(sh: ShTexels, normal: Node<'vec3'>): Node<'vec3'> {
    const average = sh.a.xyz
    const leanY = vec3(sh.a.w, sh.b.x, sh.b.y)
    const leanZ = vec3(sh.b.z, sh.b.w, sh.c.x)
    const leanX = sh.c.yzw
    const k1 = ((2 * Math.PI) / 3) * SH_Y1
    const lean = leanY.mul(normal.y).add(leanZ.mul(normal.z)).add(leanX.mul(normal.x))
    return max(average.mul(Math.PI * SH_Y0).add(lean.mul(k1)), vec3(0))
}

/** The light probe `probe` holds for a surface facing `normal`. For drawing the probes themselves. */
export function probeIrradianceAt(field: ProbeSource, probe: Node<'int'>, normal: Node<'vec3'>): Node<'vec3'> {
    return shToIrradiance(loadSh(field, probe), normal)
}

/** A unit direction as a point in the octahedral square: `octEncode` in `core/probe-grid.ts`. */
function octEncode(direction: Node<'vec3'>): Node<'vec2'> {
    const sum = abs(direction.x).add(abs(direction.y)).add(abs(direction.z))
    const upper = direction.xz.div(sum)
    const signs = vec2(select(upper.x.lessThan(0), -1, 1), select(upper.y.lessThan(0), -1, 1))
    const lower = float(1).sub(abs(upper.yx)).mul(signs)
    return select(direction.y.lessThan(0), lower, upper).mul(0.5).add(0.5)
}

/**
 * The light arriving at a point from the probe grid: the eight probes round it, blended. This is `sampleProbes` in
 * `core/probe-grid.ts` again, step for step, and that file is the place to read it. A JavaScript loop writes the
 * eight corners out one after another; there is no loop in the shader.
 *
 * Per pixel: 24 exact reads of the light texture and 8 filtered samples of the view distances.
 */
export function probeIrradiance(field: ProbeSource, position: Node<'vec3'>, normalWorld: Node<'vec3'>): Node<'vec3'> {
    const { origin, size, spacingM, visibility } = field.uniforms
    const normal = normalize(normalWorld).toVar()
    // Step 1: off the surface.
    const asked = position.add(normal.mul(spacingM.mul(NORMAL_BIAS))).toVar()
    // Step 2: the cell, and how far across it.
    const inGrid = asked.sub(origin).div(spacingM)
    const base = clamp(floor(inGrid), vec3(0), size.sub(2)).toVar()
    const across = clamp(inGrid.sub(base), 0, 1).toVar()
    const least = spacingM.mul(MIN_SPREAD)
    const tileTexels = vec2(PROBE_DEPTH_PER_ROW * PROBE_TILE, float(PROBE_TILE))
    const rows = float(Math.ceil(field.capacity / PROBE_DEPTH_PER_ROW))

    let a: Node<'vec4'> = vec4(0)
    let b: Node<'vec4'> = vec4(0)
    let c: Node<'vec4'> = vec4(0)
    let total: Node<'float'> = float(0)
    for (let corner = 0; corner < 8; corner++) {
        const step = vec3(corner & 1, (corner >> 1) & 1, corner >> 2)
        const cell = base.add(step)
        const probe = cell.x.add(size.x.mul(cell.y.add(size.y.mul(cell.z)))).toInt()
        // Step 3: the trilinear share.
        const share = mix(float(1).sub(across), across, step)
        const trilinear = share.x.mul(share.y).mul(share.z)
        // Step 4: which way the probe is, and whether it can see this far.
        const toPoint = asked.sub(origin.add(cell.mul(spacingM)))
        const distance = max(length(toPoint), 1e-6)
        const direction = toPoint.div(distance)
        const facing = dot(direction, normal).negate().add(1).mul(0.5)
        const tile = vec2(probe.mod(int(PROBE_DEPTH_PER_ROW)).toFloat(), probe.div(int(PROBE_DEPTH_PER_ROW)).toFloat())
        const texel = tile.mul(PROBE_TILE).add(1).add(octEncode(direction).mul(DEPTH_SIDE))
        const seenFar = texture(field.depthNode, texel.div(vec2(tileTexels.x, tileTexels.y.mul(rows)))).xy
        const variance = max(seenFar.y.sub(seenFar.x.mul(seenFar.x)), least.mul(least))
        const beyond = max(distance.sub(seenFar.x), 0)
        const chance = variance.div(variance.add(beyond.mul(beyond)))
        const seen = chance.mul(chance).mul(chance)
        const judged = trilinear.mul(facing.mul(facing).add(0.2)).mul(seen).add(trilinear.mul(1e-4))
        const weight = mix(trilinear, judged, visibility)
        // Step 5, first half: mix the probes' spherical harmonics.
        const sh = loadSh(field, probe)
        a = a.add(sh.a.mul(weight))
        b = b.add(sh.b.mul(weight))
        c = c.add(sh.c.mul(weight))
        total = total.add(weight)
    }
    const scale = float(1).div(max(total, 1e-8))
    return shToIrradiance({ a: a.mul(scale), b: b.mul(scale), c: c.mul(scale) }, normal).toVar()
}

/**
 * The lit path beside the stage's own `lit()`: a surface lit by the sun and by the probe grid. `sunlight` is the
 * sun's light arriving on the surface, already cut by its angle and by shadow; `probeLight` is `probeIrradiance`.
 * A matte surface sends back its color's share of what arrives, spread over a hemisphere, hence the pi.
 */
export function litByProbes(
    field: ProbeField,
    albedo: Node<'vec3'>,
    sunlight: Node<'vec3'>,
    probeLight: Node<'vec3'>,
): Node<'vec3'> {
    return albedo.mul(sunlight.add(probeLight.mul(field.uniforms.strength))).div(Math.PI)
}
