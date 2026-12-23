import type { WebGPURenderer } from 'three/webgpu'

import type { ProbeResult } from '@cutaway/core'
import {
    OPENING_CORNERS,
    SCHOOLED_DRIVER,
    WEIGHTS,
    createCar,
    createThought,
    drive,
    layTrack,
    putOnLine,
    sense,
    think,
} from '@cutaway/sim'

import { createDriverStep } from './driver-step.tsl.ts'

/** Drivers stepped by both, and for how long: a second of road. */
const CHECKED = 512
const CHECKED_STEPS = 60
/** Floats differ in their last bits from one GPU to the next, so the two are asked to agree to this, in meters. */
const AGREE_M = 0.05
/** One in a hundred may have clipped a curb that the other missed. */
const DISAGREE_LIMIT = 0.01
/** The crowd that is timed, and the most steps one dispatch of it is asked for. */
const TIMED = 4096
const MOST_STEPS = 512
/** Stop doubling once a dispatch takes this long: long enough to time, short enough that no phone gives up on it. */
const LONG_ENOUGH_MS = 40
const REPEATS = 3

const whole = (value: number): string => Math.round(value).toLocaleString('en-US')

/**
 * How many cars can a GPU sense, think and drive for? The Learning wing's question (docs/LEARNING.md) as a probe: the
 * exhibits' own kernel, every car driven by the network that PyTorch trained, spread round the opening road. First it
 * is checked against `sim`; then it is timed.
 *
 * The time is the wall clock round a dispatch and a small read-back, less the same with one step, so that what is left
 * is the driving. The read-back may round up to a frame on some browsers, which the longest run makes small.
 */
export async function runDriverProbe(renderer: WebGPURenderer): Promise<ProbeResult[]> {
    const id = 'drivers'
    const name = 'Drivers: the GPU drives as script does, and how fast'
    const track = layTrack(OPENING_CORNERS)
    const gpu = createDriverStep(TIMED)
    const car = createCar()
    const lineUp = (): void => {
        for (let i = 0; i < TIMED; i++) {
            putOnLine(car, track, (i / TIMED) * track.lengthM, 0, 0, 8)
            gpu.cars.array.set([car.x, car.z, car.heading, car.speed], i * 4)
            gpu.runs.array.set([0, car.alongM, 0, 0], i * 4)
        }
        gpu.cars.needsUpdate = true
        gpu.runs.needsUpdate = true
    }
    const run = async (steps: number): Promise<number> => {
        gpu.uniforms.steps.value = steps
        const from = performance.now()
        await renderer.compute(gpu.step)
        await renderer.getArrayBufferAsync(gpu.cars, null, 0, 16)
        return performance.now() - from
    }
    try {
        for (let i = 0; i < TIMED; i++) {
            gpu.weights.array.set(SCHOOLED_DRIVER, i * WEIGHTS)
        }
        gpu.weights.needsUpdate = true
        gpu.grid.array.set(track.grid)
        gpu.grid.needsUpdate = true
        gpu.uniforms.lengthM.value = track.lengthM

        lineUp()
        await run(CHECKED_STEPS)
        const cars = new Float32Array(await renderer.getArrayBufferAsync(gpu.cars))
        const thought = createThought()
        let apart = 0
        for (let n = 0; n < CHECKED; n++) {
            const i = n * (TIMED / CHECKED)
            putOnLine(car, track, (i / TIMED) * track.lengthM, 0, 0, 8)
            for (let s = 0; s < CHECKED_STEPS; s++) {
                sense(track, car, thought.senses)
                think(SCHOOLED_DRIVER, 0, thought)
                drive(track, car, thought.action[0] ?? 0, thought.action[1] ?? 0)
            }
            apart += Math.hypot((cars[i * 4] ?? 0) - car.x, (cars[i * 4 + 1] ?? 0) - car.z) < AGREE_M ? 0 : 1
        }

        const best = async (steps: number): Promise<number> => {
            let least = Infinity
            for (let r = 0; r < REPEATS; r++) {
                // oxlint-disable-next-line no-await-in-loop -- one dispatch at a time is what is being timed
                least = Math.min(least, await run(steps))
            }
            return least
        }
        const one = await best(1)
        let steps = 2
        let ms = await best(steps)
        while (ms < LONG_ENOUGH_MS && steps < MOST_STEPS) {
            steps *= 2
            // oxlint-disable-next-line no-await-in-loop -- the next length depends on this one's time
            ms = await best(steps)
        }
        // A car that crashed stops asking for work, so the ones still driving are what was timed.
        const runs = new Float32Array(await renderer.getArrayBufferAsync(gpu.runs))
        let driving = 0
        for (let i = 0; i < TIMED; i++) {
            driving += (runs[i * 4 + 2] ?? 1) < 0.5 ? 1 : 0
        }
        const perMs = (driving * (steps - 1)) / Math.max(0.01, ms - one)
        const detail =
            `${whole(apart)} of ${whole(CHECKED)} cars more than ${AGREE_M * 100} cm from script's after ` +
            `${CHECKED_STEPS} steps; ${whole(driving)} of ${whole(TIMED)} cars, ${steps} steps in ` +
            `${ms.toFixed(1)} ms (1 step ${one.toFixed(1)} ms` +
            `, wall clock with a read-back): ${whole(perMs)} car-steps a millisecond, so ` +
            `about ${whole(perMs * 4)} cars deciding 60 times a second in 4 ms of a frame`
        const agrees = apart <= CHECKED * DISAGREE_LIMIT
        return [{ id, name, status: agrees ? 'pass' : 'fail', detail }]
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error)
        return [{ id, name, status: 'error', detail }]
    } finally {
        gpu.step.dispose()
    }
}
