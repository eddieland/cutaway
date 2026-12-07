import { Vector3 } from 'three'

import { PALETTE, lookAt, mat4, multiply, perspective } from '@cutaway/core'

import { PICTURE_ASPECT, SCREEN, bayX } from './layout.ts'
import { pixelsLesson } from './lesson.ts'
import { createProjected, fillModel, projectModel } from './mesh.ts'
import { createPrograms, toByte } from './programs.ts'
import { differing } from './rooms.ts'
import type { Room, RoomShared } from './rooms.ts'
import { copySprite, createPicture, createTally, resetTally } from './technique.ts'
import type { Picture, Sprite, Tally } from './technique.ts'
import { PixelWall } from './wall.ts'

const BAY = 0
const MAX_ACROSS_PX = 128
/** The street the screen shows is this wide, in meters: what sets how many pixels tall a sprite is. */
const STREET_M = 4.6
/** Sprites wrap round this much street, so one leaves on the left before it returns on the right. */
const WRAP_M = STREET_M + 2.4
const MAX_SPRITES = 30
/** Three rows of street, far to near: where each row's ground is (a share of the picture's height), and its speed. */
const ROWS = [
    { groundAt: 0.7, mPerS: 0.14 },
    { groundAt: 0.81, mPerS: 0.3 },
    { groundAt: 0.95, mPerS: 0.55 },
] as const
/** Layers the picture is pulled apart into: the backdrop, the two far rows, the near row. */
const LAYERS = 3
const LAYER_GAP_M = 1.25
const SENTINEL = -1

/** One of the model's parts, drawn once from the front into a small picture of its own. */
function drawSprite(shared: RoomShared, part: number, pxPerM: number): Sprite {
    const { model } = shared
    const from = model.partStart[part] ?? 0
    const to = model.partStart[part + 1] ?? from
    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]
    for (let i = from * 3; i < to * 3; i++) {
        const v = model.indices[i] ?? 0
        for (let k = 0; k < 3; k++) {
            min[k] = Math.min(min[k] ?? 0, model.positions[v * 3 + k] ?? 0)
            max[k] = Math.max(max[k] ?? 0, model.positions[v * 3 + k] ?? 0)
        }
    }
    const [x0 = 0, y0 = 0, z0 = 0] = min
    const [x1 = 0, y1 = 0, z1 = 0] = max
    const widthM = (x1 - x0) * 1.04
    const heightM = (y1 - y0) * 1.04
    const widthPx = Math.max(2, Math.ceil(widthM * pxPerM))
    const heightPx = Math.max(2, Math.ceil(heightM * pxPerM))
    // From far away through a narrow view, so that nothing looks nearer than anything else: a drawing, not a photo.
    const awayM = 40
    const view = lookAt(mat4(), (x0 + x1) / 2, (y0 + y1) / 2, z1 + awayM, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    const fovRad = 2 * Math.atan(heightM / 2 / awayM)
    const camera = multiply(mat4(), perspective(mat4(), fovRad, widthPx / heightPx, 1, awayM * 2, true), view)
    const picture = createPicture(widthPx, heightPx)
    const projected = createProjected(model)
    const tally = createTally()
    projectModel(model, camera, 0, picture, projected, tally)
    const program = createPrograms(shared.light, { lit: 0 }).light
    fillModel(model, projected, picture, program, { depthTest: true, blend: true, perspective: true }, tally, from, to)
    const cover = new Uint8Array(widthPx * heightPx)
    for (let i = 0; i < cover.length; i++) {
        cover[i] = (picture.depth[i] ?? 1) < 1 ? 1 : 0
    }
    return { widthPx, heightPx, color: picture.color, cover }
}

/** The backdrop: a dusk sky over a dark street. A sprite as large as the picture, covering all of it. */
function drawBackdrop(widthPx: number, heightPx: number): Sprite {
    const color = new Float32Array(widthPx * heightPx * 3)
    const horizon = Math.floor(heightPx * 0.6)
    for (let y = 0; y < heightPx; y++) {
        const sky = y / horizon
        const road = (y - horizon) / (heightPx - horizon)
        for (let x = 0; x < widthPx; x++) {
            const at = (y * widthPx + x) * 3
            if (y < horizon) {
                color[at] = 0.02 + 0.5 * sky ** 3
                color[at + 1] = 0.03 + 0.2 * sky ** 2
                color[at + 2] = 0.1 + 0.16 * sky
            } else {
                color[at] = 0.03 + 0.05 * road
                color[at + 1] = 0.035 + 0.06 * road
                color[at + 2] = 0.045 + 0.06 * road
            }
        }
    }
    return { widthPx, heightPx, color, cover: new Uint8Array(widthPx * heightPx).fill(1) }
}

/**
 * Room one: a picture is numbers, and 2D drawing is copying. The screen shows a street scrolling past: a backdrop
 * and some sprites, copied into the picture every frame, far row first. Nothing here is 3D at run time. The
 * sprites were drawn in advance, once, from the model's parts.
 */
export function createPixelsRoom(shared: RoomShared): Room {
    const { ctx } = shared
    const { gfx, panel } = ctx
    panel.section('Pixels')
    const across = panel.slider({ id: 'res', label: 'Pixels across', min: 32, max: MAX_ACROSS_PX, step: 16, value: 96 })
    const spriteCount = panel.slider({ id: 'sprites', label: 'Sprites', min: 1, max: MAX_SPRITES, step: 1, value: 14 })
    const apart = panel.toggle({ id: 'layers', label: 'Pull the layers apart', value: false })

    const maxDown = MAX_ACROSS_PX / PICTURE_ASPECT
    const wallOptions = {
        maxWidthPx: MAX_ACROSS_PX,
        maxHeightPx: maxDown,
        widthM: SCREEN.widthM,
        heightM: SCREEN.heightM,
    }
    const wall = new PixelWall(gfx.stage, { ...wallOptions, name: 'from-scratch-pixels-screen' })
    wall.mesh.position.set(bayX(BAY), SCREEN.centerY, SCREEN.z)
    const layerWalls = Array.from({ length: LAYERS }, (_unused, layer) => {
        const sheet = new PixelWall(gfx.stage, {
            ...wallOptions,
            name: `from-scratch-pixels-layer-${layer}`,
            cutout: true,
        })
        sheet.mesh.visible = false
        return sheet
    })
    gfx.scene.add(wall.mesh, ...layerWalls.map((sheet) => sheet.mesh))

    // Where each sprite starts, which part of the model it shows and which row it stands in: fixed by the seed.
    const rng = ctx.rng.fork('street')
    const parts = shared.model.partStart.length - 2
    const items = Array.from({ length: MAX_SPRITES }, (_unused, index) => ({
        index,
        part: 1 + (index < parts ? index : rng.int(parts)),
        row: index % ROWS.length,
        startM: rng.range(0, WRAP_M),
    }))
    // The painter's order: far row first. Sorted once; a sprite's row never changes.
    const backToFront = items.toSorted((one, two) => one.row - two.row || one.index - two.index)

    const report = { tally: createTally(), lit: 0, bytes: 0, ofPx: 0, wrong: 0 }
    let picture: Picture = createPicture(1, 1)
    let layers: Picture[] = []
    let covers: Uint8Array[] = []
    let backdrop: Sprite = drawBackdrop(1, 1)
    let sprites: Sprite[] = []
    let apartNow = 0
    const scratch = new Vector3()
    const pixel: [number, number] = [0, 0]
    const unused = createTally()
    let reference = createPicture(1, 1)

    /**
     * Copy the `n`th sprite of the back-to-front list into `target`, where the street has carried it by now.
     * Returns the row it stands in, or -1 if the slider has left it out.
     */
    const copyNth = (target: Picture | undefined, n: number, tally: Tally): number => {
        const item = backToFront[n]
        if (target === undefined || item === undefined || item.index >= spriteCount.value) {
            return -1
        }
        const row = ROWS[item.row]
        const sprite = sprites[item.part - 1]
        if (row === undefined || sprite === undefined) {
            return -1
        }
        const xM = ((((item.startM - row.mPerS * ctx.clock.timeS) % WRAP_M) + WRAP_M) % WRAP_M) - 1.2
        const left = Math.round(xM * (target.widthPx / STREET_M) - sprite.widthPx / 2)
        copySprite(target, sprite, left, Math.round(row.groundAt * target.heightPx) - sprite.heightPx, tally)
        return item.row
    }

    /** Everything that depends on how many pixels there are, made again when the slider moves. */
    const resize = (widthPx: number): void => {
        const heightPx = Math.round(widthPx / PICTURE_ASPECT)
        picture = createPicture(widthPx, heightPx)
        reference = createPicture(widthPx, heightPx)
        layers = Array.from({ length: LAYERS }, () => createPicture(widthPx, heightPx))
        covers = Array.from({ length: LAYERS }, () => new Uint8Array(widthPx * heightPx))
        backdrop = drawBackdrop(widthPx, heightPx)
        sprites = Array.from({ length: parts }, (_unused, part) => drawSprite(shared, part + 1, widthPx / STREET_M))
    }

    return {
        report,

        frame(dtS, visited) {
            if (picture.widthPx !== across.value) {
                resize(across.value)
            }
            const { widthPx, heightPx } = picture
            const tally = report.tally
            resetTally(tally)

            // ----- The whole of 2D drawing: copy the backdrop, then each sprite, in order -----
            const ordered = shared.technique()
            for (const layer of layers) {
                layer.color.fill(SENTINEL)
            }
            copySprite(picture, backdrop, 0, 0, tally)
            const [backLayer, farLayer, nearLayer] = layers
            if (backLayer !== undefined) {
                copySprite(backLayer, backdrop, 0, 0, unused)
            }
            for (let n = 0; n < MAX_SPRITES; n++) {
                // Break it: nearest row first, so the far rows are copied over it.
                const row = copyNth(picture, ordered ? n : MAX_SPRITES - 1 - n, tally)
                if (row !== -1) {
                    copyNth(row === ROWS.length - 1 ? nearLayer : farLayer, ordered ? n : MAX_SPRITES - 1 - n, unused)
                }
            }
            report.wrong = 0
            if (!ordered && visited) {
                // The street copied in the right order, aside, to count the pixels that now show the wrong thing.
                copySprite(reference, backdrop, 0, 0, unused)
                for (let n = 0; n < MAX_SPRITES; n++) {
                    copyNth(reference, n, unused)
                }
                report.wrong = differing(picture, reference)
            }
            wall.show(picture)
            report.ofPx = widthPx * heightPx
            report.bytes = wall.bytes

            // ----- The reveal: the same copies on separate sheets, pulled towards you -----
            const target = apart.value ? 1 : 0
            apartNow = ctx.mode === 'exhibit' ? apartNow + (target - apartNow) * Math.min(1, dtS * 5) : target
            const showLayers = apartNow > 0.01
            wall.mesh.visible = !showLayers
            for (const [l, sheet] of layerWalls.entries()) {
                sheet.mesh.visible = showLayers
                const layer = layers[l]
                const cover = covers[l]
                if (!showLayers || layer === undefined || cover === undefined) {
                    continue
                }
                for (let i = 0; i < cover.length; i++) {
                    cover[i] = (layer.color[i * 3] ?? SENTINEL) === SENTINEL ? 0 : 1
                }
                sheet.show(layer, cover)
                sheet.mesh.position.set(bayX(BAY), SCREEN.centerY, SCREEN.z + l * LAYER_GAP_M * apartNow)
            }

            // ----- The Lens: one pixel's three numbers, read out -----
            if (!visited || ctx.lens.mode.value === 'off' || showLayers) {
                return
            }
            const canvas = gfx.renderer.domElement
            const ndcX = (ctx.lens.xCss / canvas.clientWidth) * 2 - 1
            const ndcY = 1 - (ctx.lens.yCss / canvas.clientHeight) * 2
            if (wall.pixelAt(gfx.cameras.view, ndcX, ndcY, pixel)) {
                const at = (pixel[1] * widthPx + pixel[0]) * 3
                const [r, g, b] = [0, 1, 2].map((k) => toByte(picture.color[at + k] ?? 0))
                wall.pixelCenter(pixel[0], pixel[1], scratch)
                const half = wall.pixelM / 2
                gfx.debugLens.box(
                    scratch.x - half,
                    scratch.y - half,
                    scratch.z,
                    scratch.x + half,
                    scratch.y + half,
                    scratch.z + 0.02,
                    PALETTE.nodeSplit.hex,
                )
                gfx.debugLens.label(
                    `pixel ${pixel[0]}, ${pixel[1]}: ${r} ${g} ${b}`,
                    scratch.x,
                    scratch.y + half * 3,
                    scratch.z,
                    PALETTE.nodeSplit.hex,
                )
            }
        },

        lesson: () =>
            pixelsLesson({
                lensOn: () => ctx.lens.mode.value !== 'off',
                resized: () => across.value !== 96,
                apart: () => apart.value,
                broken: () => !shared.technique(),
            }),

        dispose() {
            gfx.scene.remove(wall.mesh, ...layerWalls.map((sheet) => sheet.mesh))
            wall.dispose()
            for (const sheet of layerWalls) {
                sheet.dispose()
            }
        },
    }
}
