import {
    Break,
    Fn,
    If,
    Loop,
    abs,
    clamp,
    cos,
    float,
    floor,
    instanceIndex,
    max,
    min,
    mix,
    select,
    sin,
    storage,
    tanh,
    uint,
    uniform,
    vec2,
    vec4,
} from 'three/tsl'
import { StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, Node } from 'three/webgpu'

import {
    BRAKE,
    CRAWL,
    GAS,
    GRID_H,
    GRID_W,
    GRIP,
    HIDDEN,
    INPUTS,
    JUMP_M,
    LAND_H_M,
    LAND_W_M,
    OUTPUTS,
    OUTPUT_AT,
    RAYS,
    RAY_ANGLES,
    RAY_RANGE_M,
    RAY_STEPS,
    STEP_S,
    TIGHTEST_M,
    TOP_SPEED,
    WEIGHTS,
} from '@cutaway/sim'

/** `core/hash.ts`'s scramble, bit for bit: a u32 multiply wraps here as `Math.imul` does in script. */
const scramble = (value: Node<'uint'>): Node<'uint'> => {
    const h = value.toVar()
    h.bitXorAssign(h.shiftRight(uint(16)))
    h.mulAssign(uint(0x85ebca6b))
    h.bitXorAssign(h.shiftRight(uint(13)))
    h.mulAssign(uint(0xc2b2ae35))
    h.bitXorAssign(h.shiftRight(uint(16)))
    return h
}

/** `core/hash.ts`'s hashCell. Call it inside a kernel. */
export const hashCellNode = (seed: Node<'uint'>, x: Node<'uint'>, z: Node<'uint'>): Node<'uint'> =>
    scramble(scramble(scramble(seed.bitXor(uint(0x9e3779b9))).bitXor(x)).bitXor(z))

/**
 * A crowd of drivers stepped on the GPU: `sim`'s `sense`, `think` and `drive` in one kernel, a thread a driver. No
 * driver touches another, so a thread takes as many steps as it is asked for before it stops: the whole crowd's frame
 * is one dispatch, however fast time runs. `sim` is the page to read; this is the same rule, and the device pass's
 * `drivers` probe checks one against the other.
 *
 *   weights   90 floats a driver
 *   cars      x, z, heading, speed
 *   runs      meters gained, meters round the track, crashed (1 or 0), unused
 *   grid      the track (`sim/track.ts`): two floats a point
 */
export function createDriverStep(capacity: number) {
    const weights = new StorageBufferAttribute(new Float32Array(capacity * WEIGHTS), 1)
    const cars = new StorageBufferAttribute(new Float32Array(capacity * 4), 4)
    const runs = new StorageBufferAttribute(new Float32Array(capacity * 4), 4)
    const grid = new StorageBufferAttribute(new Float32Array(GRID_W * GRID_H * 2), 2)
    const steps = uniform(1, 'uint')
    const lengthM = uniform(1)

    const w = storage(weights, 'float', capacity * WEIGHTS).toReadOnly()
    const carOf = storage(cars, 'vec4', capacity)
    const runOf = storage(runs, 'vec4', capacity)
    const ground = storage(grid, 'vec2', GRID_W * GRID_H).toReadOnly()

    /** Meters to the edge of the road: four grid points, blended. */
    const roomAt = (x: Node<'float'>, z: Node<'float'>): Node<'float'> => {
        const gx = clamp(x.add(LAND_W_M / 2), 0, GRID_W - 1.001).toVar()
        const gz = clamp(z.add(LAND_H_M / 2), 0, GRID_H - 1.001).toVar()
        const cell = floor(gz).toUint().mul(uint(GRID_W)).add(floor(gx).toUint()).toVar()
        const near = mix(ground.element(cell).x, ground.element(cell.add(uint(1))).x, gx.fract())
        const far = mix(
            ground.element(cell.add(uint(GRID_W))).x,
            ground.element(cell.add(uint(GRID_W + 1))).x,
            gx.fract(),
        )
        return mix(near, far, gz.fract())
    }
    const alongAt = (x: Node<'float'>, z: Node<'float'>): Node<'float'> => {
        const column = clamp(floor(x.add(LAND_W_M / 2 + 0.5)), 0, GRID_W - 1).toUint()
        const row = clamp(floor(z.add(LAND_H_M / 2 + 0.5)), 0, GRID_H - 1).toUint()
        return ground.element(row.mul(uint(GRID_W)).add(column)).y
    }

    /** One neuron: its weights times its inputs, plus its bias, squashed. Held to ±20, where the squash is flat. */
    const neuron = (row: Node<'uint'>, inputs: readonly Node<'float'>[]): Node<'float'> => {
        let sum: Node<'float'> = w.element(row.add(uint(inputs.length)))
        for (const [i, input] of inputs.entries()) {
            sum = sum.add(w.element(row.add(uint(i))).mul(input))
        }
        return tanh(clamp(sum, -20, 20)).toVar()
    }

    const step: ComputeNode = Fn(() => {
        const brain = instanceIndex.mul(uint(WEIGHTS)).toVar()
        const car = carOf.element(instanceIndex).toVar()
        const run = runOf.element(instanceIndex).toVar()
        Loop(steps, () => {
            If(run.z.greaterThan(0.5), () => {
                Break()
            })
            // Sense: seven rays, each stepping by the room the grid promises, then the car's own speed.
            const senses: Node<'float'>[] = []
            for (let r = 0; r < RAYS; r++) {
                const angle = car.z.add(RAY_ANGLES[r] ?? 0).toVar()
                const ray = vec2(cos(angle), sin(angle)).toVar()
                const far = float(0).toVar()
                Loop(RAY_STEPS, () => {
                    const room = roomAt(car.x.add(ray.x.mul(far)), car.y.add(ray.y.mul(far))).toVar()
                    If(room.lessThan(0.05), () => {
                        Break()
                    })
                    far.addAssign(room)
                })
                senses.push(min(far, RAY_RANGE_M).div(RAY_RANGE_M).toVar())
            }
            senses.push(car.w.div(TOP_SPEED).toVar())
            // Think.
            const hidden: Node<'float'>[] = []
            for (let j = 0; j < HIDDEN; j++) {
                hidden.push(neuron(brain.add(uint(j * (INPUTS + 1))), senses))
            }
            const steer = neuron(brain.add(uint(OUTPUT_AT)), hidden)
            const pedal = neuron(brain.add(uint(OUTPUT_AT + (OUTPUTS - 1) * (HIDDEN + 1))), hidden)
            // Drive.
            const wanted = pedal
                .mul(0.5)
                .add(0.5)
                .mul(TOP_SPEED - CRAWL)
                .add(CRAWL)
            const speed = car.w.add(clamp(wanted.sub(car.w), -BRAKE * STEP_S, GAS * STEP_S)).toVar()
            const turn = min(speed.div(TIGHTEST_M), float(GRIP).div(max(speed, 1)))
            const heading = car.z.add(steer.mul(turn).mul(STEP_S)).toVar()
            const x = car.x.add(cos(heading).mul(speed).mul(STEP_S)).toVar()
            const z = car.y.add(sin(heading).mul(speed).mul(STEP_S)).toVar()
            car.assign(vec4(x, z, heading, speed))
            const along = alongAt(x, z).toVar()
            const gained = along.sub(run.y).toVar()
            gained.subAssign(floor(gained.div(lengthM).add(0.5)).mul(lengthM))
            const believed = abs(gained).lessThan(JUMP_M)
            run.assign(
                vec4(
                    run.x.add(select(believed, gained, float(0))),
                    select(believed, along, run.y),
                    select(roomAt(x, z).lessThan(0), float(1), float(0)),
                    0,
                ),
            )
        })
        carOf.element(instanceIndex).assign(car)
        runOf.element(instanceIndex).assign(run)
    })().compute(capacity)

    const dispose = (): void => {
        step.dispose()
        // A kernel does not own its buffers, and three frees one only when it is told to.
        for (const buffer of [weights, cars, runs, grid]) {
            buffer.dispose()
        }
    }
    return { capacity, weights, cars, runs, grid, step, uniforms: { steps, lengthM }, dispose }
}

export type DriverStep = ReturnType<typeof createDriverStep>
