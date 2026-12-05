import { createRng } from '@cutaway/core'
import { NETWORK_PRESETS, SimulatedTransport, settle } from '@cutaway/stream'

import { StagedLoad } from './technique.ts'
import type { LoadFile, Unlock } from './technique.ts'

/** The fixed step every replay advances by, in the exhibit and in the tests. */
export const LOAD_STEP_S = 1 / 60
/** No replay runs longer than this. */
const LIMIT_S = 240

/** A simulated network with a load running on it. Each replay makes a new pair. */
export interface Replay {
    readonly network: SimulatedTransport
    readonly load: StagedLoad
}

/**
 * Start a load on a simulated network. The files do not exist anywhere: the network is told
 * each one's size and hands over that many empty bytes when its simulated transfer is done.
 * The seed fixes the jitter on each request's latency, so the same seed is the same load.
 */
export function startReplay(
    files: readonly LoadFile[],
    parallel: number,
    networkId: string,
    seed: number,
    signal: AbortSignal,
): Replay {
    const preset = NETWORK_PRESETS.find((item) => item.id === networkId)
    if (preset === undefined) {
        throw new Error(`No network preset "${networkId}"`)
    }
    const sizeOf = (url: string): number => files.find((file) => file.id === url)?.bytes ?? 0
    const network = new SimulatedTransport({
        rng: createRng(seed).fork('network'),
        sizeOf,
        source: (url) => new ArrayBuffer(Math.min(sizeOf(url), 16)),
    })
    network.latencyMs = preset.latencyMs
    network.bandwidthBytesPerS = preset.bandwidthBytesPerS
    const load = new StagedLoad(network, (url) => network.progress(url), files, parallel, signal)
    return { network, load }
}

/** One fixed step of a replay: the network moves, its promises land, the loader reads its notes. */
export async function stepReplay(replay: Replay): Promise<void> {
    replay.network.advance(LOAD_STEP_S)
    await settle()
    replay.load.step(LOAD_STEP_S)
}

/** Run a replay until `untilS`, or to the end. */
export async function runReplay(replay: Replay, untilS = LIMIT_S): Promise<void> {
    while (!replay.load.done && replay.load.timeS < Math.min(untilS, LIMIT_S) - 1e-9) {
        // oxlint-disable-next-line no-await-in-loop -- the simulation is sequential by nature
        await stepReplay(replay)
    }
}

/** A finished load, written down: when each file was asked for, began to arrive, and arrived. */
export interface LoadRecord {
    readonly files: readonly LoadFile[]
    readonly startedAtS: readonly number[]
    readonly firstByteAtS: readonly number[]
    readonly arrivedAtS: readonly number[]
    /** When the first pixels could be drawn: the page's own code is here. */
    readonly firstFrameS: number
    /** When the last file arrived. */
    readonly completeS: number
}

/**
 * Run a whole load on the simulated network, at once, and write down what happened. The
 * exhibit plays the record back on its own clock, so a replay can be paused, slowed and
 * repeated, and is the same every time.
 */
export async function recordLoad(
    files: readonly LoadFile[],
    parallel: number,
    networkId: string,
    seed: number,
): Promise<LoadRecord> {
    const replay = startReplay(files, parallel, networkId, seed, new AbortController().signal)
    await runReplay(replay)
    const arrivedAtS = [...replay.load.arrivedAtS]
    return {
        files,
        startedAtS: [...replay.load.startedAtS],
        firstByteAtS: [...replay.load.firstByteAtS],
        arrivedAtS,
        firstFrameS: replay.load.unlockedAtS('page'),
        completeS: Math.max(...arrivedAtS),
    }
}

/** Has the file that unlocks this arrived by `timeS` of the record? */
export function unlockedBy(record: LoadRecord, unlock: Unlock, timeS: number): boolean {
    const index = record.files.findIndex((file) => file.unlocks.includes(unlock))
    const at = record.arrivedAtS[index] ?? -1
    return at >= 0 && at <= timeS
}
