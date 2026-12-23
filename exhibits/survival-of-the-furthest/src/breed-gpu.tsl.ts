import {
    Fn,
    If,
    Loop,
    atomicAdd,
    atomicLoad,
    atomicMax,
    atomicStore,
    clamp,
    cos,
    float,
    floor,
    instanceIndex,
    select,
    sin,
    storage,
    uint,
    uniform,
    vec4,
} from 'three/tsl'
import { StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, Node } from 'three/webgpu'

import { createDriverStep, hashCellNode } from '@cutaway/gfx'
import { WEIGHTS } from '@cutaway/sim'

import { CONTEST } from './technique.ts'

/** The champion travels as one u32, so that one `atomicMax` finds it: its score above, its number below. */
const DRIVER_BITS = 16
const DRIVER_MASK = (1 << DRIVER_BITS) - 1
/** The most drivers and the furthest score, in tenths of a meter, that fit. */
export const MAX_GPU_DRIVERS = DRIVER_MASK + 1
export const MAX_SCORE = 65_535

/**
 * `technique.ts` as compute shaders, for a crowd of thousands: a thread a driver, and nothing visits the CPU.
 *
 *   lineUp   put every driver on the start line
 *   judge    write each driver's score, and find the champion with one atomic maximum
 *   breed    pick a parent and write the changed copy, into a second set of weights
 *   adopt    the second set becomes the first
 *   tally    count who is still on the road, for the HUD
 */
export function createBreedGpu(drivers: number) {
    const step = createDriverStep(drivers)
    const nextWeights = new StorageBufferAttribute(new Float32Array(drivers * WEIGHTS), 1)
    const families = new StorageBufferAttribute(new Uint32Array(drivers), 1)
    const nextFamilies = new StorageBufferAttribute(new Uint32Array(drivers), 1)
    const scores = new StorageBufferAttribute(new Uint32Array(drivers), 1)
    /** Two counters: drivers still on the road, and the champion. */
    const tallies = new StorageBufferAttribute(new Uint32Array(2), 1)

    const seed = uniform(0, 'uint')
    const generation = uniform(0, 'uint')
    const change = uniform(0.2)
    const choosy = uniform(1, 'uint')
    /** How far round the track the start line is. The grid's answer there, as script reads it. */
    const startAlong = uniform(0)
    const startX = uniform(0)
    const startZ = uniform(0)
    const startHeading = uniform(0)

    const weightsNow = storage(step.weights, 'float', drivers * WEIGHTS)
    const weightsNext = storage(nextWeights, 'float', drivers * WEIGHTS)
    const familyNow = storage(families, 'uint', drivers)
    const familyNext = storage(nextFamilies, 'uint', drivers)
    const cars = storage(step.cars, 'vec4', drivers)
    const runs = storage(step.runs, 'vec4', drivers)
    const score = storage(scores, 'uint', drivers)
    const tally = storage(tallies, 'uint', 2).toAtomic()

    const lineUp: ComputeNode = Fn(() => {
        const toss = hashCellNode(seed, generation, instanceIndex).bitAnd(uint(255)).toFloat()
        const side = select(instanceIndex.equal(uint(0)), float(0), toss.div(255).mul(4).sub(2)).toVar()
        const x = startX.sub(sin(startHeading).mul(side))
        const z = startZ.add(cos(startHeading).mul(side))
        cars.element(instanceIndex).assign(vec4(x, z, startHeading, 0))
        runs.element(instanceIndex).assign(vec4(0, startAlong, 0, 0))
    })().compute(drivers)

    const reset: ComputeNode = Fn(() => {
        atomicStore(tally.element(uint(0)), uint(0))
        atomicStore(tally.element(uint(1)), uint(0))
    })().compute(1)

    const judge: ComputeNode = Fn(() => {
        const far = floor(clamp(runs.element(instanceIndex).x.mul(10), 0, MAX_SCORE))
            .toUint()
            .toVar()
        score.element(instanceIndex).assign(far)
        // Ties go to the lowest number, as in script: the number is stored upside down.
        const flipped = uint(DRIVER_MASK).sub(instanceIndex)
        atomicMax(tally.element(uint(1)), far.shiftLeft(uint(DRIVER_BITS)).bitOr(flipped))
    })().compute(drivers)

    const breed: ComputeNode = Fn(() => {
        const toss = hashCellNode(seed, generation, instanceIndex).toVar()
        const draw = (n: Node<'uint'>): Node<'uint'> => hashCellNode(toss, n, uint(1)).mod(uint(drivers))
        const parent = draw(uint(0)).toVar()
        If(choosy.equal(uint(1)), () => {
            for (let n = 1; n < CONTEST; n++) {
                const rival = draw(uint(n)).toVar()
                If(score.element(rival).greaterThan(score.element(parent)), () => {
                    parent.assign(rival)
                })
            }
        })
        const crowned = instanceIndex
            .equal(uint(0))
            .and(choosy.equal(uint(1)))
            .toVar()
        If(crowned, () => {
            parent.assign(uint(DRIVER_MASK).sub(atomicLoad(tally.element(uint(1))).bitAnd(uint(DRIVER_MASK))))
        })
        familyNext.element(instanceIndex).assign(familyNow.element(parent))
        const amount = select(crowned, float(0), change).toVar()
        Loop({ start: uint(0), end: uint(WEIGHTS), type: 'uint' }, ({ i }) => {
            // `sim/brain.ts`'s bell: the four bytes of a hash are four dice.
            const h = hashCellNode(toss, i, uint(0)).toVar()
            const dice = h
                .bitAnd(uint(255))
                .add(h.shiftRight(uint(8)).bitAnd(uint(255)))
                .add(h.shiftRight(uint(16)).bitAnd(uint(255)))
                .add(h.shiftRight(uint(24)))
            const bell = dice.toFloat().div(255).sub(2).mul(Math.sqrt(3))
            const from = weightsNow.element(parent.mul(uint(WEIGHTS)).add(i))
            weightsNext.element(instanceIndex.mul(uint(WEIGHTS)).add(i)).assign(from.add(amount.mul(bell)))
        })
    })().compute(drivers)

    const adoptWeights: ComputeNode = Fn(() => {
        weightsNow.element(instanceIndex).assign(weightsNext.element(instanceIndex))
    })().compute(drivers * WEIGHTS)
    const adoptFamilies: ComputeNode = Fn(() => {
        familyNow.element(instanceIndex).assign(familyNext.element(instanceIndex))
    })().compute(drivers)

    const count: ComputeNode = Fn(() => {
        If(runs.element(instanceIndex).z.lessThan(0.5), () => {
            atomicAdd(tally.element(uint(0)), uint(1))
        })
    })().compute(drivers)

    const kernels = [step.step, lineUp, reset, judge, breed, adoptWeights, adoptFamilies, count]
    return {
        drivers,
        step,
        families,
        scores,
        tallies,
        uniforms: { seed, generation, change, choosy, startX, startZ, startHeading, startAlong },
        /** Run after the last step of a generation. */
        judging: [reset, judge],
        /** Run after judging, with `generation` already the new one. */
        breeding: [breed, adoptWeights, adoptFamilies, lineUp],
        lineUp,
        counting: [reset, count],
        dispose() {
            for (const kernel of kernels) {
                kernel.dispose()
            }
            // A kernel does not own its buffers: at 16,384 drivers they are 12 MB.
            step.dispose()
            for (const buffer of [nextWeights, families, nextFamilies, scores, tallies]) {
                buffer.dispose()
            }
        },
    }
}

export type BreedGpu = ReturnType<typeof createBreedGpu>

/** The champion's number and score, from the tally. */
export function readChampion(packed: number): { driver: number; score: number } {
    return { driver: DRIVER_MASK - (packed & DRIVER_MASK), score: packed >>> DRIVER_BITS }
}
