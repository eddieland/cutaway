/**
 * Bay three: a side-on game in a 3D world, often called 2.5D. The level is real 3D (streets, platforms, buildings far
 * behind), but you play on one flat strip through it, so the game's rules stay 2D: running and jumping only ever
 * look at what touches the strip. Drawing is the other way round. Nothing is sorted: the depth buffer keeps the
 * nearest thing at each pixel, whatever order things arrive in.
 */
import { boxInFrustum, hashCell, hashToFloat } from '@cutaway/core'

import { BOX_STRIDE, Boxes, FATE_DRAWN, FATE_OFF_SCREEN, createReport, resetReport, tallyFate } from './game.ts'
import type { Game } from './game.ts'
import { Eye, clearToSky, drawBox } from './raster.ts'
import type { Haze } from './raster.ts'
import { rgb } from './sprites.ts'
import type { Rgb } from './sprites.ts'

export const LEVEL_M = 60
const RUN_M_PER_S = 5.5
const GRAVITY = -30
const JUMP_M_PER_S = 11
const PLAYER_HALF = { x: 0.3, y: 0.45, z: 0.3 } as const
/** A mesh and its matrix: what crossing to the card costs, once for the mesh and every frame for the matrix. */
const BOX_MESH_BYTES = 24 * 32
const MATRIX_BYTES = 64

const SKY_TOP = rgb(0x4a78c8)
const SKY_LOW = rgb(0xf2d2a8)
const HAZE: Haze = { color: SKY_LOW, nearM: 14, farM: 48 }

export function createSideOn(seed: number): Game {
    const boxes = new Boxes(320)
    let things = 0
    /** Things the runner can stand on: everything that crosses the strip at z = 0. */
    const solid: number[] = []
    const add = (x: number, y: number, z: number, hx: number, hy: number, hz: number, paint: Rgb): number => {
        boxes.add(things, x, y, z, hx, hy, hz, paint)
        if (z - hz <= 0 && z + hz >= 0) {
            solid.push(things)
        }
        things += 1
        return things - 1
    }

    // ----- The level, from a seed -----
    const street = rgb(0x6f6a60)
    const ledge = rgb(0xc98a4b)
    let x = -2
    while (x < LEVEL_M) {
        const lengthM = 7 + Math.floor(hashToFloat(hashCell(seed, x, 1)) * 6)
        add(x + lengthM / 2, -0.5, 0, lengthM / 2, 0.5, 3, street)
        // A raised ledge on some stretches, and a gap after most.
        if (hashToFloat(hashCell(seed, x, 2)) < 0.6 && x > 4) {
            const ledgeX = x + lengthM * 0.55
            add(ledgeX, 1.2, 0, 1.2, 0.25, 1.2, ledge)
        }
        x += lengthM + (x > 2 ? 1.6 : 0)
    }
    // The pit under the street, dark, so a gap reads as a drop.
    add(LEVEL_M / 2, -3.2, 0, LEVEL_M / 2 + 4, 2, 2.9, rgb(0x2a2622))
    // A paved square behind the strip, out of reach: the runner never touches it, so play never looks at it.
    add(LEVEL_M / 2, -0.55, -10, LEVEL_M / 2 + 6, 0.5, 7, rgb(0x8a8478))
    // Buildings standing back from the strip, in three rows; posts in front, between the camera and the strip.
    const walls = [rgb(0xb07a5a), rgb(0xd0b38a), rgb(0x7f9aa8), rgb(0xc4917e)]
    const glass = rgb(0x2b3a52)
    for (let row = 0; row < 3; row++) {
        let bx = -4 + row * 2.3
        while (bx < LEVEL_M + 2) {
            const roll = hashToFloat(hashCell(seed, Math.round(bx * 10), 10 + row))
            const widthM = 3 + roll * 4
            const tallM = 3 + row * 2 + roll * 4
            const paint = walls[(Math.floor(roll * 97) + row) % walls.length] ?? street
            const z = -6 - row * 4
            add(bx + widthM / 2, tallM / 2, z, widthM / 2, tallM / 2, 1.5, paint)
            // A band of windows on each floor of its face.
            for (let floorY = 1.4; floorY < tallM - 0.6; floorY += 1.6) {
                add(bx + widthM / 2, floorY, z + 1.53, widthM / 2 - 0.4, 0.3, 0.03, glass)
            }
            bx += widthM + 0.8 + roll * 2
        }
    }
    const post = rgb(0x3d3a40)
    for (let px = 3; px < LEVEL_M; px += 9) {
        add(px, 1.6, 4.2, 0.2, 1.6, 0.2, post)
    }
    const player = add(0, PLAYER_HALF.y, 0, PLAYER_HALF.x, PLAYER_HALF.y, PLAYER_HALF.z, rgb(0x2f6fe0))
    solid.splice(solid.indexOf(player), 1)

    const fate = new Uint8Array(things)
    const list = new Int32Array(things)
    const report = createReport()
    const eye = new Eye(0.75, 0.3, 70)
    let runnerX = 1
    let feetY = 0
    let vy = 0
    let sentMeshes = false

    /** The top of whatever solid is under x at or below `fromY`, or -Infinity over a gap. */
    const supportUnder = (atX: number, fromY: number): number => {
        let top = -Infinity
        for (const thing of solid) {
            const at = thing * BOX_STRIDE
            const cx = boxes.data[at] ?? 0
            const hx = (boxes.data[at + 3] ?? 0) + PLAYER_HALF.x * 0.5
            const thingTop = (boxes.data[at + 1] ?? 0) + (boxes.data[at + 4] ?? 0)
            if (Math.abs(atX - cx) <= hx && thingTop <= fromY + 0.05 && thingTop > top) {
                top = thingTop
            }
        }
        return top
    }

    const game: Game = {
        id: 'side-on',
        boxes,
        thingCount: things,
        fate,
        uploaded: new Uint8Array(things),
        list,
        listLength: 0,
        report,
        fit: { scale: 3 / LEVEL_M, x: LEVEL_M / 2, y: 0, z: -4 },
        view: new Float32Array(12 * 6),
        viewLength: 0,

        step(dtS) {
            // 2D rules: x and y only. Depth plays no part, so only the things on the strip are ever looked at.
            const onGround = vy === 0 && supportUnder(runnerX, feetY) === feetY
            const gapAhead = supportUnder(runnerX + 1.1, feetY) < feetY - 0.5
            const stepAhead = supportUnder(runnerX + 0.9, feetY + 1.6) > feetY + 0.1
            if (onGround && (gapAhead || stepAhead)) {
                vy = JUMP_M_PER_S
            }
            runnerX += RUN_M_PER_S * dtS
            vy += GRAVITY * dtS
            const nextY = feetY + vy * dtS
            const top = supportUnder(runnerX, feetY)
            if (vy <= 0 && nextY <= top) {
                feetY = top
                vy = 0
            } else {
                feetY = nextY
            }
            if (runnerX > LEVEL_M - 4 || feetY < -6) {
                runnerX = 1
                feetY = 0
                vy = 0
            }
            boxes.moveTo(player, runnerX, feetY + PLAYER_HALF.y, 0)
        },

        plan() {
            resetReport(report, things)
            eye.lookFrom(runnerX + 2.5, 3.6, 13, runnerX + 2.5, 2.2, 0)
            let length = 0
            // In the order they were made: nothing is sorted. One frustum test each.
            for (let thing = 0; thing < things; thing++) {
                const at = thing * BOX_STRIDE
                const d = boxes.data
                const seen = boxInFrustum(
                    eye.planes,
                    d[at] ?? 0,
                    d[at + 1] ?? 0,
                    d[at + 2] ?? 0,
                    d[at + 3] ?? 0,
                    d[at + 4] ?? 0,
                    d[at + 5] ?? 0,
                )
                fate[thing] = seen ? FATE_DRAWN : FATE_OFF_SCREEN
                tallyFate(report, fate[thing] ?? FATE_OFF_SCREEN)
                if (seen) {
                    list[length++] = thing
                }
            }
            game.listLength = length
            // One request a thing: its mesh is on the card already, so only where it stands crosses.
            report.drawCalls = length
            report.bytes = length * MATRIX_BYTES
            if (!sentMeshes) {
                sentMeshes = true
                report.uploads = 1
                report.uploadBytes = things * BOX_MESH_BYTES
                report.bytes += report.uploadBytes
            }
            game.viewLength = eye.writeLines(game.view, 26)
        },

        draw(picture, upTo, tally) {
            clearToSky(picture, SKY_TOP, SKY_LOW)
            for (let entry = 0; entry < Math.min(upTo, game.listLength); entry++) {
                drawBox(picture, eye, boxes.data, (list[entry] ?? 0) * BOX_STRIDE, HAZE, tally)
            }
        },
    }
    return game
}
