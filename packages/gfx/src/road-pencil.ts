import type { Intents } from '@cutaway/core'
import { cornersFromStroke, layTrack } from '@cutaway/sim'
import type { Track } from '@cutaway/sim'

import { InkLayer } from './ink.ts'
import type { LandCamera } from './land-camera.ts'

const INK_HEX = 0xffe14d
/** A stroke is over when it comes back to where it began, or when the finger has rested this long. */
const HOME_M = 6
const REST_S = 0.7
const MOST_POINTS = 700

/** A finger or a mouse draws a loop on the land, and the loop becomes a road. */
export class RoadPencil {
    readonly ink: InkLayer
    readonly #view: LandCamera
    readonly #stroke: number[] = []
    #walkedM = 0
    #stillS = 0
    #tooShort = false

    constructor(name: string, view: LandCamera) {
        this.#view = view
        this.ink = new InkLayer(`${name}-pencil`, MOST_POINTS, 'ground', 0.15)
    }

    /** What to tell whoever holds the pencil. */
    get hint(): string {
        return this.#tooShort ? 'too small, try again' : 'draw a loop here'
    }

    /** Call once a frame while the pencil is out. The new road, on the frame the loop closes; otherwise null. */
    draw(intents: Intents, dtS: number): Track | null {
        const stroke = this.#stroke
        const n = stroke.length
        if (intents.lookDxPx !== 0 || intents.lookDyPx !== 0) {
            const at = this.#view.landAt(intents.pointerX, intents.pointerY)
            const stepM = n === 0 ? 0 : Math.hypot(at.x - (stroke[n - 2] ?? 0), at.z - (stroke[n - 1] ?? 0))
            if ((n === 0 || stepM > 1) && n < MOST_POINTS * 2) {
                stroke.push(at.x, at.z)
                this.#walkedM += stepM
            }
            this.#stillS = 0
            this.#tooShort = false
        } else {
            this.#stillS += dtS
        }
        const { ink } = this
        ink.begin()
        for (let i = 0; i + 3 < stroke.length; i += 2) {
            ink.line(stroke[i] ?? 0, stroke[i + 1] ?? 0, stroke[i + 2] ?? 0, stroke[i + 3] ?? 0, 4, INK_HEX)
        }
        ink.end()
        const homeM = Math.hypot((stroke[n - 2] ?? 0) - (stroke[0] ?? 0), (stroke[n - 1] ?? 0) - (stroke[1] ?? 0))
        if (n > 0 && ((this.#walkedM > 100 && homeM < HOME_M) || this.#stillS > REST_S)) {
            const corners = cornersFromStroke(stroke)
            this.putAway()
            this.#tooShort = corners === null
            return corners === null ? null : layTrack(corners)
        }
        return null
    }

    putAway(): void {
        this.#stroke.length = 0
        this.#walkedM = 0
        this.#stillS = 0
        this.ink.begin()
        this.ink.end()
    }

    dispose(): void {
        this.ink.dispose()
    }
}
