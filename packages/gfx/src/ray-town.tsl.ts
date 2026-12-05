import type { DataTexture } from 'three'
import {
    Break,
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
    normalize,
    select,
    sqrt,
    textureLoad,
    uint,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { BOUNCE_LIGHT, MAX_SHADOW_RAYS, PALETTE, RAY_NODE_TEXELS, WALK_MAX_STEPS } from '@cutaway/core'
import type { RayCamera, SunSettings } from '@cutaway/core'

import { swatch } from './stage.tsl.ts'

/** `core/hash.ts`'s scramble, bit for bit. */
export function scramble(value: Node<'uint'>): Node<'uint'> {
    const h = value.toVar()
    h.assign(h.bitXor(h.shiftRight(uint(16))))
    h.assign(h.mul(uint(0x85ebca6b)))
    h.assign(h.bitXor(h.shiftRight(uint(13))))
    h.assign(h.mul(uint(0xc2b2ae35)))
    h.assign(h.bitXor(h.shiftRight(uint(16))))
    return h
}

/** A hash as a number from -1 to 1, as `core/ray-light.ts` makes it. */
export function signed(hash: Node<'uint'>): Node<'float'> {
    return hash
        .toFloat()
        .mul(1 / 4294967296)
        .mul(2)
        .sub(1)
}

/** Bright light squeezed into the screen's range, as the script does it. */
export function squeeze(light: Node<'vec3'>): Node<'vec3'> {
    return light.div(light.add(1))
}

/** Whether a ray meets a node's box, and where: the slab test, in the script's order. */
function meet(low: Node<'vec4'>, high: Node<'vec4'>, origin: Node<'vec3'>, inverse: Node<'vec3'>) {
    const t0 = low.xyz.sub(origin).mul(inverse).toVar()
    const t1 = high.xyz.sub(origin).mul(inverse).toVar()
    const enter = min(t0, t1).toVar()
    const leave = max(t0, t1).toVar()
    const near = max(max(enter.x, enter.y), enter.z).toVar()
    const far = min(min(leave.x, leave.y), leave.z).toVar()
    return { near, met: near.lessThanEqual(far).and(far.greaterThanEqual(0)) }
}

/**
 * The walk through a tree of boxes held in a float texture, two texels a node (`packRayTree` in core), for any
 * fragment shader that needs one: `walk` writes the loop out where it is called. `texel` reads one texel of the tree.
 */
export function createTreeWalk(tree: DataTexture, widthPx: number, nodeCount: number, stepLimit: Node<'float'>) {
    const texel = (index: Node<'int'>): Node<'vec4'> =>
        textureLoad(tree, ivec2(index.mod(int(widthPx)), index.div(int(widthPx))))

    /** One walk. The loop is written out where this is called; a shader has no function calls to save here. */
    const walk = (origin: Node<'vec3'>, direction: Node<'vec3'>, anyHit: boolean) => {
        const inverse = vec3(1, 1, 1).div(direction).toVar()
        const best = float(1e9).toVar()
        const found = int(-1).toVar()
        const node = int(0).toVar()
        const tests = int(0).toVar()
        Loop(WALK_MAX_STEPS, () => {
            If(node.greaterThanEqual(int(nodeCount)).or(tests.toFloat().greaterThanEqual(stepLimit)), () => {
                Break()
            })
            tests.addAssign(int(1))
            const low = texel(node.mul(int(RAY_NODE_TEXELS))).toVar()
            const high = texel(node.mul(int(RAY_NODE_TEXELS)).add(int(1))).toVar()
            const { near, met } = meet(low, high, origin, inverse)
            If(met.and(near.lessThan(best)), () => {
                // A leaf holds a box: the nearest so far. Anything else is a box of boxes: look inside.
                If(high.w.greaterThanEqual(0), () => {
                    best.assign(max(near, 0))
                    found.assign(node)
                    if (anyHit) {
                        Break()
                    } else {
                        node.assign(low.w.toInt())
                    }
                }).Else(() => {
                    node.addAssign(int(1))
                })
            }).Else(() => {
                node.assign(low.w.toInt())
            })
        })
        // Cut off: steps ran out with nodes still to ask, unless a ray that stops at anything has its answer.
        const cut = node.lessThan(int(nodeCount))
        const ranOut = select(anyHit ? cut.and(found.lessThan(int(0))) : cut, int(1), int(0)).toVar()
        return { best, found, tests, ranOut }
    }

    return { texel, walk }
}

/** What the picture's alpha holds in a check's draw. */
export const CODE_TESTS = 0
export const CODE_LIT = 1

export interface RayTownMaterial {
    readonly material: MeshBasicNodeMaterial
    setCamera: (camera: RayCamera) => void
    /** Shadow rays, the sun's width, the surface offset and the step limit, from the settings script uses. */
    setSun: (settings: SunSettings) => void
    /** 1: write which box each pixel found as bytes, for a check, with `codeFlag` choosing the alpha. */
    readonly showCode: { value: number }
    readonly codeFlag: { value: number }
    /** Columns of the picture, first and one past the last, where every box is asked and the tree is not used. */
    readonly strip: { value: { x: number; y: number } }
}

/**
 * `core/ray-light.ts` in the fragment stage: a town of boxes as a tree in a float texture, a ray for every pixel
 * walked through it with no stack, and from each hit up to `MAX_SHADOW_RAYS` rays towards the sun that stop at
 * anything (docs/ROADMAP.md, Track R). E5.7 uses it with no ray to the sun, E5.8 with them. Every sum and product is
 * in the script's order, so that a capture can count the pixels where the two disagree.
 *
 * The picture is stored as the square root of its color in red, green and blue, since the target holds bytes, and
 * the first ray's box tests in alpha, 255 at most. A pixel one of whose walks ran out of steps is hatched.
 *
 * `colors` holds one texel a box: its own color. `withStrip` also compiles the loop that asks every box, which
 * only E5.7's break-it switch wants.
 */
export function createRayTownMaterial(
    tree: DataTexture,
    colors: DataTexture,
    widthPx: number,
    nodeCount: number,
    settings: SunSettings,
    withStrip: boolean,
): RayTownMaterial {
    const eye = uniform(vec3(0, 0, 0))
    const forward = uniform(vec3(0, 0, -1))
    const right = uniform(vec3(1, 0, 0))
    const up = uniform(vec3(0, 1, 0))
    const size = uniform(vec2(1, 1))
    const shadowRays = uniform(0)
    const sunHalfWidth = uniform(0)
    const offsetM = uniform(0.01)
    const stepLimit = uniform(WALK_MAX_STEPS)
    const showCode = uniform(0)
    const codeFlag = uniform(CODE_TESTS)
    const strip = uniform(vec2(-1, -1))
    const sun = vec3(...settings.sun)
    const across = vec3(...settings.across)
    const along = vec3(...settings.along)
    const { sunColor, zenith, horizon } = BOUNCE_LIGHT

    const { texel, walk } = createTreeWalk(tree, widthPx, nodeCount, stepLimit)

    const material = new MeshBasicNodeMaterial()
    material.name = 'ray-town'
    material.fog = false
    material.fragmentNode = Fn(() => {
        // The pixel, counted from the picture's top left, whatever the interpolated coordinate's last bits say.
        const px = floor(uv().x.mul(size.x)).toVar()
        const py = floor(float(1).sub(uv().y).mul(size.y)).toVar()
        const u = px.add(0.5).mul(float(2).div(size.x)).sub(1).toVar()
        const v = float(1)
            .sub(py.add(0.5).mul(float(2).div(size.y)))
            .toVar()
        const direction = forward.add(right.mul(u)).add(up.mul(v)).toVar()

        // The first ray: what is the nearest thing along this line?
        const first = walk(eye, direction, false)
        const best = first.best.toVar()
        const found = first.found.toVar()
        const tests = first.tests.toVar()
        const ranOut = first.ranOut.toVar()
        if (withStrip) {
            // Break it: in these columns the tree is not used. Every leaf is asked, in the list's order.
            If(px.greaterThanEqual(strip.x).and(px.lessThan(strip.y)), () => {
                const inverse = vec3(1, 1, 1).div(direction).toVar()
                best.assign(1e9)
                found.assign(int(-1))
                tests.assign(int(0))
                ranOut.assign(int(0))
                const node = int(0).toVar()
                Loop(nodeCount, () => {
                    const high = texel(node.mul(int(RAY_NODE_TEXELS)).add(int(1))).toVar()
                    If(high.w.greaterThanEqual(0), () => {
                        tests.addAssign(int(1))
                        const low = texel(node.mul(int(RAY_NODE_TEXELS))).toVar()
                        const { near, met } = meet(low, high, eye, inverse)
                        If(met.and(near.lessThan(best)), () => {
                            best.assign(max(near, 0))
                            found.assign(node)
                        })
                    })
                    node.addAssign(int(1))
                })
            })
        }

        const box = int(-1).toVar()
        const lit = int(0).toVar()
        const skyward = max(normalize(direction).y, 0)
        const color = squeeze(mix(vec3(...horizon), vec3(...zenith), skyward)).toVar()
        If(found.greaterThanEqual(int(0)), () => {
            const low = texel(found.mul(int(RAY_NODE_TEXELS))).toVar()
            const high = texel(found.mul(int(RAY_NODE_TEXELS)).add(int(1))).toVar()
            box.assign(high.w.toInt())

            // Where the ray landed, and the wall it landed on: the one the point is nearest to.
            const point = eye.add(direction.mul(best)).toVar()
            const toLow = abs(point.sub(low.xyz)).toVar()
            const toHigh = abs(point.sub(high.xyz)).toVar()
            const nearest = float(1e30).toVar()
            const normal = vec3(0, 0, 0).toVar()
            const walls: [Node<'float'>, number, number, number][] = [
                [toLow.x, -1, 0, 0],
                [toHigh.x, 1, 0, 0],
                [toLow.y, 0, -1, 0],
                [toHigh.y, 0, 1, 0],
                [toLow.z, 0, 0, -1],
                [toHigh.z, 0, 0, 1],
            ]
            for (const [distance, x, y, z] of walls) {
                If(distance.lessThan(nearest), () => {
                    nearest.assign(distance)
                    normal.assign(vec3(x, y, z))
                })
            }
            const start = point.add(normal.mul(offsetM)).toVar()

            // The second question, asked `shadowRays` times: from here, can this point of the sun be seen?
            const ray = int(0).toVar()
            Loop(MAX_SHADOW_RAYS, () => {
                If(ray.toFloat().greaterThanEqual(shadowRays), () => {
                    Break()
                })
                const seed = ray.add(int(1)).toUint()
                const h0 = scramble(
                    scramble(scramble(seed.bitXor(uint(0x9e3779b9))).bitXor(px.toUint())).bitXor(py.toUint()),
                ).toVar()
                const h1 = scramble(h0.add(uint(0x9e3779b9))).toVar()
                const a = signed(h0).mul(sunHalfWidth).toVar()
                const c = signed(h1).mul(sunHalfWidth).toVar()
                const toSun = sun.add(across.mul(a)).add(along.mul(c)).toVar()
                const shadow = walk(start, toSun, true)
                ranOut.addAssign(shadow.ranOut)
                If(shadow.found.lessThan(int(0)), () => {
                    lit.addAssign(int(1))
                })
                ray.addAssign(int(1))
            })

            const sunShare = select(shadowRays.lessThan(0.5), float(1), lit.toFloat().div(max(shadowRays, 1)))
            const facing = max(normal.dot(sun), 0).mul(sunShare)
            const sky = mix(vec3(...horizon), vec3(...zenith), normal.y.mul(0.5).add(0.5))
            const light = vec3(...sunColor)
                .mul(facing)
                .add(sky)
            const own = textureLoad(colors, ivec2(box.mod(int(widthPx)), box.div(int(widthPx)))).xyz
            color.assign(squeeze(own.mul(light)))
        })

        // A walk that ran out of steps is not hidden: its pixel is hatched (track rule 3).
        If(ranOut.greaterThan(int(0)), () => {
            const stripe = px.add(py).mod(4).lessThan(2)
            color.assign(select(stripe, swatch(PALETTE.falsePositive.hex), vec3(0.02, 0.02, 0.02)))
        })

        const capped = select(tests.lessThan(int(255)), tests, int(255)).toFloat()
        const picture = vec4(sqrt(color), capped.div(255)).toVar()
        If(showCode.greaterThan(0.5), () => {
            const code = box.add(int(1)).toVar()
            const cut = select(ranOut.lessThan(int(15)), ranOut, int(15))
            const flag = select(codeFlag.lessThan(0.5), capped, lit.add(cut.mul(int(16))).toFloat())
            picture.assign(
                vec4(
                    code.mod(int(256)).toFloat(),
                    code.div(int(256)).mod(int(256)).toFloat(),
                    code.div(int(65536)).toFloat(),
                    flag,
                ).div(255),
            )
        })
        return picture
    })()

    return {
        material,
        setCamera(camera) {
            eye.value.set(...camera.eye)
            forward.value.set(...camera.forward)
            right.value.set(...camera.right)
            up.value.set(...camera.up)
            size.value.set(camera.widthPx, camera.heightPx)
        },
        setSun(next) {
            shadowRays.value = next.shadowRays
            sunHalfWidth.value = next.sunHalfWidth
            offsetM.value = next.offsetM
            stepLimit.value = next.maxSteps
        },
        showCode,
        codeFlag,
        strip,
    }
}
