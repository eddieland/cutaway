import type { Scene } from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import type { StageUniforms } from '@cutaway/gfx'

import { BoxField } from './diorama.ts'
import { SHOWN_NOW, SHOWN_WAITING } from './diorama.tsl.ts'
import { FATE_DRAWN, PICTURE_PX } from './game.ts'
import type { Game } from './game.ts'
import { BELT, SCREEN, STAND, bayX } from './layout.ts'
import { createPicture, createTally, resetTally } from './technique.ts'
import { PixelWall } from './wall.ts'

/** In slow motion, one frame's draw list takes this long to play out, then stays finished this long. */
const SLOW_FRAME_S = 7
const SLOW_HOLD_S = 2.5
/** Then the game moves on this far before the next slow frame. */
const SLOW_SKIP_S = 0.4
const STEP_S = 1 / 60
/** Draw requests shown on a conveyor at most, and big crates for uploads. */
export const CRATES_PER_BAY = 28
const SMALL_CRATES = 24
const BELT_LIVE_PER_S = 0.35
const BELT_SLOW_PER_S = 0.06
const GLOW_FADE_PER_S = 0.8

/** The hex as linear RGB, the way the boxes' colors are kept. */
function linear(hex: number): readonly [number, number, number] {
    return [(((hex >> 16) & 255) / 255) ** 2.2, (((hex >> 8) & 255) / 255) ** 2.2, ((hex & 255) / 255) ** 2.2]
}
const REQUEST_PAINT = linear(PALETTE.ink.hex)
const UPLOAD_PAINT = linear(PALETTE.chunkUploading.hex)

/**
 * One bay of the hall: a game, its screen on the wall, its world on the plinth, and the conveyor between. The game
 * plays itself. In slow motion one frame is taken apart: the screen fills in the order the engine hands things
 * over, the thing being drawn lights up on the plinth, and the conveyor crawls.
 */
export class Bay {
    readonly game: Game
    readonly wall: PixelWall
    readonly world: BoxField
    readonly index: number
    readonly picture = createPicture(PICTURE_PX.width, PICTURE_PX.height)
    readonly tally = createTally()
    /** Per thing, what its boxes on the plinth show (diorama.tsl.ts, `SHOWN_*`, plus glow). */
    readonly #shown: Float32Array
    readonly #glow: Float32Array
    readonly #seen: Uint8Array
    slow = false
    /** In slow motion: how many draw-list entries have been drawn. */
    upTo = 0
    #planned = false
    #holdS = 0
    #beltT = 0
    #uploadCrateS = 0
    #uploadCrates = 0
    /** The first frame sends everything; only what is sent after that glows. */
    #firstFrame = true

    constructor(scene: Scene, stage: StageUniforms, material: MeshBasicNodeMaterial, game: Game, index: number) {
        this.game = game
        this.index = index
        this.#shown = new Float32Array(game.thingCount)
        this.#glow = new Float32Array(game.thingCount)
        this.#seen = new Uint8Array(game.thingCount)
        this.wall = new PixelWall(stage, {
            name: `from-scratch-${game.id}-screen`,
            maxWidthPx: PICTURE_PX.width,
            maxHeightPx: PICTURE_PX.height,
            widthM: SCREEN.widthM,
            heightM: SCREEN.heightM,
        })
        this.wall.mesh.position.set(bayX(index), SCREEN.centerY, SCREEN.z)
        scene.add(this.wall.mesh)
        this.world = new BoxField(`from-scratch-${game.id}-world`, game.boxes.owner.length, material)
        const { fit } = game
        this.world.mesh.scale.setScalar(fit.scale)
        this.world.mesh.position.set(
            bayX(index) - fit.x * fit.scale,
            STAND.heightM - fit.y * fit.scale,
            STAND.z - fit.z * fit.scale,
        )
        scene.add(this.world.mesh)
    }

    /** One fixed step of play. Slow motion holds the game still while it takes a frame apart. */
    step(dtS: number): void {
        if (!this.slow) {
            this.game.step(dtS)
        }
    }

    setSlow(slow: boolean): void {
        if (slow !== this.slow) {
            this.slow = slow
            this.#planned = false
        }
    }

    /** The engine's decisions and the finished picture, then the plinth to match. */
    frame(dtS: number): void {
        const { game } = this
        if (this.slow) {
            this.#slowFrame(dtS)
        } else {
            game.plan()
            resetTally(this.tally)
            game.draw(this.picture, game.listLength, this.tally)
            this.upTo = game.listLength
        }
        this.wall.show(this.picture)

        // ----- The plinth: every thing as the engine left it, and in slow motion, where the frame has got to -----
        for (let thing = 0; thing < game.thingCount; thing++) {
            if (game.uploaded[thing] === 1 && !this.#firstFrame) {
                this.#glow[thing] = 0.99
            }
            this.#glow[thing] = Math.max(0, (this.#glow[thing] ?? 0) - dtS * GLOW_FADE_PER_S)
            this.#shown[thing] = game.fate[thing] ?? FATE_DRAWN
            this.#seen[thing] = 0
        }
        if (this.slow) {
            const done = Math.floor(this.upTo)
            for (let entry = 0; entry < Math.min(done, game.listLength); entry++) {
                const thing = game.list[entry] ?? -1
                if (thing >= 0) {
                    this.#seen[thing] = 1
                }
            }
            for (let entry = 0; entry < game.listLength; entry++) {
                const thing = game.list[entry] ?? -1
                if (thing >= 0 && this.#seen[thing] === 0) {
                    this.#shown[thing] = SHOWN_WAITING
                }
            }
            const now = game.list[done - 1] ?? -1
            if (done > 0 && done <= game.listLength && now >= 0 && this.#holdS === 0) {
                this.#shown[now] = SHOWN_NOW
            }
        }
        for (let thing = 0; thing < game.thingCount; thing++) {
            this.#shown[thing] = (this.#shown[thing] ?? 0) + (this.#glow[thing] ?? 0)
        }
        this.world.copyGame(game, this.#shown)
        this.#firstFrame = false
        if (game.report.uploads > 0) {
            this.#uploadCrateS = 1.6
            this.#uploadCrates = Math.min(4, game.report.uploads)
        }
    }

    #slowFrame(dtS: number): void {
        const { game } = this
        if (!this.#planned) {
            game.plan()
            this.#planned = true
            this.upTo = 0
            this.#holdS = 0
        }
        if (this.upTo < game.listLength) {
            this.upTo = Math.min(game.listLength, this.upTo + Math.max(2, game.listLength / SLOW_FRAME_S) * dtS)
        } else {
            this.#holdS += dtS
            if (this.#holdS > SLOW_HOLD_S) {
                for (let s = 0; s < SLOW_SKIP_S / STEP_S; s++) {
                    game.step(STEP_S)
                }
                this.#planned = false
            }
        }
        resetTally(this.tally)
        game.draw(this.picture, Math.floor(this.upTo), this.tally)
    }

    /**
     * The conveyor: a crate for each request to the card this frame, and big yellow ones for meshes and pictures
     * that had to be sent. Written into `crates` from `from`; returns how many it wrote.
     */
    writeCrates(crates: BoxField, from: number, dtS: number): number {
        this.#beltT = (this.#beltT + dtS * (this.slow ? BELT_SLOW_PER_S : BELT_LIVE_PER_S)) % 1
        this.#uploadCrateS = Math.max(0, this.#uploadCrateS - dtS)
        const small = Math.min(SMALL_CRATES, this.game.report.drawCalls)
        const big = this.#uploadCrateS > 0 ? this.#uploadCrates : 0
        const total = small + big
        const x = bayX(this.index)
        for (let i = 0; i < total; i++) {
            const t = (i / total + this.#beltT) % 1
            const isBig = i >= small
            const paint = isBig ? UPLOAD_PAINT : REQUEST_PAINT
            const half = isBig ? 0.13 : 0.06
            const lane = isBig ? 0 : ((i % 3) - 1) * 0.17
            crates.set(
                from + i,
                x + lane,
                BELT.fromY + (BELT.toY - BELT.fromY) * t + half + 0.03,
                BELT.fromZ + (BELT.toZ - BELT.fromZ) * t,
                half,
                half,
                half,
                paint[0],
                paint[1],
                paint[2],
                isBig ? 0.6 : 0,
            )
        }
        return total
    }

    dispose(): void {
        this.wall.mesh.removeFromParent()
        this.wall.dispose()
        this.world.dispose()
    }
}
