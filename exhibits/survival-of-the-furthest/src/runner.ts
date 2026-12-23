import type { WebGPURenderer } from 'three/webgpu'

import { DriverCars } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'
import { WEIGHTS, alongAt, createCar, createThought, drive, sense, startSideM, think, toStart } from '@cutaway/sim'
import type { Car, Track } from '@cutaway/sim'

import { MAX_SCORE, createBreedGpu, readChampion } from './breed-gpu.tsl.ts'
import { breed, champion, createCrowd, firstGeneration } from './technique.ts'
import type { Crowd } from './technique.ts'

/** The most steps one dispatch is asked for. A phone gives up on a page whose dispatch runs for seconds. */
const MOST_STEPS = 32

/** What the screen shows of a crowd. On the GPU these arrive a frame or two late. */
export interface CrowdNews {
    onRoad: number
    /** How far the last generation's best driver got, in meters. */
    bestM: number
    /** And the middle one of them all, which one lucky driver cannot move. */
    typicalM: number
    /** Families that still have a member. */
    families: number
    /** Which generation all this is about. */
    generation: number
    /** Driver 0: the last generation's champion, unchanged. */
    readonly watched: Car
    readonly watchedWeights: Float32Array
}

/** A crowd of drivers, stepped in script or on the GPU. Both follow `technique.ts`; the exhibit cannot tell. */
export interface CrowdRunner {
    readonly drivers: number
    readonly news: CrowdNews
    readonly cars: DriverCars
    /** Throw everything learned away and start from strangers. */
    startOver: (seed: number) => void
    /** Put this generation on the start line of a track. */
    lineUp: (track: Track, generation: number) => void
    run: (steps: number) => void
    /** Score this generation and breed the next. It still has to be lined up. */
    breed: (generation: number, change: number, choosy: boolean) => void
    /** Once a frame, after the steps: hand the cars to the renderer and ask for news. */
    show: () => void
    /** True when `news` is as fresh as the last step. A capture waits for it. */
    settled: () => boolean
    dispose: () => void
}

function createNews(): CrowdNews {
    return {
        onRoad: 0,
        bestM: 0,
        typicalM: 0,
        families: 0,
        generation: -1,
        watched: createCar(),
        watchedWeights: new Float32Array(WEIGHTS),
    }
}

/** How many different families a crowd has. `seen` is scratch, one byte a driver. */
export function countFamilies(families: Uint32Array, seen: Uint8Array): number {
    seen.fill(0)
    let count = 0
    for (const family of families) {
        count += seen[family] === 0 ? 1 : 0
        seen[family] = 1
    }
    return count
}

/** The middle score of a generation, in meters. Sorts what it is given. */
function middleM(scores: Uint32Array): number {
    scores.sort()
    return (scores[scores.length >> 1] ?? 0) / 10
}

/** The crowd in script: for a device with no compute shaders, and for tests. A few hundred drivers. */
export class ScriptRunner implements CrowdRunner {
    readonly drivers: number
    readonly news = createNews()
    readonly cars: DriverCars
    #crowd: Crowd
    #next: Crowd
    readonly #fleet: Car[]
    readonly #thought = createThought()
    readonly #seen: Uint8Array
    readonly #sorted: Uint32Array
    #track: Track | null = null
    #seed = 0

    constructor(stage: StageUniforms, drivers: number) {
        this.drivers = drivers
        this.cars = new DriverCars(stage, drivers)
        this.#crowd = createCrowd(drivers)
        this.#next = createCrowd(drivers)
        this.#fleet = Array.from({ length: drivers }, createCar)
        this.#seen = new Uint8Array(drivers)
        this.#sorted = new Uint32Array(drivers)
    }

    startOver(seed: number): void {
        this.#seed = seed
        firstGeneration(seed, this.#crowd)
        this.news.bestM = 0
        this.news.typicalM = 0
    }

    lineUp(track: Track, generation: number): void {
        this.#track = track
        for (const [i, car] of this.#fleet.entries()) {
            toStart(car, track, startSideM(this.#seed, generation, i))
        }
        this.news.watchedWeights.set(this.#crowd.weights.subarray(0, WEIGHTS))
        this.news.families = countFamilies(this.#crowd.families, this.#seen)
        this.news.generation = generation
        this.news.onRoad = this.drivers
    }

    run(steps: number): void {
        const track = this.#track
        if (track === null) {
            return
        }
        const thought = this.#thought
        for (let i = 0; i < this.drivers; i++) {
            const car = this.#fleet[i]
            if (car === undefined) {
                continue
            }
            for (let s = 0; s < steps && !car.crashed; s++) {
                sense(track, car, thought.senses)
                think(this.#crowd.weights, i * WEIGHTS, thought)
                drive(track, car, thought.action[0] ?? 0, thought.action[1] ?? 0)
            }
        }
    }

    breed(generation: number, change: number, choosy: boolean): void {
        const { scores } = this.#crowd
        for (let i = 0; i < this.drivers; i++) {
            scores[i] = Math.min(MAX_SCORE, Math.floor(Math.max(0, this.#fleet[i]?.gainedM ?? 0) * 10))
        }
        this.news.bestM = (scores[champion(this.#crowd)] ?? 0) / 10
        this.#sorted.set(scores)
        this.news.typicalM = middleM(this.#sorted)
        breed(this.#seed, generation, this.#crowd, change, choosy, this.#next)
        const spent = this.#crowd
        this.#crowd = this.#next
        this.#next = spent
    }

    show(): void {
        let onRoad = 0
        const { cars, news } = this
        for (let i = 0; i < this.drivers; i++) {
            const car = this.#fleet[i]
            if (car !== undefined) {
                onRoad += car.crashed ? 0 : 1
                cars.set(i, car.x, car.z, car.heading, this.#crowd.families[i] ?? 0, car.crashed)
            }
        }
        cars.commit()
        cars.count = this.drivers
        news.onRoad = onRoad
        Object.assign(news.watched, this.#fleet[0])
    }

    settled(): boolean {
        return true
    }

    dispose(): void {
        this.cars.dispose()
    }
}

/** The crowd on the GPU: thousands, and nothing visits the CPU but what the screen shows of driver 0 and the tally. */
export class GpuRunner implements CrowdRunner {
    readonly drivers: number
    readonly news = createNews()
    readonly cars: DriverCars
    readonly #renderer: WebGPURenderer
    readonly #gpu: ReturnType<typeof createBreedGpu>
    readonly #seen: Uint8Array
    #track: Track | null = null
    #reading = false
    /** Counts everything asked of the crowd, and how far in that count the news has come. */
    #asked = 0
    #heard = 0
    /** Set when a new generation is on the line: its champion's weights and its families are read once. */
    #fresh = true
    #generation = 0
    #disposed = false

    constructor(renderer: WebGPURenderer, stage: StageUniforms, drivers: number) {
        this.drivers = drivers
        this.#renderer = renderer
        this.#gpu = createBreedGpu(drivers)
        this.#seen = new Uint8Array(drivers)
        this.cars = new DriverCars(stage, drivers, { step: this.#gpu.step, families: this.#gpu.families })
    }

    startOver(seed: number): void {
        // Script writes the strangers, as it would for its own crowd, and hands them over once.
        const crowd = createCrowd(this.drivers)
        firstGeneration(seed, crowd)
        this.#gpu.step.weights.array.set(crowd.weights)
        this.#gpu.step.weights.needsUpdate = true
        this.#gpu.families.array.set(crowd.families)
        this.#gpu.families.needsUpdate = true
        this.#gpu.uniforms.seed.value = seed
        this.news.bestM = 0
        this.news.typicalM = 0
    }

    lineUp(track: Track, generation: number): void {
        const { uniforms, step } = this.#gpu
        if (this.#track !== track) {
            this.#track = track
            step.grid.array.set(track.grid)
            step.grid.needsUpdate = true
        }
        step.uniforms.lengthM.value = track.lengthM
        uniforms.generation.value = generation
        uniforms.startX.value = track.startX
        uniforms.startZ.value = track.startZ
        uniforms.startHeading.value = track.startHeading
        uniforms.startAlong.value = alongAt(track, track.startX, track.startZ)
        void this.#renderer.compute(this.#gpu.lineUp)
        this.#fresh = true
        this.#generation = generation
        this.#asked += 1
    }

    run(steps: number): void {
        this.#asked += 1
        const { uniforms, step } = this.#gpu.step
        for (let left = steps; left > 0; left -= MOST_STEPS) {
            uniforms.steps.value = Math.min(left, MOST_STEPS)
            void this.#renderer.compute(step)
        }
    }

    breed(generation: number, change: number, choosy: boolean): void {
        const { uniforms, judging, breeding } = this.#gpu
        void this.#renderer.compute(judging)
        void this.#readBest()
        uniforms.generation.value = generation
        uniforms.change.value = change
        uniforms.choosy.value = choosy ? 1 : 0
        void this.#renderer.compute(breeding)
    }

    async #readBest(): Promise<void> {
        const { tallies, scores } = this.#gpu
        const [tally, all] = await Promise.all([
            this.#renderer.getArrayBufferAsync(tallies),
            this.#renderer.getArrayBufferAsync(scores),
        ])
        this.news.bestM = readChampion(new Uint32Array(tally)[1] ?? 0).score / 10
        this.news.typicalM = middleM(new Uint32Array(all))
    }

    show(): void {
        this.cars.count = this.drivers
        if (!this.#reading && this.#heard !== this.#asked) {
            this.#reading = true
            void this.#renderer.compute(this.#gpu.counting)
            void this.#readNews(this.#asked, this.#generation)
        }
    }

    async #readNews(asked: number, generation: number): Promise<void> {
        const renderer = this.#renderer
        const { step, tallies, families } = this.#gpu
        const fresh = this.#fresh
        this.#fresh = false
        const [tally, car, run] = await Promise.all([
            renderer.getArrayBufferAsync(tallies),
            renderer.getArrayBufferAsync(step.cars, null, 0, 16),
            renderer.getArrayBufferAsync(step.runs, null, 0, 16),
        ])
        if (fresh) {
            const [weights, family] = await Promise.all([
                renderer.getArrayBufferAsync(step.weights, null, 0, WEIGHTS * 4),
                renderer.getArrayBufferAsync(families),
            ])
            this.news.watchedWeights.set(new Float32Array(weights))
            this.news.families = countFamilies(new Uint32Array(family), this.#seen)
        }
        if (this.#disposed) {
            return
        }
        const { watched } = this.news
        const [x, z, heading, speed] = new Float32Array(car)
        const [gainedM, alongM, crashed] = new Float32Array(run)
        Object.assign(watched, { x, z, heading, speed, gainedM, alongM, crashed: (crashed ?? 0) > 0.5 })
        this.news.onRoad = new Uint32Array(tally)[0] ?? 0
        this.news.generation = generation
        this.#heard = asked
        this.#reading = false
    }

    settled(): boolean {
        return !this.#reading && this.#heard === this.#asked
    }

    dispose(): void {
        this.#disposed = true
        this.cars.dispose()
        this.#gpu.dispose()
    }
}
