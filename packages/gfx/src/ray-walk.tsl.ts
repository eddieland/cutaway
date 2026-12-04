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
    select,
    textureLoad,
    uint,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import {
    FLAG_LIT,
    FLAG_SHADOWED,
    PATH_SAMPLES,
    PATH_WALKS,
    RAY_NODE_TEXELS,
    SUN,
    SURFACE_OFFSET_M,
    WALK_MAX_STEPS,
} from '@cutaway/core'
import type { RayCamera, TraceMode } from '@cutaway/core'

/** `core/hash.ts`'s scramble, bit for bit. */
function scramble(value: Node<'uint'>): Node<'uint'> {
    const h = value.toVar()
    h.assign(h.bitXor(h.shiftRight(uint(16))))
    h.assign(h.mul(uint(0x85ebca6b)))
    h.assign(h.bitXor(h.shiftRight(uint(13))))
    h.assign(h.mul(uint(0xc2b2ae35)))
    h.assign(h.bitXor(h.shiftRight(uint(16))))
    return h
}

function toUnit(hash: Node<'uint'>): Node<'float'> {
    return hash.toFloat().mul(1 / 4294967296)
}

/**
 * `core/ray-walk.ts` in the fragment stage: a ray for every pixel of a full-screen quad, walked through the tree of
 * boxes in a data texture with `textureLoad`, in a loop with a fixed number of steps and no stack (ROADMAP, Track R,
 * spikes SR1 and SR2). The arithmetic is written in the script's order, so that the two can be compared pixel for
 * pixel.
 *
 * The answer is written as bytes: the box that was hit, plus one, in red, green and blue (0 is sky), and the mode's
 * own byte in alpha: box tests for `first`, lit or shadowed for `shadow`, walks that hit for `paths`.
 */
export function createRayWalkMaterial(
    tree: DataTexture,
    treeWidthPx: number,
    nodeCount: number,
    camera: RayCamera,
    mode: TraceMode,
): MeshBasicNodeMaterial {
    const eye = uniform(vec3(...camera.eye))
    const forward = uniform(vec3(...camera.forward))
    const right = uniform(vec3(...camera.right))
    const up = uniform(vec3(...camera.up))
    const size = uniform(vec3(camera.widthPx, camera.heightPx, 0))

    const texel = (index: Node<'int'>): Node<'vec4'> =>
        textureLoad(tree, ivec2(index.mod(int(treeWidthPx)), index.div(int(treeWidthPx))))

    /** One walk. The loop is written out where this is called; a shader has no function calls to save here. */
    const walk = (origin: Node<'vec3'>, direction: Node<'vec3'>, anyHit: boolean) => {
        const inverse = vec3(1, 1, 1).div(direction).toVar()
        const best = float(1e9).toVar()
        const found = int(-1).toVar()
        const node = int(0).toVar()
        const tests = int(0).toVar()
        Loop(WALK_MAX_STEPS, () => {
            If(node.greaterThanEqual(int(nodeCount)), () => {
                Break()
            })
            tests.addAssign(int(1))
            const low = texel(node.mul(int(RAY_NODE_TEXELS))).toVar()
            const high = texel(node.mul(int(RAY_NODE_TEXELS)).add(int(1))).toVar()
            const t0 = low.xyz.sub(origin).mul(inverse).toVar()
            const t1 = high.xyz.sub(origin).mul(inverse).toVar()
            const enter = min(t0, t1).toVar()
            const leave = max(t0, t1).toVar()
            const near = max(max(enter.x, enter.y), enter.z).toVar()
            const far = min(min(leave.x, leave.y), leave.z).toVar()
            If(near.lessThanEqual(far).and(far.greaterThanEqual(0)).and(near.lessThan(best)), () => {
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
        return { best, found, tests }
    }

    /** Where a walk landed, moved off the surface along the normal of the face it is nearest to. */
    const leaveSurface = (origin: Node<'vec3'>, direction: Node<'vec3'>, best: Node<'float'>, found: Node<'int'>) => {
        const point = origin.add(direction.mul(best)).toVar()
        const toLow = abs(point.sub(texel(found.mul(int(RAY_NODE_TEXELS))).xyz)).toVar()
        const toHigh = abs(point.sub(texel(found.mul(int(RAY_NODE_TEXELS)).add(int(1))).xyz)).toVar()
        const nearest = float(1e30).toVar()
        const normal = vec3(0, 0, 0).toVar()
        const faces: [Node<'float'>, number, number, number][] = [
            [toLow.x, -1, 0, 0],
            [toHigh.x, 1, 0, 0],
            [toLow.y, 0, -1, 0],
            [toHigh.y, 0, 1, 0],
            [toLow.z, 0, 0, -1],
            [toHigh.z, 0, 0, 1],
        ]
        for (const [distance, x, y, z] of faces) {
            If(distance.lessThan(nearest), () => {
                nearest.assign(distance)
                normal.assign(vec3(x, y, z))
            })
        }
        return { start: point.add(normal.mul(SURFACE_OFFSET_M)).toVar(), normal }
    }

    const material = new MeshBasicNodeMaterial()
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
        const box = int(-1).toVar()
        const flag = int(0).toVar()

        if (mode === 'paths') {
            const sample = int(0).toVar()
            Loop(PATH_SAMPLES, () => {
                const origin = eye.toVar()
                const ray = direction.toVar()
                const bounce = int(0).toVar()
                Loop(PATH_WALKS, () => {
                    const { best, found } = walk(origin, ray, false)
                    If(found.lessThan(int(0)), () => {
                        Break()
                    })
                    box.assign(texel(found.mul(int(RAY_NODE_TEXELS)).add(int(1))).w.toInt())
                    flag.addAssign(int(1))
                    const { start, normal } = leaveSurface(origin, ray, best, found)
                    // Three hashes from (sample and bounce, pixel), as `tracePixel` makes them.
                    const seed = sample.mul(int(16)).add(bounce).add(int(1)).toUint()
                    const h0 = scramble(
                        scramble(scramble(seed.bitXor(uint(0x9e3779b9))).bitXor(px.toUint())).bitXor(py.toUint()),
                    ).toVar()
                    const h1 = scramble(h0.add(uint(0x9e3779b9))).toVar()
                    const h2 = scramble(h1.add(uint(0x9e3779b9))).toVar()
                    const scatter = vec3(toUnit(h0), toUnit(h1), toUnit(h2)).mul(2).sub(1)
                    origin.assign(start)
                    ray.assign(normal.mul(2).add(scatter))
                    bounce.addAssign(int(1))
                })
                sample.addAssign(int(1))
            })
        } else {
            const { best, found, tests } = walk(eye, direction, false)
            If(found.greaterThanEqual(int(0)), () => {
                box.assign(texel(found.mul(int(RAY_NODE_TEXELS)).add(int(1))).w.toInt())
                if (mode === 'first') {
                    flag.assign(select(tests.lessThan(int(255)), tests, int(255)))
                } else {
                    const { start } = leaveSurface(eye, direction, best, found)
                    const shadow = walk(start, vec3(...SUN), true)
                    flag.assign(int(FLAG_LIT))
                    If(shadow.found.greaterThanEqual(int(0)), () => {
                        flag.assign(int(FLAG_SHADOWED))
                    })
                }
            })
        }
        const code = box.add(int(1)).toVar()
        return vec4(
            code.mod(int(256)).toFloat(),
            code.div(int(256)).mod(int(256)).toFloat(),
            code.div(int(65536)).toFloat(),
            flag.toFloat(),
        ).div(255)
    })()
    return material
}
