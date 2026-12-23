import { Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

import { HIDDEN, INPUTS, OUTPUT_AT, RAYS, RAY_ANGLES, RAY_RANGE_M } from '@cutaway/sim'
import type { Thought } from '@cutaway/sim'

import type { DebugDraw } from './debug-draw.ts'
import { InkLayer } from './ink.ts'
import type { ScreenBox } from './land-camera.ts'

/** A color a ray, left to right, the same on the road and in the network, so that one can be found from the other. */
const RAY_HEX = [0xff5d73, 0xff9f43, 0xffe14d, 0x7cf29c, 0x4de1ff, 0x7f9bff, 0xd08bff] as const
const SPEED_HEX = 0xffffff
/** A connection that pushes its neuron up, and one that pushes it down. */
const PUSH_UP_HEX = 0xffc04d
const PUSH_DOWN_HEX = 0x5aa9ff
const PANEL_HEX = 0x0d0f1d
const IDLE_HEX = 0x3b4160
const INK_HEX = 0xe8eef8

/** Where a thinking car is. */
export interface WatchedCar {
    readonly x: number
    readonly z: number
    readonly heading: number
}

const GAUGES = ['steer', 'pedal'] as const
const point = new Vector3()

/** One connection, as bright and as wide as what it carries. */
function connect(panel: InkLayer, ax: number, ay: number, bx: number, by: number, carried: number): void {
    const strength = Math.min(1, Math.abs(carried))
    if (strength > 0.03) {
        const hex = carried > 0 ? PUSH_UP_HEX : PUSH_DOWN_HEX
        panel.line(ax, ay, bx, by, 0.8 + strength * 1.8, hex, 0.12 + strength * 0.75)
    }
}

/**
 * One driver's thinking, drawn as it happens: its seven rays on the road, and its network in a corner of the screen.
 * What a connection carries (its weight times the number it reads) is how bright it is; its color says whether it
 * pushes the next neuron up or down. The network's top row wears the colors of the rays.
 */
export class BrainView {
    readonly rays: InkLayer
    readonly panel: InkLayer
    /** Where the neurons are on the screen, in pixels: worked out again every frame, in place. */
    readonly #spots = {
        inputX: new Float32Array(INPUTS),
        inputY: new Float32Array(INPUTS),
        hiddenX: new Float32Array(HIDDEN),
        outputX: new Float32Array(GAUGES.length),
    }

    constructor(name: string) {
        this.rays = new InkLayer(`${name}-rays`, 40, 'ground', 0.6)
        this.panel = new InkLayer(`${name}-network`, 160, 'screen')
    }

    /**
     * The rays, from the car to where each one leaves the road, and a ring round the car. `scale` is the size of the
     * land the car is on, next to the real one; the rest is as it lies on the board.
     */
    drawRays(car: WatchedCar, thought: Thought, widthM: number, ringM: number, scale = 1): void {
        const { rays } = this
        rays.begin()
        rays.dot(car.x, car.z, ringM, INK_HEX, 0.28)
        for (let r = 0; r < RAYS; r++) {
            const angle = car.heading + (RAY_ANGLES[r] ?? 0)
            const far = (thought.senses[r] ?? 0) * RAY_RANGE_M * scale
            const x = car.x + Math.cos(angle) * far
            const z = car.z + Math.sin(angle) * far
            const hex = RAY_HEX[r] ?? INK_HEX
            rays.line(car.x, car.z, x, z, widthM, hex, 0.85)
            rays.dot(x, z, widthM * 1.7, hex)
        }
        rays.end()
    }

    hideRays(): void {
        this.rays.begin()
        this.rays.end()
    }

    /**
     * The network, in the box the camera's layout keeps for it: what it senses along the top, its eight hidden
     * neurons, and the wheel and the pedal at the bottom. `labels` writes the words, which the interface draws.
     */
    drawPanel(
        weights: Float32Array,
        thought: Thought,
        screen: { readonly panel: ScreenBox; readonly widthPx: number; readonly heightPx: number },
        camera: PerspectiveCamera,
        labels: DebugDraw | null,
    ): void {
        const { panel } = this
        const box = screen.panel
        panel.screen.value.set(screen.widthPx, screen.heightPx)
        panel.begin()
        panel.box(box.x, box.y, box.width, box.height, 12, PANEL_HEX, 0.86)
        const pad = 14
        const left = box.x + pad
        const wide = box.width - pad * 2
        const top = box.y + 16
        const middle = box.y + box.height * 0.5
        const bottom = box.y + box.height - 33
        const gauge = wide * 0.42
        const { inputX, inputY, hiddenX, outputX } = this.#spots
        for (let i = 0; i < INPUTS; i++) {
            inputX[i] = left + (wide * (i + (i === RAYS ? 0.35 : 0))) / (INPUTS - 1 + 0.35)
            // The rays fan out ahead of the car, so their row is an arc.
            inputY[i] = i === RAYS ? top + 7 : top + 1.1 * Math.abs(i - 3) ** 1.6
        }
        for (let j = 0; j < HIDDEN; j++) {
            hiddenX[j] = left + (wide * (j + 0.5)) / HIDDEN
        }
        outputX[0] = left + gauge / 2
        outputX[1] = left + wide - gauge / 2

        for (let j = 0; j < HIDDEN; j++) {
            for (let i = 0; i < INPUTS; i++) {
                const carried = (weights[j * (INPUTS + 1) + i] ?? 0) * (thought.senses[i] ?? 0)
                connect(panel, inputX[i] ?? 0, inputY[i] ?? 0, hiddenX[j] ?? 0, middle, carried)
            }
            for (let k = 0; k < thought.action.length; k++) {
                const carried = (weights[OUTPUT_AT + k * (HIDDEN + 1) + j] ?? 0) * (thought.hidden[j] ?? 0)
                connect(panel, hiddenX[j] ?? 0, middle, outputX[k] ?? 0, bottom - 6, carried)
            }
        }
        for (let i = 0; i < INPUTS; i++) {
            const value = Math.min(1, thought.senses[i] ?? 0)
            const hex = i === RAYS ? SPEED_HEX : (RAY_HEX[i] ?? INK_HEX)
            panel.dot(inputX[i] ?? 0, inputY[i] ?? 0, 6, IDLE_HEX)
            panel.dot(inputX[i] ?? 0, inputY[i] ?? 0, 1.5 + 4.5 * value, hex)
        }
        for (let j = 0; j < HIDDEN; j++) {
            const value = thought.hidden[j] ?? 0
            panel.dot(hiddenX[j] ?? 0, middle, 7, IDLE_HEX)
            panel.dot(hiddenX[j] ?? 0, middle, 1.5 + 5 * Math.abs(value), value > 0 ? PUSH_UP_HEX : PUSH_DOWN_HEX)
        }
        for (let k = 0; k < thought.action.length; k++) {
            const x = outputX[k] ?? 0
            const at = x + ((thought.action[k] ?? 0) * gauge) / 2
            panel.line(x - gauge / 2, bottom, x + gauge / 2, bottom, 5, IDLE_HEX)
            panel.line(x, bottom, at, bottom, 5, INK_HEX, 0.55)
            panel.dot(at, bottom, 6.5, INK_HEX)
        }
        panel.end()

        if (labels !== null) {
            for (let k = 0; k < GAUGES.length; k++) {
                const x = (outputX[k] ?? 0) - gauge / 2
                point
                    .set((x / screen.widthPx) * 2 - 1, 1 - ((bottom + 25) / screen.heightPx) * 2, 0.5)
                    .unproject(camera)
                labels.label(GAUGES[k] ?? '', point.x, point.y, point.z, INK_HEX)
            }
        }
    }

    hidePanel(): void {
        this.panel.begin()
        this.panel.end()
    }

    dispose(): void {
        this.rays.dispose()
        this.panel.dispose()
    }
}
