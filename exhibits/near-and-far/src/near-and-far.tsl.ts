import { Vector2, Vector3, Vector4 } from 'three'
import {
    Fn,
    If,
    atomicAdd,
    atomicStore,
    bool,
    dot,
    instanceIndex,
    length,
    select,
    storage,
    uint,
    uniform,
} from 'three/tsl'
import { StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, Node } from 'three/webgpu'

import { CUT_BOUNDS_STRIDE, CUT_NEAR_M } from '@cutaway/core'
import { CLUSTER_LIST_DRAWN, CLUSTER_LIST_FACING_AWAY, CLUSTER_LIST_OUTSIDE } from '@cutaway/gfx'
import type { ClusterDraw } from '@cutaway/gfx'

import {
    COUNT_LEVELS,
    COUNT_ONE_LEVEL,
    COUNT_OUT_OF_STEP,
    COUNT_SWAPS,
    COUNT_TRIANGLES,
    counterWords,
} from './counters.ts'

/** The bounds table as the shader reads it: five vec4 a cluster, in the order of core's `CUT_` offsets. */
const LANES = CUT_BOUNDS_STRIDE / 4
const LANE_TIGHT_SPHERE = 0
const LANE_CONE = 1
const LANE_OWN_SPHERE = 2
const LANE_PARENT_SPHERE = 3
/** x: the cluster's own error, y: its parent's, z: its level, w: its parent's level. */
const LANE_ERRORS = 4

/**
 * technique.ts's `fits`, as one function in the shader: is `error`, somewhere inside `sphere`, within the allowed
 * pixels as `eye` sees it? The same steps in the same order as the script takes them, each on 32-bit floats: one
 * multiply, one add, one square, three differences squared and summed x, then y, then z. No `dot`, `length` or
 * divide, whose rounding a GPU may choose for itself.
 *
 * It has a layout, so three writes it once as a real function and every question calls it. Without one, three
 * would paste the arithmetic into each call, and a compiler would be free to round each copy differently; a group
 * and the clusters made from it must get the same answer, so they must run the same code. Such a function is
 * shared between shaders, so it may read only what it is passed and constants: no uniform is named in here.
 */
const fits = Fn(
    ([error, sphere, eye, scale]: [Node<'float'>, Node<'vec4'>, Node<'vec3'>, Node<'float'>]): Node<'bool'> => {
        const m = error.mul(scale).toVar()
        const reach = m.add(sphere.w).toVar()
        const dx = sphere.x.sub(eye.x).toVar()
        const dy = sphere.y.sub(eye.y).toVar()
        const dz = sphere.z.sub(eye.z).toVar()
        const far = dx.mul(dx).add(dy.mul(dy)).add(dz.mul(dz))
        // The script returns early when m is no more than the near plane; "or" gives the same answer.
        return m.lessThanEqual(CUT_NEAR_M).or(reach.mul(reach).lessThanEqual(far))
    },
    {
        name: 'nearAndFarFits',
        type: 'bool',
        inputs: [
            { name: 'error', type: 'float' },
            { name: 'sphere', type: 'vec4' },
            { name: 'eye', type: 'vec3' },
            { name: 'scale', type: 'float' },
        ],
    },
)

/**
 * The GPU half of E2.8: which clusters are drawn, and every number on the HUD. gfx's cluster draw holds the
 * tables, the three lists and their indirect draws (`createClusterDraw`); this decides what goes into them. One
 * compute pass, one thread per cluster: is the cluster chosen (technique.ts's rule, or its level with "Level per
 * part" off), then E2.7's frustum and cone tests, then a place in the list for its verdict. A cluster not chosen
 * goes into no list.
 *
 * Each frame, in one `renderer.compute`: gfx's `draw.reset`, then `reset`, then `kernel`.
 *
 * Storage buffers in the compute stage: seven of the eight a device must offer. The bounds, the counters and the
 * state are made here; the cluster table, the lists, the indirect arguments and gfx's own triangle count come with
 * `draw.append` and `draw.triangles`.
 */
export function createCut(draw: ClusterDraw, bounds: Float32Array, levels: number) {
    const { count } = draw
    const words = counterWords(levels)
    const boundsBuffer = new StorageBufferAttribute(bounds, 4)
    const counters = new StorageBufferAttribute(new Uint32Array(words), 1)
    // Was this cluster chosen last frame? All ones to start with, so the first frame counts no swap: a cluster
    // is a swap when it is drawn and was not chosen the frame before.
    const state = new StorageBufferAttribute(new Uint32Array(count).fill(1), 1)

    const uniforms = {
        /** The choosing camera's six planes, as `extractPlanes` in core writes them. */
        planes: [0, 1, 2, 3, 4, 5].map(() => uniform(new Vector4())),
        /** That camera's position. */
        eye: uniform(new Vector3()),
        /** `pixelsPerRadian / allowedPx`: how many meters away a meter of error has to be. */
        scale: uniform(1),
        /** The one level for the whole island, from `pickOneLevel`. Kept up to date whatever the switches say. */
        level: uniform(0),
        /** x: "Level per part", y: "Groups switch together". 1 is on. */
        switches: uniform(new Vector2(1, 1)),
    }

    const boundsRead = storage(boundsBuffer, 'vec4', count * LANES).toReadOnly()
    const countersAtomic = storage(counters, 'uint', words).toAtomic()
    const stateWrite = storage(state, 'uint', count)

    // One thread: every count back to zero, except the swaps, which are a running total.
    const reset: ComputeNode = Fn(() => {
        for (let word = 0; word < words; word++) {
            if (word !== COUNT_SWAPS) {
                atomicStore(countersAtomic.element(word), uint(0))
            }
        }
    })().compute(1)

    const kernel: ComputeNode = Fn(() => {
        // three runs whole workgroups of 64 threads and the island's clusters are not a multiple of 64, but no
        // thread past the last cluster gets this far: three's own shader returns for those first (r187).
        const at = instanceIndex.mul(LANES).toVar()
        const tight = boundsRead.element(at.add(LANE_TIGHT_SPHERE)).toVar()
        const cone = boundsRead.element(at.add(LANE_CONE)).toVar()
        const ownGroup = boundsRead.element(at.add(LANE_OWN_SPHERE)).toVar()
        const parentGroup = boundsRead.element(at.add(LANE_PARENT_SPHERE)).toVar()
        const errors = boundsRead.element(at.add(LANE_ERRORS)).toVar()
        const { eye, scale, level } = uniforms

        // ----- Chosen? technique.ts's inCut, asked both ways, and onLevel -----
        // As a group: each error in its group's sphere, which every cluster of the group shares.
        const asGroup = fits(errors.x, ownGroup, eye, scale)
            .and(fits(errors.y, parentGroup, eye, scale).not())
            .toVar()
        // Alone, the break: both errors in the cluster's own tight sphere.
        const alone = fits(errors.x, tight, eye, scale)
            .and(fits(errors.y, tight, eye, scale).not())
            .toVar()
        const onLevel = errors.z.lessThanEqual(level).and(level.lessThan(errors.w)).toVar()
        const perPart = uniforms.switches.x.greaterThan(0.5).toVar()
        const together = uniforms.switches.y.greaterThan(0.5).toVar()
        const byRule = together.and(asGroup).or(together.not().and(alone))
        const chosen = perPart.and(byRule).or(perPart.not().and(onLevel)).toVar()

        // ----- E2.7's two tests, on the tight sphere and the cone: technique.ts's cullVerdict -----
        let inside: Node<'bool'> = bool(true)
        for (const p of uniforms.planes) {
            inside = inside.and(dot(p.xyz, tight.xyz).add(p.w).greaterThanEqual(tight.w.negate()))
        }
        const toCenter = tight.xyz.sub(eye).toVar()
        const away = dot(toCenter, cone.xyz).greaterThanEqual(cone.w.mul(length(toCenter)).add(tight.w))
        const list = select(
            inside.not(),
            uint(CLUSTER_LIST_OUTSIDE),
            select(away, uint(CLUSTER_LIST_FACING_AWAY), uint(CLUSTER_LIST_DRAWN)),
        ).toVar()
        const drawn = list.equal(uint(CLUSTER_LIST_DRAWN)).toVar()
        const triangles = draw.triangles.toVar()

        // ----- A place in a list, and the counts -----
        If(chosen, () => {
            draw.append(list)
            // The first three counters are the three lists, in the lists' order.
            atomicAdd(countersAtomic.element(list), uint(1))
            If(drawn, () => {
                atomicAdd(countersAtomic.element(uint(COUNT_TRIANGLES)), triangles)
                atomicAdd(countersAtomic.element(uint(COUNT_LEVELS).add(uint(errors.z))), triangles)
            })
        })
        // What one level for the whole island would draw from here, whichever way the switch is.
        If(onLevel.and(drawn), () => {
            atomicAdd(countersAtomic.element(uint(COUNT_ONE_LEVEL)), triangles)
        })
        // Out of step: the tight sphere puts the cluster on the other side of the cut from its group's sphere.
        const outOfStep = asGroup.and(alone.not()).or(alone.and(asGroup.not()))
        If(perPart.and(together.not()).and(outOfStep), () => {
            atomicAdd(countersAtomic.element(uint(COUNT_OUT_OF_STEP)), uint(1))
        })
        // A swap: drawn now, and not chosen a frame ago. Coming into view is not one; changing level is.
        const was = stateWrite.element(instanceIndex).toVar()
        If(chosen.and(drawn).and(was.equal(uint(0))), () => {
            atomicAdd(countersAtomic.element(uint(COUNT_SWAPS)), uint(1))
        })
        stateWrite.element(instanceIndex).assign(select(chosen, uint(1), uint(0)))
    })().compute(count)

    return {
        uniforms,
        reset,
        kernel,
        /** Read back once a frame: the words are in counters.ts. */
        counters,
        dispose() {
            reset.dispose()
            kernel.dispose()
            boundsBuffer.dispose()
            counters.dispose()
            state.dispose()
        },
    }
}

export type Cut = ReturnType<typeof createCut>
