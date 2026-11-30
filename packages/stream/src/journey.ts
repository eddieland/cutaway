import { createRng } from '@cutaway/core'
import type { Rng } from '@cutaway/core'

import { defaultPolicy } from './policy.ts'
import type { StreamPolicy } from './policy.ts'
import { NETWORK_PRESETS, SimulatedTransport } from './sim-transport.ts'
import { ChunkStreamer } from './streamer.ts'
import type { StreamStats } from './streamer.ts'
import { CountingSink, SimulatedDecoder, settle, syntheticCatalog, syntheticSize } from './testing.ts'

/**
 * A simulated journey: a camera travels a path for a while, at a speed, over a simulated
 * network, and we count what the viewer would have seen go wrong. This is the test bench
 * for the policy; it runs thousands of ticks in milliseconds.
 */
export type JourneyPath =
    /** One heading, never turning. */
    | 'straight'
    /** Forward with a slow weave from side to side, like the exhibit's autopilot. */
    | 'weave'
    /** Back and forth across one line: the worst case for a boundary. */
    | 'shuttle'
    /** Seeded random turns. */
    | 'wander'

export interface JourneyOptions {
    readonly path: JourneyPath
    readonly seconds: number
    readonly speedMPerS: number
    /** A preset id from `NETWORK_PRESETS`. */
    readonly network: string
    readonly seed?: number
    readonly policy?: Partial<StreamPolicy>
    readonly failureRate?: number
    /** How far the camera can see. Holes are counted inside this distance. */
    readonly viewDistanceM?: number
    /** Holes are not counted for this long at the start, while the first region loads. */
    readonly warmUpS?: number
    /** Distance the shuttle path travels each way. */
    readonly shuttleM?: number
}

export interface JourneyResult {
    readonly ticks: number
    /** Sum over ticks of chunks missing in front of the camera, after the warm-up. */
    readonly holeTicks: number
    /** The most chunks missing in front of the camera on any one tick. */
    readonly maxHoles: number
    /** Requests for a URL that was already in flight. Must be 0. */
    readonly duplicateRequests: number
    readonly meanWaitS: number
    readonly peakLive: number
    readonly peakReservedBytes: number
    readonly peakSlicesPerTick: number
    readonly wastedBytes: number
    readonly starvedTicks: number
    /** Chunks live when the journey ended. */
    readonly liveAtEnd: number
    readonly stats: StreamStats
}

export const JOURNEY_STEP_S = 1 / 60
const STEP_S = JOURNEY_STEP_S

/**
 * The camera of a journey: where it is and which way it is going, one fixed step at a time.
 * Every journey starts from the same place on the same heading, so two runs can be compared.
 */
export class JourneyWalker {
    x = 7.3
    z = -4.1
    dirX = 0
    dirZ = 0
    readonly #path: JourneyPath
    readonly #speedMPerS: number
    readonly #turn: Rng
    readonly #shuttleM: number
    #yawRad = 0.7
    #sign = 1
    #travelledM = 0
    #wanderRate = 0

    constructor(path: JourneyPath, speedMPerS: number, turn: Rng, shuttleM = 12) {
        this.#path = path
        this.#speedMPerS = speedMPerS
        this.#turn = turn
        this.#shuttleM = shuttleM
    }

    /** Advance one step. `tick` counts from 0. */
    step(tick: number): void {
        const timeS = tick * STEP_S
        if (this.#path === 'weave') {
            this.#yawRad = 0.7 + Math.sin(timeS * 0.35) * 0.9
        }
        if (this.#path === 'wander') {
            if (tick % 120 === 0) {
                this.#wanderRate = this.#turn.range(-0.8, 0.8)
            }
            this.#yawRad += this.#wanderRate * STEP_S
        }
        const step = this.#speedMPerS * STEP_S
        if (this.#path === 'shuttle') {
            this.#travelledM += step
            if (this.#travelledM >= this.#shuttleM) {
                this.#travelledM = 0
                this.#sign = -this.#sign
            }
        }
        this.dirX = Math.sin(this.#yawRad) * this.#sign
        this.dirZ = Math.cos(this.#yawRad) * this.#sign
        this.x += this.dirX * step
        this.z += this.dirZ * step
    }
}
/** Half-angle of the cone that counts as "in front of the camera". */
const VIEW_COS = Math.cos((50 * Math.PI) / 180)

export async function runJourney(options: JourneyOptions): Promise<JourneyResult> {
    const seed = options.seed ?? 1
    const rng = createRng(seed)
    const policy = { ...defaultPolicy(), ...options.policy }
    const preset = NETWORK_PRESETS.find((item) => item.id === options.network)
    if (preset === undefined) {
        throw new Error(`No network preset "${options.network}"`)
    }

    const catalog = syntheticCatalog()
    const inFlight = new Set<string>()
    let duplicateRequests = 0
    const transport = new SimulatedTransport({
        rng: rng.fork('network'),
        sizeOf: (url) => syntheticSize(catalog, url),
        source: (url, _range, signal) => {
            if (inFlight.has(url)) {
                duplicateRequests += 1
            }
            inFlight.add(url)
            signal.addEventListener(
                'abort',
                () => {
                    inFlight.delete(url)
                },
                { once: true },
            )
            return new ArrayBuffer(syntheticSize(catalog, url))
        },
    })
    transport.latencyMs = preset.latencyMs
    transport.bandwidthBytesPerS = preset.bandwidthBytesPerS
    transport.failureRate = options.failureRate ?? 0
    const decoder = new SimulatedDecoder()
    const sink = new CountingSink()
    const streamer = new ChunkStreamer<ArrayBuffer>({
        catalog,
        transport,
        decoder,
        sink,
        policy,
        nowMs: sink.nowMs,
    })

    const viewDistanceM = options.viewDistanceM ?? 77
    const warmUpS = options.warmUpS ?? 6
    const walker = new JourneyWalker(options.path, options.speedMPerS, rng.fork('path'), options.shuttleM)
    let holeTicks = 0
    let maxHoles = 0
    let peakLive = 0
    let peakReservedBytes = 0
    let starvedTicks = 0
    const ticks = Math.round(options.seconds / STEP_S)

    for (let tick = 0; tick < ticks; tick++) {
        const timeS = tick * STEP_S
        walker.step(tick)
        const { x, z, dirX, dirZ } = walker
        transport.advance(STEP_S)
        decoder.advance(STEP_S)
        // Results travel through promises. One turn of the microtask queue delivers them, so
        // the tick below sees everything that finished during this step.
        // oxlint-disable-next-line no-await-in-loop -- the simulation is sequential by nature
        await settle()
        for (const url of inFlight) {
            if (transport.progress(url) < 0) {
                inFlight.delete(url)
            }
        }
        sink.beginTick()
        streamer.tick(STEP_S, x, z, dirX, dirZ, options.speedMPerS)

        if (streamer.liveCount > peakLive) {
            peakLive = streamer.liveCount
        }
        if (streamer.reservedBytes > peakReservedBytes) {
            peakReservedBytes = streamer.reservedBytes
        }
        if (streamer.starvedCount > 0) {
            starvedTicks += 1
        }
        if (timeS >= warmUpS) {
            const holes = streamer.countHolesAhead(x, z, dirX, dirZ, viewDistanceM, VIEW_COS)
            holeTicks += holes
            if (holes > maxHoles) {
                maxHoles = holes
            }
        }
    }

    const stats = { ...streamer.stats }
    return {
        ticks,
        holeTicks,
        maxHoles,
        duplicateRequests,
        meanWaitS: stats.arrivals === 0 ? 0 : stats.waitSumS / stats.arrivals,
        peakLive,
        peakReservedBytes,
        peakSlicesPerTick: sink.peakSlicesPerTick,
        wastedBytes: transport.stats.wastedBytes,
        starvedTicks,
        liveAtEnd: streamer.liveCount,
        stats,
    }
}
