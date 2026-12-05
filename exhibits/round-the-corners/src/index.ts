import {
    HILL_CHUNKS_X,
    HILL_CHUNKS_Y,
    HILL_CHUNKS_Z,
    PADDED_BLOCKS,
    PALETTE,
    QuadList,
    copyHillChunk,
    fillHillBlocks,
    fillHillDensity,
    greedyQuads,
} from '@cutaway/core'
import { OrbitRig, screenRay } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildRock } from './scene.ts'
import {
    DEFAULT_THRESHOLD,
    SAMPLES,
    SIZE_X,
    SIZE_Y,
    SIZE_Z,
    THRESHOLD_STEPS,
    brush,
    cellVertex,
    fillField,
    pickSurface,
    sampleIndex,
} from './technique.ts'

/** The brush: how far it reaches, in blocks, and how much density a tap moves. A dragged brush moves a third. */
const BRUSH_RADIUS = 3.5
const BRUSH_AMOUNT = 0.9
/** The scale of E6.8's hill at its default: blocks across one cell of the coarsest noise. */
const NOISE_SCALE = 12
/** Blocks are counted again this long after the last stroke: E6.4's mesher over the whole hill is not free. */
const RECOUNT_AFTER_S = 0.4

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud, intents } = ctx

    // ----- Controls -----
    const slide = panel.toggle({ id: 'slide', label: 'Slide vertices', value: true, primary: true, breakIt: true })
    const dragDigs = panel.toggle({ id: 'brush', label: 'Brush', value: false, primary: true })
    const fill = panel.toggle({ id: 'fill', label: 'Fill, not dig', value: false })
    panel.section('Density')
    const threshold = panel.slider({
        id: 'thr',
        label: 'Threshold',
        min: 0,
        max: THRESHOLD_STEPS.length - 1,
        step: 1,
        value: THRESHOLD_STEPS.indexOf(DEFAULT_THRESHOLD),
        format: (at) => (THRESHOLD_STEPS[at] ?? DEFAULT_THRESHOLD).toFixed(1),
    })
    const slice = panel.slider({ id: 'slice', label: 'Lens cuts at', min: 2, max: SIZE_Z - 3, step: 1, value: 30 })
    panel.button('New hill', () => ctx.params.set('seed', ctx.params.number('seed') + 1), { primary: true })
    // For shots and the clip: a tunnel bored through the hill before the first frame, as a thumb would drag one.
    ctx.params.register({ kind: 'bool', id: 'bore', value: false })

    // ----- World -----
    const scene = buildRock(gfx)
    const density = new Float32Array(SAMPLES)
    const field = new Float32Array(SAMPLES)
    const blocks = new Uint8Array(SAMPLES)
    const chunk = new Uint8Array(PADDED_BLOCKS)
    const blockQuads = new QuadList()
    const box = new Int32Array(6)
    const sight = new Float32Array(6)
    const hit = new Float32Array(3)
    // What the density and the mesh were last built from. NaN: never.
    let builtSeed = Number.NaN
    let builtLevel = Number.NaN
    let builtSlide = true
    let blockTriangles = 0
    let recountInS = -1
    let meshMs = 0
    let chunksMeshed = 0
    let strokes = 0

    /** The same hill as blocks, through E6.4's greedy mesher: what the smooth surface is compared with. */
    const countBlockTriangles = (level: number): void => {
        fillHillBlocks(density, level, blocks)
        let quads = 0
        for (let cy = 0; cy < HILL_CHUNKS_Y; cy++) {
            for (let cz = 0; cz < HILL_CHUNKS_Z; cz++) {
                for (let cx = 0; cx < HILL_CHUNKS_X; cx++) {
                    copyHillChunk(blocks, cx, cy, cz, chunk)
                    blockQuads.clear()
                    greedyQuads(chunk, true, false, blockQuads)
                    quads += blockQuads.count
                }
            }
        }
        blockTriangles = quads * 2
    }

    /** One touch of the brush where a line of sight from the screen meets the rock. */
    const touch = (ndcX: number, ndcY: number, amount: number): void => {
        screenRay(gfx.cameras.view, ndcX, ndcY, sight)
        if (!pickSurface(field, sight, 600, hit)) {
            return
        }
        const level = THRESHOLD_STEPS[threshold.value] ?? DEFAULT_THRESHOLD
        // performance.now() here only measures, for the HUD. Nothing is scheduled from it.
        const startMs = performance.now()
        brush(density, hit[0] ?? 0, hit[1] ?? 0, hit[2] ?? 0, BRUSH_RADIUS, fill.value ? amount : -amount, box)
        fillField(density, level, field, box[0], box[1], box[2], box[3], box[4], box[5])
        chunksMeshed = scene.remesh(field, slide.value, box)
        meshMs = performance.now() - startMs
        strokes += 1
        recountInS = RECOUNT_AFTER_S
    }

    /** Recompute what the controls changed: the density for a new seed, the field and every chunk for any. */
    const refresh = (): void => {
        const seed = ctx.params.number('seed')
        const level = THRESHOLD_STEPS[threshold.value] ?? DEFAULT_THRESHOLD
        if (seed === builtSeed && level === builtLevel && slide.value === builtSlide) {
            return
        }
        if (seed !== builtSeed) {
            fillHillDensity({ seed, volumetric: true, scale: NOISE_SCALE }, density)
            if (ctx.params.bool('bore')) {
                // In at the hill's side and out at the other, a bite every two blocks.
                for (let z = 2; z < SIZE_Z - 2; z += 2) {
                    brush(density, 46, 19 + Math.sin(z * 0.2) * 2, z, BRUSH_RADIUS * 1.6, -BRUSH_AMOUNT * 3, box)
                }
            }
        }
        fillField(density, level, field)
        scene.remesh(field, slide.value, null)
        countBlockTriangles(level)
        builtSeed = seed
        builtLevel = level
        builtSlide = slide.value
    }
    refresh()

    // ----- Camera: round the diorama, from the side the Lens cuts open -----
    const orbit = new OrbitRig()
    orbit.target.set(SIZE_X / 2, SIZE_Y * 0.3, SIZE_Z / 2)
    orbit.distanceM = 135 / Math.min(1, gfx.aspect) ** 0.45
    orbit.pitchRad = 0.55
    orbit.yawRad = 0.55
    orbit.minDistanceM = 30
    orbit.maxDistanceM = 260
    orbit.autoRotateRadPerS = ctx.mode === 'shot' ? 0 : 0.06
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    gfx.view.fogNearM = 400
    gfx.view.fogFarM = 700

    // ----- HUD -----
    const verticesHud = hud.headline('vertices, one per crossed cell')
    const netHud = hud.counter('netTriangles', 'triangles, smooth')
    const blockHud = hud.counter('blockTriangles', 'as blocks (E6.4)')
    const gapHud = hud.counter('gap', 'mean gap to surface', 'blocks')
    const meshHud = hud.counter('meshMs', 'last stroke', 'ms')
    const chunksHud = hud.counter('chunksMeshed', 'chunks it meshed')

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            slid: () => slide.value,
            dug: () => strokes > 0,
        }),
    )

    const vertexA = new Float32Array(3)
    const vertexB = new Float32Array(3)
    const gap = new Float32Array(1)
    const solidAt = (x: number, y: number, z: number): boolean => (field[sampleIndex(x, y, z)] ?? 0) > 0

    /**
     * The reveal. On the cut: every cell of the layer behind it that the surface crosses, as the square of its
     * near face; its near corners, a green cross for rock and a hollow diamond for air; its one vertex, in yellow;
     * and a yellow line to the next cell's vertex wherever a quad joins the two.
     */
    const drawCells = (sliceZ: number, cameraZ: number): void => {
        const lines = gfx.debugLens
        const cz = cameraZ > sliceZ ? sliceZ - 1 : sliceZ
        const ink = PALETTE.ink.hex
        const rock = PALETTE.drawn.hex
        const mark = PALETTE.frustum.hex
        for (let cy = 0; cy < SIZE_Y - 1; cy++) {
            for (let cx = 0; cx < SIZE_X - 1; cx++) {
                if (!cellVertex(field, cx, cy, cz, slide.value, vertexA, 0, gap)) {
                    continue
                }
                for (let k = 0; k < 4; k++) {
                    // Round the near face: its four sides, and a mark at each corner.
                    const x = cx + (k === 1 || k === 2 ? 1 : 0)
                    const y = cy + (k >= 2 ? 1 : 0)
                    const nx = cx + (k === 0 || k === 1 ? 1 : 0)
                    const ny = cy + (k === 1 || k === 2 ? 1 : 0)
                    lines.line(x, y, sliceZ, nx, ny, sliceZ, ink)
                    if (solidAt(x, y, sliceZ)) {
                        lines.line(x - 0.16, y - 0.16, sliceZ, x + 0.16, y + 0.16, sliceZ, rock)
                        lines.line(x - 0.16, y + 0.16, sliceZ, x + 0.16, y - 0.16, sliceZ, rock)
                    } else {
                        lines.line(x - 0.14, y, sliceZ, x, y + 0.14, sliceZ, ink)
                        lines.line(x, y + 0.14, sliceZ, x + 0.14, y, sliceZ, ink)
                        lines.line(x + 0.14, y, sliceZ, x, y - 0.14, sliceZ, ink)
                        lines.line(x, y - 0.14, sliceZ, x - 0.14, y, sliceZ, ink)
                    }
                }
                const [ax = 0, ay = 0, az = 0] = vertexA
                lines.line(ax - 0.12, ay - 0.12, az, ax + 0.12, ay + 0.12, az, mark)
                lines.line(ax - 0.12, ay + 0.12, az, ax + 0.12, ay - 0.12, az, mark)
                // A quad joins this cell to the next along x if an edge of the face between them is crossed.
                const sideX = solidAt(cx + 1, cy, cz) !== solidAt(cx + 1, cy + 1, cz + 1)
                const sideX2 = solidAt(cx + 1, cy + 1, cz) !== solidAt(cx + 1, cy, cz + 1)
                if ((sideX || sideX2) && cellVertex(field, cx + 1, cy, cz, slide.value, vertexB, 0, gap)) {
                    lines.line(ax, ay, az, vertexB[0] ?? 0, vertexB[1] ?? 0, vertexB[2] ?? 0, mark)
                }
                const sideY = solidAt(cx, cy + 1, cz) !== solidAt(cx + 1, cy + 1, cz + 1)
                const sideY2 = solidAt(cx + 1, cy + 1, cz) !== solidAt(cx, cy + 1, cz + 1)
                if ((sideY || sideY2) && cellVertex(field, cx, cy + 1, cz, slide.value, vertexB, 0, gap)) {
                    lines.line(ax, ay, az, vertexB[0] ?? 0, vertexB[1] ?? 0, vertexB[2] ?? 0, mark)
                }
            }
        }
    }

    return {
        update() {
            // Nothing moves: the hill is a function of its seed, the controls and the brush.
        },

        frame(dtS) {
            refresh()
            // ----- Camera. With the brush on, a drag belongs to the brush and the hill holds still. -----
            const brushing = dragDigs.value && ctx.mode === 'exhibit'
            const yawRad = orbit.yawRad
            const pitchRad = orbit.pitchRad
            orbit.update(intents, dtS)
            if (brushing) {
                orbit.yawRad = yawRad
                orbit.pitchRad = pitchRad
            }
            const cull = gfx.cameras.cull
            orbit.apply(cull)
            const far = orbit.distanceM * 3 + 200
            if (cull.far !== far) {
                cull.near = Math.max(0.5, orbit.distanceM * 0.02)
                cull.far = far
                cull.updateProjectionMatrix()
            }
            gfx.cameras.update()

            // ----- Play: a tap digs; with the brush on, so does a drag -----
            if (ctx.mode === 'exhibit') {
                const canvas = gfx.renderer.domElement
                if (intents.tapCount > 0) {
                    touch(
                        (intents.tapX / canvas.clientWidth) * 2 - 1,
                        1 - (intents.tapY / canvas.clientHeight) * 2,
                        BRUSH_AMOUNT,
                    )
                } else if (brushing && (intents.lookDxPx !== 0 || intents.lookDyPx !== 0)) {
                    touch(
                        (intents.pointerX / canvas.clientWidth) * 2 - 1,
                        1 - (intents.pointerY / canvas.clientHeight) * 2,
                        BRUSH_AMOUNT / 3,
                    )
                }
            }
            if (recountInS > 0) {
                recountInS -= dtS
                if (recountInS <= 0) {
                    countBlockTriangles(THRESHOLD_STEPS[threshold.value] ?? DEFAULT_THRESHOLD)
                }
            }

            // ----- Reveal -----
            scene.cut.sliceZ.value = slice.value
            if (ctx.lens.mode.value !== 'off') {
                drawCells(slice.value, cull.position.z)
            }

            const { vertices, quads, gapSum } = scene.totals
            verticesHud.set(vertices)
            netHud.set(quads * 2)
            blockHud.set(blockTriangles)
            gapHud.set(vertices > 0 ? gapSum / vertices : 0)
            meshHud.set(meshMs)
            chunksHud.set(chunksMeshed)
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('round-the-corners'),
    shots: {
        // E6.8's hill as faceted rock: the same ledges, arch and caves, with slopes where it had steps.
        hook: { query: '', frames: 12 },
        // The Lens cuts it open: crossed cells, their corners, and one vertex in each.
        lens: { query: 'lens=full&cam=24_27_30_0.2_0.15_30', frames: 12 },
        // Break it: every vertex in the middle of its cell. The blocks again.
        broken: { query: 'slide=0', frames: 12 },
        // The blocks under the Lens: the yellow line is a staircase.
        brokenLens: { query: 'slide=0&lens=full&cam=24_27_30_0.2_0.15_30', frames: 12 },
        // Play: a tunnel dragged through the hill.
        tunnel: { query: 'bore=1&cam=32_18_32_0.12_0.22_105', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2, query: 'slide=0', label: 'Vertices at cell centers: blocks' },
            { atS: 3.6, query: 'slide=1', label: 'Slide each to the surface' },
            { atS: 5, query: 'lens=full', label: 'Lens: one vertex a crossed cell' },
        ],
        seconds: 7,
    },
    mount,
})
