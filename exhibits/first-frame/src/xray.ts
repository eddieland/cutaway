import { BoxGeometry, Color, Group, Mesh } from 'three'
import type { Vector3 } from 'three'

import { PALETTE } from '@cutaway/core'
import type { DebugDraw, StageUniforms } from '@cutaway/gfx'

import { createCrateMaterial } from './scene.tsl.ts'
import type { LoadRecord } from './simulate.ts'

/** How long the dock's time axis is, in meters, and how far apart its lanes are. */
const DOCK_LENGTH_M = 60
const LANE_M = 5
/** The most lanes a load has: the staged manifest's five files. */
const MAX_CRATES = 5
const LINE_Y = 0.15
const scratchColor = new Color()

/** A crate's side, from its file's size: the cube root, so that 600 kB is not 300 times 2 kB. */
function crateSideM(bytes: number): number {
    return Math.min(4.4, Math.max(0.7, Math.cbrt(bytes / 1000) * 0.52))
}

function kilobytes(bytes: number): string {
    return `${Math.round(bytes / 1000).toLocaleString('en-US')} kB`
}

/**
 * The loading dock: the load drawn as a waterfall chart standing in the world.
 *
 * Time runs left to right. Each file has a lane. Along it: a dashed line while the request
 * waits out the network's latency, then a crate that grows for as long as the bytes are
 * arriving. The crate's face is the file's size and its length is how long the transfer
 * took. It is blue while it grows and green once it has landed, stamped with the time. A
 * bright line across every lane is now.
 */
export class LoadingDock {
    readonly object = new Group()
    readonly #crates: Mesh[] = []
    readonly #tints: Vector3[] = []
    readonly #dispose: (() => void)[] = []
    readonly #x0: number
    readonly #z0: number

    /** (x0, z0) is the dock's corner: the start of the time axis, on the first lane. */
    constructor(stage: StageUniforms, x0: number, z0: number) {
        this.#x0 = x0
        this.#z0 = z0
        this.object.name = 'first-frame-dock'
        const geometry = new BoxGeometry(1, 1, 1)
        this.#dispose.push(() => geometry.dispose())
        for (let i = 0; i < MAX_CRATES; i++) {
            const { material, tint } = createCrateMaterial(stage)
            const crate = new Mesh(geometry, material)
            crate.name = `first-frame-crate-${i}`
            crate.frustumCulled = false
            crate.visible = false
            this.object.add(crate)
            this.#crates.push(crate)
            this.#tints.push(tint.value)
            this.#dispose.push(() => material.dispose())
        }
    }

    /** Draw the record as it stood at `timeS`. Lines and labels go to `draw`; crates are meshes. */
    update(record: LoadRecord, timeS: number, draw: DebugDraw): void {
        const scale = DOCK_LENGTH_M / Math.max(1, record.completeS * 1.04)
        const x0 = this.#x0
        const ink = PALETTE.ink.hex
        const lanes = record.files.length
        const farZ = this.#z0 + (lanes - 1) * LANE_M + LANE_M / 2
        const nearZ = this.#z0 - LANE_M / 2

        // The time axis, with a tick every second (every five when the load is long).
        draw.line(x0, LINE_Y, farZ, x0 + DOCK_LENGTH_M, LINE_Y, farZ, ink)
        const every = record.completeS > 12 ? 5 : 1
        for (let s = 0; s <= record.completeS * 1.04; s += every) {
            draw.line(x0 + s * scale, LINE_Y, farZ, x0 + s * scale, LINE_Y, farZ + 1.2, ink)
            draw.label(`${s} s`, x0 + s * scale, LINE_Y, farZ + 2.4, ink)
        }
        // Now.
        const nowX = x0 + Math.min(timeS, record.completeS * 1.04) * scale
        draw.line(nowX, LINE_Y, nearZ, nowX, LINE_Y, farZ, PALETTE.frustum.hex)
        draw.line(nowX, LINE_Y, nearZ, nowX, 5, nearZ, PALETTE.frustum.hex)

        for (let i = 0; i < MAX_CRATES; i++) {
            const crate = this.#crates[i]
            const file = record.files[i]
            if (crate === undefined) {
                continue
            }
            const started = record.startedAtS[i] ?? -1
            if (file === undefined || started < 0 || started > timeS) {
                crate.visible = false
                continue
            }
            const z = this.#z0 + i * LANE_M
            const firstByte = record.firstByteAtS[i] ?? -1
            const arrived = record.arrivedAtS[i] ?? -1
            const landed = arrived >= 0 && arrived <= timeS
            // Waiting: asked for, and nothing has come back yet.
            const waitEnd = firstByte >= 0 ? Math.min(firstByte, timeS) : timeS
            draw.line(x0 + started * scale, LINE_Y, z, x0 + waitEnd * scale, LINE_Y, z, PALETTE.chunkQueued.hex, true)
            draw.label(`${file.label} · ${kilobytes(file.bytes)}`, x0 + started * scale, 0.6, z - LANE_M * 0.42, ink)

            const moving = firstByte >= 0 && firstByte <= timeS
            crate.visible = moving
            if (!moving) {
                continue
            }
            const side = crateSideM(file.bytes)
            const from = x0 + firstByte * scale
            const to = x0 + (landed ? arrived : timeS) * scale
            const lengthM = Math.max(0.05, to - from)
            crate.position.set(from + lengthM / 2, side / 2, z)
            crate.scale.set(lengthM, side, side)
            scratchColor.setHex(landed ? PALETTE.drawn.hex : PALETTE.chunkFetching.hex)
            this.#tints[i]?.set(scratchColor.r, scratchColor.g, scratchColor.b)
            if (landed) {
                // The stamp, and an outline: color is not the only sign that it has arrived.
                draw.box(from, 0, z - side / 2, to, side, z + side / 2, PALETTE.drawn.hex)
                draw.label(`${arrived.toFixed(2)} s`, to, side + 0.8, z, PALETTE.drawn.hex)
            }
        }
    }

    dispose(): void {
        for (const release of this.#dispose) {
            release()
        }
    }
}

/** How big the dock is, for whoever places it and points a camera at it. */
export const DOCK = { lengthM: DOCK_LENGTH_M, laneM: LANE_M, lanes: MAX_CRATES } as const
