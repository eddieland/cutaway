import { Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

import { LAND_H_M, LAND_W_M } from '@cutaway/sim'

/** A rectangle of the screen, in CSS pixels. */
export interface ScreenBox {
    x: number
    y: number
    width: number
    height: number
}

/** How much of the land's size a camera that rides with a car sees across the shorter side of its room, in meters. */
const CLOSE_SPAN_M = 38
/** The camera leans this far back from straight down: its height and its setback for each meter of distance. */
const UP = 0.933
const BACK = 0.36
const corner = new Vector3()

function put(box: ScreenBox, x: number, y: number, width: number, height: number): void {
    box.x = x
    box.y = y
    box.width = width
    box.height = height
}

/**
 * The Learning wing's camera: it hangs over the land and always looks the same way, so that a thumb pushed up means
 * the same thing on every bend. It either shows all of the land, or rides above one car, or is between the two.
 *
 * `room` is the part of the screen the interface leaves free, and `panel` is where the network is drawn: under the
 * counters where there is a side to put it on, under the frame meter on a phone.
 */
export class LandCamera {
    readonly room: ScreenBox = { x: 0, y: 0, width: 1, height: 1 }
    readonly panel: ScreenBox = { x: 0, y: 0, width: 1, height: 1 }
    readonly #camera: PerspectiveCamera
    #widthPx = 0
    #heightPx = 0
    #upright = false
    #distanceM = 160
    #shiftX = 0
    #shiftY = 0

    constructor(camera: PerspectiveCamera) {
        this.#camera = camera
    }

    get widthPx(): number {
        return this.#widthPx
    }

    get heightPx(): number {
        return this.#heightPx
    }

    /** `bare`: there is no interface to keep clear of. */
    resize(widthPx: number, heightPx: number, bare: boolean): void {
        if (widthPx === this.#widthPx && heightPx === this.#heightPx) {
            return
        }
        this.#widthPx = widthPx
        this.#heightPx = heightPx
        const { room, panel } = this
        if (bare) {
            put(room, 12, 12, widthPx - 24, heightPx - 24)
        } else if (widthPx >= 900 && heightPx > 480) {
            const side = Math.min(290, widthPx * 0.235)
            const panelY = 290
            put(panel, 20, panelY, side, Math.min(170, heightPx - panelY - 160))
            put(room, side + 34, 84, widthPx - side - 34 - 344, heightPx - 84 - 146)
        } else if (widthPx > heightPx && heightPx <= 480) {
            // A phone on its side: the network goes under the frame meter, clear of the stick and the caption.
            put(panel, widthPx - 173, 132, 163, heightPx - 132 - 144)
            put(room, 236, 58, widthPx - 236 - 182, heightPx - 58 - 144)
        } else if (widthPx > heightPx) {
            put(panel, 12, 262, 190, 130)
            put(room, 214, 60, widthPx - 226, heightPx - 60 - 150)
        } else {
            put(panel, widthPx - 186, 138, 176, 136)
            put(room, 6, 280, widthPx - 12, heightPx - 280 - 182)
        }
        this.#upright = room.height > room.width
        this.#frameAll()
    }

    /** Find the distance and the shift that put all four corners of the land in the room. */
    #frameAll(): void {
        const camera = this.#camera
        const { room } = this
        camera.fov = 36
        camera.near = 1
        camera.far = 900
        camera.up.set(this.#upright ? 1 : 0, 0, this.#upright ? 0 : -1)
        this.#distanceM = 160
        this.#shiftX = 0
        this.#shiftY = 0
        // The view leans, so the size on screen is not quite in proportion to the distance: ask, correct, ask again.
        for (let pass = 0; pass < 8; pass++) {
            this.show(0, 0, 0)
            let minX = Infinity
            let maxX = -Infinity
            let minY = Infinity
            let maxY = -Infinity
            for (let c = 0; c < 4; c++) {
                corner
                    .set((c % 2 === 0 ? -LAND_W_M : LAND_W_M) / 2, 0, (c < 2 ? -LAND_H_M : LAND_H_M) / 2)
                    .project(camera)
                const x = (corner.x * 0.5 + 0.5) * this.#widthPx
                const y = (0.5 - corner.y * 0.5) * this.#heightPx
                minX = Math.min(minX, x)
                maxX = Math.max(maxX, x)
                minY = Math.min(minY, y)
                maxY = Math.max(maxY, y)
            }
            this.#shiftX += (minX + maxX) / 2 - (room.x + room.width / 2)
            this.#shiftY += (minY + maxY) / 2 - (room.y + room.height / 2)
            this.#distanceM *= Math.max((maxX - minX) / room.width, (maxY - minY) / room.height)
        }
    }

    /** Point the camera: `close` 0 shows all of the land, 1 rides above the place x, z (meters). */
    show(x: number, z: number, close: number): void {
        const camera = this.#camera
        const { room } = this
        const perPx = (2 * Math.tan((camera.fov * Math.PI) / 360)) / this.#heightPx
        const near = CLOSE_SPAN_M / (Math.min(room.width, room.height) * perPx)
        const distanceM = this.#distanceM + (Math.min(near, this.#distanceM) - this.#distanceM) * close
        const back = distanceM * BACK
        camera.position.set(
            x * close - (this.#upright ? back : 0),
            distanceM * UP,
            z * close + (this.#upright ? 0 : back),
        )
        camera.lookAt(x * close, 0, z * close)
        const middleX = this.#widthPx / 2 - (room.x + room.width / 2)
        const middleY = this.#heightPx / 2 - (room.y + room.height / 2)
        camera.setViewOffset(
            this.#widthPx,
            this.#heightPx,
            this.#shiftX + (middleX - this.#shiftX) * close,
            this.#shiftY + (middleY - this.#shiftY) * close,
            this.#widthPx,
            this.#heightPx,
        )
        camera.updateMatrixWorld()
    }

    /** The heading, in radians on the land, of a push on the screen: x to the right, y up. */
    headingOf(pushX: number, pushY: number): number {
        return this.#upright ? Math.atan2(pushX, pushY) : Math.atan2(-pushY, pushX)
    }

    /** Where a point of the screen lies on the land, x and z in meters. The vector is reused by the next call. */
    landAt(xPx: number, yPx: number): Vector3 {
        const camera = this.#camera
        corner
            .set((xPx / this.#widthPx) * 2 - 1, 1 - (yPx / this.#heightPx) * 2, 0.5)
            .unproject(camera)
            .sub(camera.position)
        return corner.multiplyScalar(-camera.position.y / Math.min(-1e-6, corner.y)).add(camera.position)
    }
}
