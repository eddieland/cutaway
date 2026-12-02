import { CHUNK, GROUND_LEVEL } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { createMeshPool } from './mesh-pool.ts'
import type { MeshedMessage } from './protocol.ts'
import { buildQuadsScene } from './scene.ts'

/** The world is E52's: 8 x 2 x 8 chunks, 256 x 64 x 256 blocks, centred on the origin. */
const CHUNKS_ACROSS = 8
const CHUNKS_UP = 2
const HALF = CHUNKS_ACROSS / 2
/** Chunk surfaces put on screen per frame, so that a burst of arrivals is spread out. */
const UPLOADS_PER_FRAME = 4

interface Chunk {
    readonly key: string
    readonly cx: number
    readonly cy: number
    readonly cz: number
    quads: number
    faces: number
    tJunctions: number
    /** Cancels the job in flight for this chunk when a newer one is asked for. */
    abort: AbortController | null
    meshed: boolean
}

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const seed = ctx.seed
    const scene = buildQuadsScene(gfx)
    const cores = globalThis.navigator.hardwareConcurrency || 4
    const pool = createMeshPool(Math.max(1, Math.min(3, cores - 2)))

    // ----- Controls: the break-it switch, and the two ways to play -----
    const greedy = panel.toggle({ id: 'greedy', label: 'Greedy meshing', value: true, primary: true, breakIt: true })
    const mergeColours = panel.toggle({ id: 'merge', label: 'Merge across colours', value: false })
    const roughness = panel.slider({
        id: 'rough',
        label: 'Terrain roughness',
        min: 0.3,
        max: 0.75,
        step: 0.05,
        value: 0.5,
    })

    // ----- The chunks, nearest the middle first -----
    const chunks: Chunk[] = []
    for (let cz = -HALF; cz < HALF; cz++) {
        for (let cx = -HALF; cx < HALF; cx++) {
            for (let cy = 0; cy < CHUNKS_UP; cy++) {
                chunks.push({
                    key: `${cx},${cy},${cz}`,
                    cx,
                    cy,
                    cz,
                    quads: 0,
                    faces: 0,
                    tJunctions: 0,
                    abort: null,
                    meshed: false,
                })
            }
        }
    }
    chunks.sort((a, b) => Math.hypot(a.cx + 0.5, a.cz + 0.5) - Math.hypot(b.cx + 0.5, b.cz + 0.5))
    const byKey = new Map(chunks.map((chunk) => [chunk.key, chunk]))

    /** Finished jobs wait here; `frame` puts them on screen. A promise delivers, it does not decide. */
    const arrived: MeshedMessage[] = []
    let inFlight = 0
    let lastMeshMs = 0

    const mesh = async (chunk: Chunk, signal: AbortSignal): Promise<void> => {
        inFlight += 1
        try {
            arrived.push(
                await pool.run(
                    {
                        seed,
                        cx: chunk.cx,
                        cy: chunk.cy,
                        cz: chunk.cz,
                        greedy: greedy.value,
                        mergeColours: mergeColours.value,
                        gain: roughness.value,
                    },
                    signal,
                ),
            )
        } catch {
            // Superseded by a newer job for the same chunk, or the exhibit was closed.
        } finally {
            inFlight -= 1
        }
    }
    /** Every control changes every chunk: the whole world is meshed again, in the workers. */
    const remesh = (): void => {
        for (const chunk of chunks) {
            chunk.abort?.abort()
            chunk.abort = new AbortController()
            void mesh(chunk, chunk.abort.signal)
        }
    }
    remesh()
    greedy.onChange(remesh)
    mergeColours.onChange(remesh)
    roughness.onChange(remesh)

    // ----- Camera -----
    const narrow = Math.max(1, 1.2 / gfx.aspect)
    const orbit = new OrbitRig()
    orbit.target.set(0, GROUND_LEVEL, 0)
    orbit.distanceM = 400 * narrow ** 0.6
    orbit.pitchRad = 0.55
    orbit.minDistanceM = 20
    orbit.maxDistanceM = 1100
    orbit.minPitchRad = 0.15
    orbit.panEnabled = false
    // A capture holds still, so that two shots of the same world can be compared pixel for pixel.
    orbit.autoRotateRadPerS = ctx.mode === 'shot' ? 0 : 0.06
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const cull = gfx.cameras.cull
    cull.fov = 38
    cull.near = 1
    cull.far = 2400
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 1200
    gfx.view.fogFarM = 2300
    gfx.stage.islandRadiusM.value = HALF * CHUNK * 0.98

    // ----- HUD: what is drawn, beside what one quad per face would be -----
    const trianglesHud = hud.headline('triangles')
    const verticesHud = hud.counter('vertices', 'vertices')
    const plainVerticesHud = hud.counter('plainVertices', 'vertices, one quad per face')
    const quadsHud = hud.counter('quads', 'quads')
    const facesHud = hud.counter('faces', 'faces they cover')
    const junctionsHud = hud.counter('tJunctions', 'T-junctions')
    const chunksHud = hud.counter('chunks', 'chunks meshed')
    const meshMsHud = hud.counter('meshMs', 'last chunk, in a worker', 'ms')

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            greedy: () => greedy.value,
            mergeColours: () => mergeColours.value,
        }),
    )

    let quads = 0
    let faces = 0
    let tJunctions = 0
    let meshedCount = 0
    /** Frames since a chunk last reached the screen. A capture waits for the HUD's text to catch up. */
    let quietFrames = 0

    return {
        update(dtS) {
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
        },

        frame(dtS) {
            const spin = orbit.autoRotateRadPerS
            orbit.autoRotateRadPerS = 0
            orbit.update(ctx.intents, dtS)
            orbit.autoRotateRadPerS = spin
            orbit.apply(cull)
            gfx.cameras.update()

            // ----- The technique ran in a worker. Here its results go on screen, a few a frame -----
            quietFrames = arrived.length > 0 || inFlight > 0 ? 0 : quietFrames + 1
            for (let n = 0; n < UPLOADS_PER_FRAME && arrived.length > 0; n++) {
                const meshed = arrived.shift()
                const chunk = meshed === undefined ? undefined : byKey.get(`${meshed.cx},${meshed.cy},${meshed.cz}`)
                if (meshed === undefined || chunk === undefined) {
                    continue
                }
                scene.setChunk(chunk.key, meshed.mesh)
                quads += meshed.mesh.quads - chunk.quads
                faces += meshed.mesh.faces - chunk.faces
                tJunctions += meshed.mesh.tJunctions - chunk.tJunctions
                meshedCount += chunk.meshed ? 0 : 1
                chunk.quads = meshed.mesh.quads
                chunk.faces = meshed.mesh.faces
                chunk.tJunctions = meshed.mesh.tJunctions
                chunk.meshed = true
                lastMeshMs = meshed.meshMs
            }
            // Two triangles and four vertices per quad; per face, without the technique.
            trianglesHud.set(quads * 2, faces * 2)
            verticesHud.set(quads * 4)
            plainVerticesHud.set(faces * 4)
            quadsHud.set(quads)
            facesHud.set(faces)
            junctionsHud.set(tJunctions)
            chunksHud.set(meshedCount)
            meshMsHud.set(lastMeshMs)
        },

        // A capture waits for every chunk to come back from the workers and reach the screen.
        shotReady: () => quietFrames >= 12,

        dispose() {
            for (const chunk of chunks) {
                chunk.abort?.abort()
            }
            pool.dispose()
            scene.dispose()
            gfx.stage.islandRadiusM.value = 1e6
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('53-bigger-quads'),
    shots: {
        hook: { query: '', frames: 12 },
        // The hook once more, as a control: the same mesh drawn twice must give the same pixels.
        again: { query: '', frames: 12 },
        // The reveal: every quad outlined, close enough to see the rectangles.
        lens: { query: 'lens=full&cam=0_34_0_0.9_0.7_150', frames: 12 },
        // Break it: one quad per face. The picture must not change; the counters must.
        broken: { query: 'greedy=0', frames: 12 },
        brokenLens: { query: 'greedy=0&lens=full&cam=0_34_0_0.9_0.7_150', frames: 12 },
        // Play: ignore colour when merging. Fewer quads, and moss painted as grass.
        colours: { query: 'merge=1&cam=0_34_0_0.9_0.7_150', frames: 12 },
        // Play: rough ground merges badly.
        rough: { query: 'rough=0.75', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2.5, query: 'lens=full', label: 'Lens: the quads' },
            { atS: 5, query: 'greedy=0', label: 'Greedy meshing off' },
        ],
        seconds: 7,
    },
    mount,
})
