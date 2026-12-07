/**
 * Bay five: a big 3D shooter. The world is far more than any frame can draw, so the engine spends its time throwing
 * things away, cheapest test first. Too far to matter? Outside the view? Behind a wall? Each test is dearer than
 * the last and runs on fewer things. What survives is drawn simply if it is far (one box for a distant person), and
 * then drawn twice: once for depth only, so that every pixel knows what is nearest before any color is worked out,
 * and once for color, grouped by material. A last pass goes over the whole picture.
 */
import { boxInFrustum, hashCell, hashToFloat } from '@cutaway/core'

import {
    BOX_STRIDE,
    Boxes,
    FATE_DRAWN,
    FATE_HIDDEN,
    FATE_OFF_SCREEN,
    FATE_TOO_FAR,
    createReport,
    resetReport,
    tallyFate,
} from './game.ts'
import type { Game } from './game.ts'
import { Eye, drawBox } from './raster.ts'
import type { Haze } from './raster.ts'
import { rgb } from './sprites.ts'
import type { Rgb } from './sprites.ts'
import { createPicture, createTally } from './technique.ts'
import type { Picture, Tally } from './technique.ts'

export const ARENA_M = 64
const MIDDLE = ARENA_M / 2
/** Small things farther than this are not drawn at all. */
export const FAR_M = 40
/** People nearer than this are drawn in full: legs, arms, head. Farther, as one box. */
export const DETAIL_M = 14
const WALK = { radiusM: 22, mPerS: 2.6, eyeM: 1.7 } as const
const MATRIX_BYTES = 64
const BOX_MESH_BYTES = 24 * 32
/** The occlusion test's own small depth picture. */
const OCCLUSION_PX = { width: 32, height: 24 } as const

/** Draw-list entries that belong to no one thing. */
const SKY_ENTRY = -2

const KIND_GROUND = 0
const KIND_BUILDING = 1
const KIND_CRATE = 2
const KIND_PERSON = 3

const SKY_TOP = rgb(0x2a3a6a)
const SKY_LOW = rgb(0xf0a868)
const HAZE: Haze = { color: rgb(0xd9a07a), nearM: 22, farM: 80 }

/** One person's patrol: a line they walk up and down. */
interface Patrol {
    readonly thing: number
    readonly x: number
    readonly z: number
    readonly dirX: number
    readonly dirZ: number
    readonly lengthM: number
    readonly phase: number
}

export function createShooter(seed: number): Game {
    const boxes = new Boxes(256)
    const kinds: number[] = []
    const firstBox: number[] = []
    const boxCount: number[] = []
    const add = (kind: number): number => {
        kinds.push(kind)
        firstBox.push(boxes.count)
        boxCount.push(0)
        return kinds.length - 1
    }
    const part = (thing: number, x: number, y: number, z: number, hx: number, hy: number, hz: number, c: Rgb): void => {
        boxes.add(thing, x, y, z, hx, hy, hz, c)
        boxCount[thing] = (boxCount[thing] ?? 0) + 1
    }

    // ----- The arena -----
    const ground = add(KIND_GROUND)
    part(ground, MIDDLE, -0.25, MIDDLE, MIDDLE, 0.25, MIDDLE, rgb(0x6e6a62))
    // A long wall across the middle: the occluder that hides the far half from most of the walk.
    const wall = add(KIND_BUILDING)
    part(wall, MIDDLE, 2.5, MIDDLE, 13, 2.5, 0.5, rgb(0x8f8478))
    const concrete = [rgb(0x9a9187), rgb(0x857d74), rgb(0xa8a096), rgb(0x7d7c82)]
    for (let i = 0; i < 14; i++) {
        const angle = (i / 14) * Math.PI * 2 + hashToFloat(hashCell(seed, i, 1)) * 0.3
        const inner = i % 3 === 0
        const radius = inner ? 9 + hashToFloat(hashCell(seed, i, 2)) * 3 : 28.5 + hashToFloat(hashCell(seed, i, 3)) * 2
        const half = inner ? 1.6 + hashToFloat(hashCell(seed, i, 4)) : 2.2 + hashToFloat(hashCell(seed, i, 4)) * 1.6
        const tall = inner ? 3 + hashToFloat(hashCell(seed, i, 5)) * 3 : 5 + hashToFloat(hashCell(seed, i, 5)) * 9
        const x = MIDDLE + Math.cos(angle) * radius
        const z = MIDDLE + Math.sin(angle) * radius
        if (inner && Math.abs(z - MIDDLE) < half + 1) {
            continue
        }
        part(add(KIND_BUILDING), x, tall / 2, z, half, tall / 2, half, concrete[i % concrete.length] ?? SKY_LOW)
    }
    const wood = rgb(0xa0703c)
    for (let i = 0; i < 22; i++) {
        const angle = hashToFloat(hashCell(seed, i, 20)) * Math.PI * 2
        const radius = 14 + hashToFloat(hashCell(seed, i, 21)) * 13
        const x = MIDDLE + Math.cos(angle) * radius
        const z = MIDDLE + Math.sin(angle) * radius
        if (Math.abs(radius - WALK.radiusM) < 1.5) {
            continue
        }
        part(add(KIND_CRATE), x, 0.5, z, 0.5, 0.5, 0.5, wood)
    }
    const shirts = [rgb(0xc0392b), rgb(0x2e86c1), rgb(0xd4ac0d), rgb(0x239b56), rgb(0x8e44ad)]
    const skin = rgb(0xe0b08a)
    const trousers = rgb(0x2c2f3a)
    const patrols: Patrol[] = []
    for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2 + 0.2
        const radius = 12 + hashToFloat(hashCell(seed, i, 30)) * 16
        const heading = hashToFloat(hashCell(seed, i, 31)) * Math.PI * 2
        const thing = add(KIND_PERSON)
        const shirt = shirts[i % shirts.length] ?? SKY_LOW
        // Legs, body, head, arms: six boxes, placed for real in `pose`.
        part(thing, 0, 0, 0, 0.09, 0.4, 0.1, trousers)
        part(thing, 0, 0, 0, 0.09, 0.4, 0.1, trousers)
        part(thing, 0, 0, 0, 0.24, 0.32, 0.14, shirt)
        part(thing, 0, 0, 0, 0.12, 0.13, 0.12, skin)
        part(thing, 0, 0, 0, 0.07, 0.3, 0.07, shirt)
        part(thing, 0, 0, 0, 0.07, 0.3, 0.07, shirt)
        patrols.push({
            thing,
            x: MIDDLE + Math.cos(angle) * radius,
            z: MIDDLE + Math.sin(angle) * radius,
            dirX: Math.cos(heading),
            dirZ: Math.sin(heading),
            lengthM: 3 + hashToFloat(hashCell(seed, i, 32)) * 4,
            phase: hashToFloat(hashCell(seed, i, 33)) * 10,
        })
    }
    const things = kinds.length
    const fate = new Uint8Array(things)
    const uploaded = new Uint8Array(things)
    // Depth pass, color pass, and the last pass over the picture.
    const list = new Int32Array(things * 2 + 2)
    const order = new Int32Array(things)
    const orderKey = new Float32Array(things)
    /** Per thing, the box that holds all of it, in the same layout as one of `boxes`: what every test uses. */
    const bounds = new Float32Array(things * BOX_STRIDE)
    const report = createReport()
    const eye = new Eye(1.05, 0.2, 90)
    const occlusion = createPicture(OCCLUSION_PX.width, OCCLUSION_PX.height)
    const occlusionTally = createTally()
    let timeS = 0
    let sentMeshes = false
    let depthEntries = 0
    let colorEntries = 0
    /** Per thing: 1 when drawn in full, 0 when drawn as one box. */
    const detailed = new Uint8Array(things)

    const fitBounds = (thing: number): void => {
        let x0 = Infinity
        let y0 = Infinity
        let z0 = Infinity
        let x1 = -Infinity
        let y1 = -Infinity
        let z1 = -Infinity
        const from = firstBox[thing] ?? 0
        const d = boxes.data
        for (let box = from; box < from + (boxCount[thing] ?? 0); box++) {
            const at = box * BOX_STRIDE
            x0 = Math.min(x0, (d[at] ?? 0) - (d[at + 3] ?? 0))
            x1 = Math.max(x1, (d[at] ?? 0) + (d[at + 3] ?? 0))
            y0 = Math.min(y0, (d[at + 1] ?? 0) - (d[at + 4] ?? 0))
            y1 = Math.max(y1, (d[at + 1] ?? 0) + (d[at + 4] ?? 0))
            z0 = Math.min(z0, (d[at + 2] ?? 0) - (d[at + 5] ?? 0))
            z1 = Math.max(z1, (d[at + 2] ?? 0) + (d[at + 5] ?? 0))
        }
        const at = thing * BOX_STRIDE
        bounds[at] = (x0 + x1) / 2
        bounds[at + 1] = (y0 + y1) / 2
        bounds[at + 2] = (z0 + z1) / 2
        bounds[at + 3] = (x1 - x0) / 2
        bounds[at + 4] = (y1 - y0) / 2
        bounds[at + 5] = (z1 - z0) / 2
        // Drawn as one box, a person is the color of their shirt.
        const color = (firstBox[thing] ?? 0) + (kinds[thing] === KIND_PERSON ? 2 : 0)
        bounds[at + 6] = d[color * BOX_STRIDE + 6] ?? 0
        bounds[at + 7] = d[color * BOX_STRIDE + 7] ?? 0
        bounds[at + 8] = d[color * BOX_STRIDE + 8] ?? 0
    }

    /** Stand a person where their patrol has them now, legs and arms swinging. */
    const pose = (patrol: Patrol): void => {
        const t = timeS * 0.9 + patrol.phase
        const along = (Math.abs((t % 2) - 1) - 0.5) * patrol.lengthM
        const x = patrol.x + patrol.dirX * along
        const z = patrol.z + patrol.dirZ * along
        const swing = Math.sin(timeS * 7 + patrol.phase) * 0.14
        const sideX = -patrol.dirZ
        const sideZ = patrol.dirX
        const from = firstBox[patrol.thing] ?? 0
        boxes.moveTo(from, x + sideX * 0.11 + patrol.dirX * swing, 0.4, z + sideZ * 0.11 + patrol.dirZ * swing)
        boxes.moveTo(from + 1, x - sideX * 0.11 - patrol.dirX * swing, 0.4, z - sideZ * 0.11 - patrol.dirZ * swing)
        boxes.moveTo(from + 2, x, 1.12, z)
        boxes.moveTo(from + 3, x, 1.58, z)
        boxes.moveTo(from + 4, x + sideX * 0.31 - patrol.dirX * swing, 1.12, z + sideZ * 0.31 - patrol.dirZ * swing)
        boxes.moveTo(from + 5, x - sideX * 0.31 + patrol.dirX * swing, 1.12, z - sideZ * 0.31 + patrol.dirZ * swing)
        fitBounds(patrol.thing)
    }
    for (let thing = 0; thing < things; thing++) {
        fitBounds(thing)
    }
    for (const patrol of patrols) {
        pose(patrol)
    }

    /**
     * Is a thing's box hidden behind what is already in the occlusion picture? Every corner of the box is put on
     * that picture; if the rectangle they cover holds only nearer depths, nothing of the box can show.
     */
    const occluded = (at: number): boolean => {
        let left = Infinity
        let right = -Infinity
        let top = Infinity
        let bottom = -Infinity
        let nearest = Infinity
        const m = eye.matrix
        for (let corner = 0; corner < 8; corner++) {
            const x = (bounds[at] ?? 0) + ((corner & 1) === 0 ? -1 : 1) * (bounds[at + 3] ?? 0)
            const y = (bounds[at + 1] ?? 0) + ((corner & 2) === 0 ? -1 : 1) * (bounds[at + 4] ?? 0)
            const z = (bounds[at + 2] ?? 0) + ((corner & 4) === 0 ? -1 : 1) * (bounds[at + 5] ?? 0)
            const w = (m[3] ?? 0) * x + (m[7] ?? 0) * y + (m[11] ?? 0) * z + (m[15] ?? 0)
            if (w < eye.nearM) {
                // Reaches behind the eye: cannot be tested, so it is drawn.
                return false
            }
            const cx = ((m[0] ?? 0) * x + (m[4] ?? 0) * y + (m[8] ?? 0) * z + (m[12] ?? 0)) / w
            const cy = ((m[1] ?? 0) * x + (m[5] ?? 0) * y + (m[9] ?? 0) * z + (m[13] ?? 0)) / w
            const cz = ((m[2] ?? 0) * x + (m[6] ?? 0) * y + (m[10] ?? 0) * z + (m[14] ?? 0)) / w
            left = Math.min(left, (cx / 2 + 0.5) * OCCLUSION_PX.width)
            right = Math.max(right, (cx / 2 + 0.5) * OCCLUSION_PX.width)
            top = Math.min(top, (0.5 - cy / 2) * OCCLUSION_PX.height)
            bottom = Math.max(bottom, (0.5 - cy / 2) * OCCLUSION_PX.height)
            nearest = Math.min(nearest, cz)
        }
        const x0 = Math.max(0, Math.floor(left))
        const x1 = Math.min(OCCLUSION_PX.width - 1, Math.floor(right))
        const y0 = Math.max(0, Math.floor(top))
        const y1 = Math.min(OCCLUSION_PX.height - 1, Math.floor(bottom))
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                if ((occlusion.depth[y * OCCLUSION_PX.width + x] ?? 1) >= nearest) {
                    // Something of the box could be in front here.
                    return false
                }
            }
        }
        return x0 <= x1 && y0 <= y1
    }

    /** Draw one thing: all its boxes, or the one box round it when it is far. */
    const drawThing = (picture: Picture, thing: number, depthBias: number, tally: Tally): void => {
        if (detailed[thing] === 0) {
            drawBox(picture, eye, bounds, thing * BOX_STRIDE, HAZE, tally, depthBias)
            return
        }
        const from = firstBox[thing] ?? 0
        for (let box = from; box < from + (boxCount[thing] ?? 0); box++) {
            drawBox(picture, eye, boxes.data, box * BOX_STRIDE, HAZE, tally, depthBias)
        }
    }

    const game: Game = {
        id: 'shooter',
        boxes,
        thingCount: things,
        fate,
        uploaded,
        list,
        listLength: 0,
        report,
        fit: { scale: 3 / ARENA_M, x: MIDDLE, y: 0, z: MIDDLE },
        view: new Float32Array(12 * 6),
        viewLength: 0,

        step(dtS) {
            timeS += dtS
            for (const patrol of patrols) {
                pose(patrol)
            }
        },

        plan() {
            resetReport(report, things)
            const angle = timeS * (WALK.mPerS / WALK.radiusM)
            const x = MIDDLE + Math.cos(angle) * WALK.radiusM
            const z = MIDDLE + Math.sin(angle) * WALK.radiusM
            // Looking ahead along the walk, and turned in a little, towards the middle.
            const look = angle + 0.75 + Math.sin(timeS * 0.4) * 0.25
            const atX = MIDDLE + Math.cos(look) * WALK.radiusM * 0.7
            const atZ = MIDDLE + Math.sin(look) * WALK.radiusM * 0.7
            eye.lookFrom(x, WALK.eyeM, z, atX, WALK.eyeM - 0.3, atZ)

            // ----- 1. Too far? One distance each -----
            // ----- 2. Outside the view? One box test each, for what is left -----
            for (let thing = 0; thing < things; thing++) {
                const at = thing * BOX_STRIDE
                const small = kinds[thing] === KIND_CRATE || kinds[thing] === KIND_PERSON
                const awayM = Math.hypot((bounds[at] ?? 0) - eye.x, (bounds[at + 2] ?? 0) - eye.z)
                if (small && awayM > FAR_M) {
                    fate[thing] = FATE_TOO_FAR
                    continue
                }
                const seen = boxInFrustum(
                    eye.planes,
                    bounds[at] ?? 0,
                    bounds[at + 1] ?? 0,
                    bounds[at + 2] ?? 0,
                    bounds[at + 3] ?? 0,
                    bounds[at + 4] ?? 0,
                    bounds[at + 5] ?? 0,
                )
                fate[thing] = seen ? FATE_DRAWN : FATE_OFF_SCREEN
                detailed[thing] = awayM < DETAIL_M ? 1 : 0
            }
            // ----- 3. Behind a wall? Draw the big solid things into a tiny depth picture, then test the rest -----
            occlusion.depth.fill(1)
            for (let thing = 0; thing < things; thing++) {
                if (kinds[thing] === KIND_BUILDING && fate[thing] === FATE_DRAWN) {
                    drawBox(occlusion, eye, bounds, thing * BOX_STRIDE, HAZE, occlusionTally)
                }
            }
            for (let thing = 0; thing < things; thing++) {
                const small = kinds[thing] === KIND_CRATE || kinds[thing] === KIND_PERSON
                if (small && fate[thing] === FATE_DRAWN && occluded(thing * BOX_STRIDE)) {
                    fate[thing] = FATE_HIDDEN
                }
            }
            // ----- What survived: nearest first, then by material for the color pass -----
            let count = 0
            for (let thing = 0; thing < things; thing++) {
                tallyFate(report, fate[thing] ?? FATE_OFF_SCREEN)
                if (fate[thing] !== FATE_DRAWN) {
                    continue
                }
                const at = thing * BOX_STRIDE
                const key = Math.hypot((bounds[at] ?? 0) - eye.x, (bounds[at + 2] ?? 0) - eye.z)
                let slot = count++
                while (slot > 0 && (orderKey[slot - 1] ?? 0) > key) {
                    order[slot] = order[slot - 1] ?? 0
                    orderKey[slot] = orderKey[slot - 1] ?? 0
                    slot -= 1
                }
                order[slot] = thing
                orderKey[slot] = key
            }
            let length = 0
            for (let i = 0; i < count; i++) {
                list[length++] = order[i] ?? 0
            }
            depthEntries = length
            for (let kind = KIND_GROUND; kind <= KIND_PERSON; kind++) {
                for (let i = 0; i < count; i++) {
                    const thing = order[i] ?? 0
                    if (kinds[thing] === kind) {
                        list[length++] = thing
                    }
                }
            }
            colorEntries = length - depthEntries
            // The sky, only where nothing solid was drawn; then the pass over the whole picture.
            list[length++] = SKY_ENTRY
            list[length++] = -1
            game.listLength = length
            report.drawCalls = length
            report.bytes = (length - 2) * MATRIX_BYTES
            if (!sentMeshes) {
                sentMeshes = true
                report.uploads = 1
                report.uploadBytes = boxes.count * BOX_MESH_BYTES
                report.bytes += report.uploadBytes
            }
            game.viewLength = eye.writeLines(game.view, 24)
        },

        draw(picture, upTo, tally) {
            picture.color.fill(0)
            picture.depth.fill(1)
            const last = Math.min(upTo, game.listLength)
            // Pass one: depth only. Shown as it is, near light and far dark, until color covers it.
            for (let entry = 0; entry < Math.min(last, depthEntries); entry++) {
                drawThing(picture, list[entry] ?? 0, 0, tally)
            }
            showDepth(picture)
            // Pass two: color, each pixel worked out once, where the depth pass left this very surface nearest.
            for (let entry = depthEntries; entry < Math.min(last, depthEntries + colorEntries); entry++) {
                drawThing(picture, list[entry] ?? 0, 1e-6, tally)
            }
            if (last > depthEntries + colorEntries) {
                skyBehind(picture)
            }
            // Pass three: over the whole picture at once.
            if (last === game.listLength) {
                finish(picture)
            }
        },
    }
    return game
}

/** Turn every pixel into its depth: near light, far dark, sky black. What the depth pass leaves. */
function showDepth(picture: Picture): void {
    const { color, depth } = picture
    for (let i = 0; i < depth.length; i++) {
        const d = depth[i] ?? 1
        const shade = d >= 1 ? 0 : (1 - d) ** 0.35 * 0.9
        color[i * 3] = shade
        color[i * 3 + 1] = shade
        color[i * 3 + 2] = shade
    }
}

/** The sky goes in last, only into pixels nothing solid reached: drawing it first would color them for nothing. */
function skyBehind(picture: Picture): void {
    const { widthPx, heightPx, color, depth } = picture
    for (let y = 0; y < heightPx; y++) {
        const t = Math.min(1, y / (heightPx * 0.55))
        for (let x = 0; x < widthPx; x++) {
            const at = y * widthPx + x
            if ((depth[at] ?? 1) < 1) {
                continue
            }
            for (let k = 0; k < 3; k++) {
                color[at * 3 + k] = (SKY_TOP[k] ?? 0) + ((SKY_LOW[k] ?? 0) - (SKY_TOP[k] ?? 0)) * t
            }
        }
    }
}

/** The finishing pass: darken towards the corners and warm the light, as a lens and film would. */
function finish(picture: Picture): void {
    const { widthPx, heightPx, color } = picture
    for (let y = 0; y < heightPx; y++) {
        for (let x = 0; x < widthPx; x++) {
            const dx = (x + 0.5) / widthPx - 0.5
            const dy = (y + 0.5) / heightPx - 0.5
            const vignette = 1 - (dx * dx + dy * dy) * 1.3
            const at = (y * widthPx + x) * 3
            color[at] = (color[at] ?? 0) * vignette * 1.08
            color[at + 1] = (color[at + 1] ?? 0) * vignette
            color[at + 2] = (color[at + 2] ?? 0) * vignette * 0.9
        }
    }
}
