import type { DataTexture, Texture } from 'three'
import {
    Fn,
    If,
    Loop,
    abs,
    float,
    floor,
    int,
    ivec2,
    max,
    min,
    mix,
    select,
    sqrt,
    texture,
    textureLoad,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { DEPTH_REACH, SH_Y0, SH_Y1, SOLID_SHARE, WALK_MAX_STEPS } from '@cutaway/core'
import type { SunAndSky } from '@cutaway/core'

import { PROBE_DEPTH_PER_ROW, PROBE_SH_PER_ROW, PROBE_TILE } from './probe-field.ts'
import type { ProbeField } from './probe-field.ts'
import { probeIrradiance } from './probe-light.tsl.ts'
import { createTreeWalk } from './ray-town.tsl.ts'

/** How far off a surface the ray to the sun starts: `SHADOW_BIAS_M` in `core/probe-gather.ts`. */
const SHADOW_BIAS_M = 0.01
/** What a ray's texel holds in alpha. */
const RAY_SKY = 0
const RAY_BEGAN_INSIDE = 1
const RAY_SHADED = 2
const RAY_SUNLIT = 3

/** What the five stages are built from. */
export interface LiveProbeInputs {
    readonly field: ProbeField
    /** The town that stands still, as a tree (`packRayTree`), and one texel a box of its colors. */
    readonly tree: DataTexture
    readonly colors: DataTexture
    readonly widthPx: number
    readonly nodeCount: number
    /** One texel a ray: its direction. */
    readonly directions: DataTexture
    readonly rayCount: number
    /** `rayCount` wide, a row for each texel of a probe's view distances: each ray's share of that texel. */
    readonly depthWeights: DataTexture
    /** `PROBE_TILE` square: which of a probe's texels each texel of its tile, border included, repeats. */
    readonly tileTexel: DataTexture
    readonly light: SunAndSky
}

export interface LiveProbeUniforms {
    /** Probes in the grid being gathered. */
    readonly count: { value: number }
    /** The one box that moves: its corners and its color. */
    readonly wallMin: { value: { set: (x: number, y: number, z: number) => unknown } }
    readonly wallMax: { value: { set: (x: number, y: number, z: number) => unknown } }
    readonly wallColor: { value: { set: (x: number, y: number, z: number) => unknown } }
}

export interface LiveProbeMaterials {
    readonly uniforms: LiveProbeUniforms
    /** Stage 1: one texel a ray of a probe. What it met: how far, which box, which wall of it, and the sun. */
    readonly rays: MeshBasicNodeMaterial
    /** Stage 2: a probe's light from its rays, lit by the sun alone. The bake's first pass. */
    readonly direct: MeshBasicNodeMaterial
    /** Stage 3: a probe's view distances from its rays. */
    readonly depth: MeshBasicNodeMaterial
    /** Stage 4: one texel a ray again. The light stage 2's probes send to the surface the ray met. */
    readonly arriving: MeshBasicNodeMaterial
    /** Stage 5: the light again, each surface now lit by the sun and by stage 4. The bake's second pass. */
    readonly bounced: MeshBasicNodeMaterial
}

/** The six walls of a box, by number: -x, +x, -y, +y, -z, +z. */
const wallNormal = (face: Node<'float'>): Node<'vec3'> => {
    const sign = select(face.mod(2).lessThan(0.5), float(-1), float(1))
    const axis = floor(face.div(2))
    return vec3(
        select(axis.lessThan(0.5), sign, float(0)),
        select(axis.greaterThan(0.5).and(axis.lessThan(1.5)), sign, float(0)),
        select(axis.greaterThan(1.5), sign, float(0)),
    )
}
const pixel = (widthPx: Node<'float'> | number, heightPx: Node<'float'> | number) => ({
    x: floor(uv().x.mul(widthPx)).toInt().toVar(),
    y: floor(float(1).sub(uv().y).mul(heightPx)).toInt().toVar(),
})

/**
 * `gatherProbe` in `core/probe-gather.ts` in the fragment stage, for every probe at once (docs/ROADMAP.md, Track R,
 * "every probe live"). Script gathers a probe ray by ray and adds each ray into the probe's twelve floats and its 64
 * view distances as it goes. A fragment shader writes one texel at a time and cannot do that, so the work is turned
 * round: first every ray of every probe is walked and what it met is stored, one texel a ray; then each texel of
 * the probes' textures reads its probe's rays back and adds up its own share.
 *
 * `rays`, `direct`, `depth` and `arriving` are textures the stages hand to one another; the caller makes them and
 * draws the stages in order.
 */
export function createLiveProbeMaterials(
    inputs: LiveProbeInputs,
    rays: Texture,
    direct: Texture,
    depth: Texture,
    arriving: Texture,
): LiveProbeMaterials {
    const { field, light, rayCount } = inputs
    const { origin, size, spacingM } = field.uniforms
    const count = uniform(0)
    const wallMin = uniform(vec3(0, 0, 0))
    const wallMax = uniform(vec3(0, 0, 0))
    const wallColor = uniform(vec3(1, 0, 0))
    const stepLimit = uniform(WALK_MAX_STEPS)
    const sun = vec3(...light.sun)
    /** The wall is the box after the tree's last. */
    const wallBox = inputs.colors.image.width * inputs.colors.image.height
    const { texel, walk } = createTreeWalk(inputs.tree, inputs.widthPx, inputs.nodeCount, stepLimit)

    /** Where the wall is met along a ray, or a miss: the slab test once more, for the one box not in the tree. */
    const meetWall = (from: Node<'vec3'>, direction: Node<'vec3'>) => {
        const inverse = vec3(1, 1, 1).div(direction).toVar()
        const t0 = wallMin.sub(from).mul(inverse).toVar()
        const t1 = wallMax.sub(from).mul(inverse).toVar()
        const enter = min(t0, t1).toVar()
        const leave = max(t0, t1).toVar()
        const near = max(max(enter.x, enter.y), enter.z).toVar()
        const far = min(min(leave.x, leave.y), leave.z).toVar()
        return { near, met: near.lessThanEqual(far).and(far.greaterThanEqual(0)) }
    }
    /** A probe's place: probes are numbered along x, then y, then z. */
    const probePosition = (probe: Node<'int'>): Node<'vec3'> => {
        const nx = size.x.toInt()
        const ny = size.y.toInt()
        const cell = vec3(probe.mod(nx).toFloat(), probe.div(nx).mod(ny).toFloat(), probe.div(nx.mul(ny)).toFloat())
        return origin.add(cell.mul(spacingM))
    }
    const directionOf = (ray: Node<'int'>): Node<'vec3'> => textureLoad(inputs.directions, ivec2(ray, int(0))).xyz

    // ----- Stage 1: the rays -----
    const raysMaterial = new MeshBasicNodeMaterial()
    raysMaterial.name = 'live-probes-rays'
    raysMaterial.fog = false
    raysMaterial.fragmentNode = Fn(() => {
        const at = pixel(rayCount, count)
        const from = probePosition(at.y).toVar()
        const direction = directionOf(at.x).toVar()
        const first = walk(from, direction, false)
        const best = first.best.toVar()
        const box = float(-1).toVar()
        const low = vec3(0, 0, 0).toVar()
        const high = vec3(0, 0, 0).toVar()
        If(first.found.greaterThanEqual(int(0)), () => {
            const upper = texel(first.found.mul(int(2)).add(int(1)))
            box.assign(upper.w)
            low.assign(texel(first.found.mul(int(2))).xyz)
            high.assign(upper.xyz)
        })
        const wall = meetWall(from, direction)
        If(wall.met.and(wall.near.lessThan(best)), () => {
            best.assign(max(wall.near, 0))
            box.assign(float(wallBox))
            low.assign(wallMin)
            high.assign(wallMax)
        })
        const answer = vec4(-1, 0, 0, RAY_SKY).toVar()
        If(box.greaterThanEqual(0), () => {
            // The wall of the box the ray landed on: the one the point is nearest to.
            const point = from.add(direction.mul(best)).toVar()
            const toLow = abs(point.sub(low)).toVar()
            const toHigh = abs(point.sub(high)).toVar()
            const nearest = float(1e30).toVar()
            const face = float(0).toVar()
            const walls: Node<'float'>[] = [toLow.x, toHigh.x, toLow.y, toHigh.y, toLow.z, toHigh.z]
            walls.forEach((distance, index) => {
                If(distance.lessThan(nearest), () => {
                    nearest.assign(distance)
                    face.assign(float(index))
                })
            })
            const normal = wallNormal(face).toVar()
            const flag = float(RAY_SHADED).toVar()
            If(best.lessThanEqual(0), () => {
                // The probe is inside this box: no surface anyone sees.
                flag.assign(RAY_BEGAN_INSIDE)
            }).ElseIf(normal.dot(sun).greaterThan(0), () => {
                // The second question, as E5.8 asks it: can the sun be seen from here?
                const start = point.add(normal.mul(SHADOW_BIAS_M)).toVar()
                const shadow = walk(start, sun, true)
                const behindWall = meetWall(start, sun)
                If(shadow.found.lessThan(int(0)).and(behindWall.met.not()), () => {
                    flag.assign(RAY_SUNLIT)
                })
            })
            answer.assign(vec4(best, box, face, flag))
        })
        return answer
    })()

    /** A probe's ray as stage 1 left it, with the light it brings back. */
    const readRay = (probe: Node<'int'>, ray: Node<'int'>, bounce: boolean) => {
        const stored = textureLoad(rays, ivec2(ray, probe)).toVar()
        const direction = directionOf(ray).toVar()
        const sky = mix(vec3(...light.horizon), vec3(...light.zenith), sqrt(max(direction.y, 0)))
        const radiance = vec3(0, 0, 0).toVar()
        const flag = stored.w
        If(flag.lessThan(RAY_SKY + 0.5), () => {
            radiance.assign(sky)
        }).ElseIf(flag.greaterThan(RAY_BEGAN_INSIDE + 0.5), () => {
            const normal = wallNormal(stored.z).toVar()
            const lit = vec3(0, 0, 0).toVar()
            If(flag.greaterThan(RAY_SHADED + 0.5), () => {
                lit.assign(vec3(...light.sunColor).mul(max(normal.dot(sun), 0)))
            })
            if (bounce) {
                lit.addAssign(textureLoad(arriving, ivec2(ray, probe)).xyz)
            }
            const box = stored.y.toInt()
            const own = select(
                stored.y.greaterThan(wallBox - 0.5),
                wallColor,
                textureLoad(inputs.colors, ivec2(box.mod(int(inputs.widthPx)), box.div(int(inputs.widthPx)))).xyz,
            )
            // A matte surface sends back its color's share of what arrives, spread over the hemisphere.
            radiance.assign(own.mul(lit).div(Math.PI))
        })
        return { radiance, direction, distance: stored.x, began: flag.sub(RAY_BEGAN_INSIDE).abs().lessThan(0.5) }
    }

    // ----- Stage 4: the probes' light on what each ray met -----
    // A draw of its own, a texel a ray, and not a step inside stage 5's loop over a probe's rays. The blend of eight
    // probes is 24 reads of the light, and 192 rays of it in one loop is a shader the software renderer of
    // Chromium 153 never finishes building: its GPU process took all the memory there was and was ended.
    const arrivingMaterial = new MeshBasicNodeMaterial()
    arrivingMaterial.name = 'live-probes-arriving'
    arrivingMaterial.fog = false
    arrivingMaterial.fragmentNode = Fn(() => {
        const at = pixel(rayCount, count)
        const stored = textureLoad(rays, ivec2(at.x, at.y)).toVar()
        const bounced = vec3(0, 0, 0).toVar()
        If(stored.w.greaterThan(RAY_BEGAN_INSIDE + 0.5), () => {
            const point = probePosition(at.y).add(directionOf(at.x).mul(stored.x))
            const source = {
                lightNode: texture(direct),
                depthNode: texture(depth),
                capacity: field.capacity,
                uniforms: { origin, size, spacingM, visibility: uniform(1) },
            }
            bounced.assign(probeIrradiance(source, point, wallNormal(stored.z)))
        })
        return vec4(bounced, 1)
    })()

    /** Stages 2 and 5: three texels a probe, its twelve floats: `shAddSample` over the probe's rays. */
    const lightMaterial = (name: string, bounce: boolean): MeshBasicNodeMaterial => {
        const material = new MeshBasicNodeMaterial()
        material.name = name
        material.fog = false
        const rows = Math.ceil(field.capacity / PROBE_SH_PER_ROW)
        material.fragmentNode = Fn(() => {
            const at = pixel(PROBE_SH_PER_ROW * 3, rows)
            const probe = at.y
                .mul(int(PROBE_SH_PER_ROW))
                .add(at.x.div(int(3)))
                .toVar()
            const part = at.x.mod(int(3))
            const share = (4 * Math.PI) / rayCount
            const average = vec3(0, 0, 0).toVar()
            const leanY = vec3(0, 0, 0).toVar()
            const leanZ = vec3(0, 0, 0).toVar()
            const leanX = vec3(0, 0, 0).toVar()
            const began = float(0).toVar()
            const ray = int(0).toVar()
            If(probe.toFloat().lessThan(count), () => {
                Loop(rayCount, () => {
                    const { radiance, direction, began: inside } = readRay(probe, ray, bounce)
                    average.addAssign(radiance.mul(SH_Y0 * share))
                    leanY.addAssign(radiance.mul(direction.y.mul(SH_Y1 * share)))
                    leanZ.addAssign(radiance.mul(direction.z.mul(SH_Y1 * share)))
                    leanX.addAssign(radiance.mul(direction.x.mul(SH_Y1 * share)))
                    began.addAssign(select(inside, float(1), float(0)))
                    ray.addAssign(int(1))
                })
            })
            // A buried probe holds no light.
            const keep = select(began.greaterThan(rayCount * SOLID_SHARE), float(0), float(1))
            const a = vec4(average, leanY.x)
            const b = vec4(leanY.y, leanY.z, leanZ.x, leanZ.y)
            const c = vec4(leanZ.z, leanX)
            return select(part.equal(int(0)), a, select(part.equal(int(1)), b, c)).mul(keep)
        })()
        return material
    }

    // ----- Stage 3: the view distances, a tile a probe -----
    const depthMaterial = new MeshBasicNodeMaterial()
    depthMaterial.name = 'live-probes-depth'
    depthMaterial.fog = false
    const depthRows = Math.ceil(field.capacity / PROBE_DEPTH_PER_ROW)
    depthMaterial.fragmentNode = Fn(() => {
        const at = pixel(PROBE_DEPTH_PER_ROW * PROBE_TILE, depthRows * PROBE_TILE)
        const tile = int(PROBE_TILE)
        const probe = at.y.div(tile).mul(int(PROBE_DEPTH_PER_ROW)).add(at.x.div(tile)).toVar()
        const inTile = textureLoad(inputs.tileTexel, ivec2(at.x.mod(tile), at.y.mod(tile)))
            .x.toInt()
            .toVar()
        const reach = spacingM.mul(DEPTH_REACH)
        const mean = float(0).toVar()
        const meanSquare = float(0).toVar()
        const began = float(0).toVar()
        const ray = int(0).toVar()
        If(probe.toFloat().lessThan(count), () => {
            Loop(rayCount, () => {
                const stored = textureLoad(rays, ivec2(ray, probe)).toVar()
                const weight = textureLoad(inputs.depthWeights, ivec2(ray, inTile)).x
                const distance = select(stored.w.lessThan(RAY_SKY + 0.5), reach, min(reach, stored.x)).toVar()
                mean.addAssign(weight.mul(distance))
                meanSquare.addAssign(weight.mul(distance).mul(distance))
                began.addAssign(select(stored.w.sub(RAY_BEGAN_INSIDE).abs().lessThan(0.5), float(1), float(0)))
                ray.addAssign(int(1))
            })
        })
        const keep = select(began.greaterThan(rayCount * SOLID_SHARE), float(0), float(1))
        return vec4(mean, meanSquare, 0, 1).mul(keep)
    })()

    return {
        uniforms: { count, wallMin, wallMax, wallColor },
        rays: raysMaterial,
        direct: lightMaterial('live-probes-direct', false),
        depth: depthMaterial,
        arriving: arrivingMaterial,
        bounced: lightMaterial('live-probes-bounced', true),
    }
}

/** The side of the lookup `tileTexel` wants, and of a probe's own picture inside it. */
