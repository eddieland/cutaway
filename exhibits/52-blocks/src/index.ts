import { pickBlock } from '@cutaway/core'
import type { BlockHit } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { createMeshPool } from './mesh-pool.ts'
import type { MeshedMessage } from './protocol.ts'
import { buildBlocksScene } from './scene.ts'
import { AIR, CHUNK, GRASS, GROUND_LEVEL, blockAt } from './technique.ts'
import { drawHiddenBlocks, screenRay } from './xray.ts'

/** The world: 8 x 2 x 8 chunks, 256 x 64 x 256 blocks, centered on the origin. */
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
    faces: number
    solid: number
    /** Cancels the job in flight for this chunk when a newer one is asked for. */
    abort: AbortController | null
    meshed: boolean
}

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const seed = ctx.seed
    const scene = buildBlocksScene(gfx)
    const cores = globalThis.navigator.hardwareConcurrency || 4
    const pool = createMeshPool(Math.max(1, Math.min(3, cores - 2)))

    // ----- Controls: the break-it switch, and what a tap does -----
    const hiding = panel.toggle({ id: 'cull', label: 'Hidden faces', value: true, primary: true, breakIt: true })
    const tool = panel.choice({
        id: 'tool',
        label: 'Tap to',
        value: 'dig',
        primary: true,
        options: [
            { value: 'dig', label: 'dig' },
            { value: 'place', label: 'place' },
        ],
    })

    // ----- The chunks, nearest the middle first -----
    const chunks: Chunk[] = []
    for (let cz = -HALF; cz < HALF; cz++) {
        for (let cx = -HALF; cx < HALF; cx++) {
            for (let cy = 0; cy < CHUNKS_UP; cy++) {
                chunks.push({ key: `${cx},${cy},${cz}`, cx, cy, cz, faces: 0, solid: 0, abort: null, meshed: false })
            }
        }
    }
    chunks.sort((a, b) => Math.hypot(a.cx + 0.5, a.cz + 0.5) - Math.hypot(b.cx + 0.5, b.cz + 0.5))
    const byKey = new Map(chunks.map((chunk) => [chunk.key, chunk]))
    /** The break-it switch only rebuilds the four columns at the middle: a phone would not survive more. */
    const inMiddle = (chunk: Chunk): boolean => chunk.cx >= -1 && chunk.cx <= 0 && chunk.cz >= -1 && chunk.cz <= 0

    /** Every dug or placed block: x, y, z, block. Later entries win. */
    const edits: number[] = []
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
                        everyFace: !hiding.value && inMiddle(chunk),
                        edits: Int32Array.from(edits),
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
    const request = (chunk: Chunk): void => {
        chunk.abort?.abort()
        chunk.abort = new AbortController()
        void mesh(chunk, chunk.abort.signal)
    }
    for (const chunk of chunks) {
        request(chunk)
    }
    hiding.onChange(() => {
        for (const chunk of chunks) {
            if (inMiddle(chunk)) {
                request(chunk)
            }
        }
    })

    /** The block at a position, with the edits laid over the terrain function. */
    const blockNow = (x: number, y: number, z: number): number => {
        for (let e = edits.length - 4; e >= 0; e -= 4) {
            if (edits[e] === x && edits[e + 1] === y && edits[e + 2] === z) {
                return edits[e + 3] ?? AIR
            }
        }
        return blockAt(seed, x, y, z)
    }
    const solidNow = (x: number, y: number, z: number): boolean => blockNow(x, y, z) !== AIR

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
    orbit.autoRotateRadPerS = 0.06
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

    // ----- HUD -----
    const facesHud = hud.headline('faces drawn')
    const blocksHud = hud.counter('blocks', 'solid blocks')
    const chunksHud = hud.counter('chunks', 'chunks meshed')
    const meshMsHud = hud.counter('meshMs', 'last chunk, in a worker', 'ms')
    const editedHud = hud.counter('editedFaces', 'faces in the edited chunk')
    const editsHud = hud.counter('edits', 'blocks dug or placed')

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            hiding: () => hiding.value,
            edits: () => edits.length / 4,
        }),
    )

    const sight = new Float32Array(6)
    const hit: BlockHit = { x: 0, y: 0, z: 0, beforeX: 0, beforeY: 0, beforeZ: 0 }
    let editedKey = ''
    let faces = 0
    let solid = 0
    let meshedCount = 0
    /** Frames since a chunk last reached the screen. A capture waits for the HUD's text to catch up. */
    let quietFrames = 0

    /** Dig or place where a tap's line of sight first meets the terrain, and re-mesh what that touches. */
    const edit = (ndcX: number, ndcY: number): void => {
        screenRay(gfx.cameras.view, ndcX, ndcY, sight)
        const [ox = 0, oy = 0, oz = 0, dx = 0, dy = 0, dz = 0] = sight
        if (!pickBlock(ox, oy, oz, dx, dy, dz, 2500, solidNow, hit)) {
            return
        }
        const placing = tool.value === 'place'
        const x = placing ? hit.beforeX : hit.x
        const y = placing ? hit.beforeY : hit.y
        const z = placing ? hit.beforeZ : hit.z
        if (y < 0 || y >= CHUNKS_UP * CHUNK) {
            return
        }
        edits.push(x, y, z, placing ? GRASS : AIR)
        // The block's own chunk, and any neighbor whose border the block sits in.
        const touched = new Set<Chunk>()
        for (let corner = 0; corner < 27; corner++) {
            const cx = Math.floor((x + (corner % 3) - 1) / CHUNK)
            const cy = Math.floor((y + (Math.floor(corner / 3) % 3) - 1) / CHUNK)
            const cz = Math.floor((z + Math.floor(corner / 9) - 1) / CHUNK)
            const chunk = byKey.get(`${cx},${cy},${cz}`)
            if (chunk !== undefined) {
                touched.add(chunk)
            }
        }
        for (const chunk of touched) {
            request(chunk)
        }
        editedKey = `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)},${Math.floor(z / CHUNK)}`
    }

    return {
        update(dtS) {
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
        },

        frame(dtS) {
            const { intents } = ctx
            const spin = orbit.autoRotateRadPerS
            orbit.autoRotateRadPerS = 0
            orbit.update(intents, dtS)
            orbit.autoRotateRadPerS = spin
            orbit.apply(cull)
            gfx.cameras.update()

            // ----- Play: a tap digs or places -----
            if (intents.tapCount > 0 && ctx.mode === 'exhibit') {
                const canvas = gfx.renderer.domElement
                edit((intents.tapX / canvas.clientWidth) * 2 - 1, 1 - (intents.tapY / canvas.clientHeight) * 2)
            }

            // ----- The technique ran in a worker. Here its results go on screen, a few a frame -----
            quietFrames = arrived.length > 0 || inFlight > 0 ? 0 : quietFrames + 1
            for (let n = 0; n < UPLOADS_PER_FRAME && arrived.length > 0; n++) {
                const meshed = arrived.shift()
                const chunk = meshed === undefined ? undefined : byKey.get(`${meshed.cx},${meshed.cy},${meshed.cz}`)
                if (meshed === undefined || chunk === undefined) {
                    continue
                }
                scene.setChunk(chunk.key, meshed)
                faces += meshed.mesh.faces - chunk.faces
                solid += meshed.solid - chunk.solid
                meshedCount += chunk.meshed ? 0 : 1
                chunk.faces = meshed.mesh.faces
                chunk.solid = meshed.solid
                chunk.meshed = true
                lastMeshMs = meshed.meshMs
            }
            facesHud.set(faces, solid * 6)
            blocksHud.set(solid)
            chunksHud.set(meshedCount)
            meshMsHud.set(lastMeshMs)
            editedHud.set(byKey.get(editedKey)?.faces ?? 0)
            editsHud.set(edits.length / 4)

            // ----- X-ray: the cut, and the blocks behind it that have no face -----
            const nx = Math.sin(orbit.yawRad)
            const nz = Math.cos(orbit.yawRad)
            scene.setCut(orbit.target.x, orbit.target.z, nx, nz)
            if (ctx.lens.mode.value !== 'off') {
                const canvas = gfx.renderer.domElement
                const ndcX = (ctx.lens.xCss / canvas.clientWidth) * 2 - 1
                const ndcY = 1 - (ctx.lens.yCss / canvas.clientHeight) * 2
                screenRay(cull, ndcX, ndcY, sight)
                drawHiddenBlocks(gfx.debugLens, sight, orbit.target.x, orbit.target.z, nx, nz, solidNow)
            }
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
    meta: catalogEntry('52-blocks'),
    shots: {
        hook: { query: '', frames: 12 },
        // The reveal: the left half of the screen cut open.
        cut: { query: 'lens=wipe&lx=0.55&cam=0_32_0_0.6_0.35_150', frames: 12 },
        // Break it: every face of every block in the four middle columns.
        broken: { query: 'cull=0', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'lens=wipe&lx=0.55', label: 'Cut open' }],
        seconds: 6,
    },
    mount,
})
