import {
    AIR,
    CHUNK,
    COLUMN_CHUNKS,
    MASONRY,
    PALETTE,
    TERRAIN_GAIN,
    blockAt,
    pickBlock,
    surfaceHeight,
} from '@cutaway/core'
import type { BlockHit } from '@cutaway/core'
import { screenRay } from '@cutaway/gfx'
import { Traveler, catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { DEMO_SAVE } from './demo-save.ts'
import { WorkerGenerator } from './generators.ts'
import { createLesson } from './lesson.ts'
import { COLUMN_M, createEditedWorld } from './scene.ts'
import type { WorldOrigin } from './scene.ts'
import {
    UPDATED_GAIN,
    WHOLE_CHUNK_BYTES,
    blockNow,
    createEditBook,
    decodeSave,
    editsFor,
    encodeSave,
    fromLink,
    setEdit,
    stillInPlace,
    toLink,
    wholeChunkBytes,
} from './technique.ts'
import type { EditBook } from './technique.ts'

const FOG_NEAR_M = 34
const FOG_FAR_M = 72
const EYE_ABOVE_GROUND_M = 8
const LOOK_AHEAD_M = [0, 5, 10] as const
/** A link whose traveler is further than this from the scene's origin is re-centered when it opens. */
const REBASE_M = 2048
/** How far a tap reaches: what SW3 was tried with on the phone. */
const DIG_REACH_M = 60
/**
 * The longest save that is written into the link. Past it the page still works and the save is still counted;
 * it is only no longer in the address bar. 2,000 characters is what links survive being pasted through.
 */
const LINK_LIMIT_CHARS = 2000
/** Dug blocks drawn as ghosts under the Lens: the nearest this many. */
const GHOSTS = 600
const GHOST_REACH_M = 70
/** The save on the HUD, byte by byte: the last rows of it. */
const STRIP_ROWS = 3
const STRIP_BYTES_PER_ROW = 10
/** A replayed save is laid at this many edits a second of simulated time. */
const REPLAY_EDITS_PER_S = 30

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const seed = ctx.seed
    const origin: WorldOrigin = { cx: 0, cz: 0 }
    ctx.bindPose(
        'at',
        2,
        () => [origin.cx, origin.cz],
        ([cx = 0, cz = 0]) => {
            origin.cx = Math.round(cx)
            origin.cz = Math.round(cz)
        },
    )

    // ----- Controls: what a tap does, the two break-it switches, and travel -----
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
    const onlyChanges = panel.toggle({ id: 'delta', label: 'Only changes', value: true, primary: true, breakIt: true })
    const updated = panel.toggle({ id: 'update', label: 'Terrain update', value: false, primary: true })
    panel.section('Travel')
    const speed = panel.slider({ id: 'v', label: 'Travel speed', min: 0, max: 40, step: 1, value: 8, unit: ' m/s' })
    // The save itself: the whole of what a link has to carry beside the seed.
    ctx.params.register({ kind: 'text', id: 'save', value: '', maxLength: LINK_LIMIT_CHARS })
    // Lay the link's save one edit at a time instead of all at once: the gallery's film uses it.
    ctx.params.register({ kind: 'bool', id: 'replay', value: false })

    // ----- The save: read from the link, and written back to it after every edit -----
    const linked = decodeSave(fromLink(ctx.params.text('save')) ?? new Uint8Array(0))
    const replaying = ctx.params.bool('replay') && linked !== null
    let book: EditBook = replaying || linked === null ? createEditBook() : linked
    let replayed = 0
    let saveBytes = encodeSave(book)
    let linkChars = 0
    let wholeBytes = 0
    let inPlace = 0
    const gainNow = (): number => (updated.value ? UPDATED_GAIN : TERRAIN_GAIN)
    const strip = hud.list('the save, byte by byte', STRIP_ROWS)
    /** After any change to the list: encode it, count it, and put it in the link if it fits. */
    const resave = (): void => {
        saveBytes = encodeSave(book)
        const text = toLink(saveBytes)
        linkChars = text.length
        wholeBytes = wholeChunkBytes(book)
        inPlace = stillInPlace(book, seed, gainNow())
        // A replay keeps the link it was opened with, so that the film can be made again from it.
        if (!replaying) {
            ctx.params.setQuiet('save', onlyChanges.value && linkChars <= LINK_LIMIT_CHARS ? text : '')
        }
        const first = Math.max(0, Math.ceil(saveBytes.length / STRIP_BYTES_PER_ROW) - STRIP_ROWS)
        let rows = 0
        for (let row = 0; row < STRIP_ROWS; row++) {
            const from = (first + row) * STRIP_BYTES_PER_ROW
            if (from >= saveBytes.length) {
                break
            }
            let line = ''
            for (let at = from; at < Math.min(saveBytes.length, from + STRIP_BYTES_PER_ROW); at++) {
                line += `${(saveBytes[at] ?? 0).toString(16).padStart(2, '0')} `
            }
            strip.set(row, line, '')
            rows += 1
        }
        strip.setCount(rows, first * STRIP_BYTES_PER_ROW)
    }

    // ----- The world: E3.6's pipeline. Built again when the terrain's constant changes -----
    const cores = globalThis.navigator.hardwareConcurrency || 4
    const workers = new WorkerGenerator(seed, Math.max(1, Math.min(3, cores - 2)), (cx, cz) => ({
        gain: gainNow(),
        edits: editsFor(book, cx, cz),
    }))
    let world = createEditedWorld(ctx, origin, workers)
    let builtForGain = gainNow()
    await world.meshes.warm([world.material], gfx.scene, gfx.cameras.cull)

    // ----- Camera: E3.6's traveler -----
    const traveler = new Traveler(ctx, 16, 16, -0.6)
    const walk = traveler.walk
    if (Math.abs(walk.x) > REBASE_M || Math.abs(walk.z) > REBASE_M) {
        const shiftCx = Math.round(walk.x / COLUMN_M)
        const shiftCz = Math.round(walk.z / COLUMN_M)
        origin.cx += shiftCx
        origin.cz += shiftCz
        walk.x -= shiftCx * COLUMN_M
        walk.z -= shiftCz * COLUMN_M
    }
    const offX = (): number => origin.cx * CHUNK
    const offZ = (): number => origin.cz * CHUNK
    // The eye rides over the ground the function makes now, not over what is built on it.
    const groundAt = (x: number, z: number): number =>
        surfaceHeight(seed, Math.floor(x) + offX(), Math.floor(z) + offZ(), gainNow())
    const groundAhead = (): number => {
        let highest = 0
        for (const aheadM of LOOK_AHEAD_M) {
            highest = Math.max(highest, groundAt(walk.x + traveler.dirX * aheadM, walk.z + traveler.dirZ * aheadM))
        }
        return highest
    }
    let eyeY = groundAhead() + EYE_ABOVE_GROUND_M
    const cull = gfx.cameras.cull
    cull.far = 160
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = FOG_NEAR_M
    gfx.view.fogFarM = FOG_FAR_M

    // ----- HUD -----
    const saveHud = hud.headline('bytes in the save')
    const editsHud = hud.counter('edits', 'blocks changed')
    const linkHud = hud.counter('linkChars', 'characters of link')
    const fitsHud = hud.counter('fits', 'fits in a link (1 yes, 0 no)')
    const inPlaceHud = hud.counter('inPlace', 'edits still in place, %')
    const touchedHud = hud.counter('touched', 'chunks touched')
    const remeshHud = hud.counter('remeshMs', 'last chunk remade, ms')
    resave()

    ctx.lesson.setSteps(
        createLesson({
            edits: () => book.count,
            lensOn: () => ctx.lens.mode.value !== 'off',
            onlyChanges: () => onlyChanges.value,
            updated: () => updated.value,
        }),
    )

    /** Change one block of the world (world blocks), and have every chunk that shows it made again. */
    const change = (x: number, y: number, z: number, block: number): void => {
        // What the save is measured against is the function the save was made with, not the updated one.
        if (!setEdit(book, x, y, z, block, blockAt(seed, x, y, z))) {
            return
        }
        const cx = Math.floor(x / CHUNK)
        const cz = Math.floor(z / CHUNK)
        const inX = x - cx * CHUNK
        const inZ = z - cz * CHUNK
        world.refresh(cx - origin.cx, cz - origin.cz)
        // A block at a chunk's edge is in the border of the chunk next door, whose faces it hides or uncovers.
        if (inX === 0 || inX === CHUNK - 1) {
            world.refresh(cx - origin.cx + (inX === 0 ? -1 : 1), cz - origin.cz)
        }
        if (inZ === 0 || inZ === CHUNK - 1) {
            world.refresh(cx - origin.cx, cz - origin.cz + (inZ === 0 ? -1 : 1))
        }
    }
    panel.button('Clear edits', () => {
        // Every chunk an edit is in has to be made again without it: simplest is the whole world.
        book = createEditBook()
        builtForGain = Number.NaN
        resave()
    })
    onlyChanges.onChange(resave)
    updated.onChange(resave)

    const sight = new Float32Array(6)
    const hit: BlockHit = { x: 0, y: 0, z: 0, beforeX: 0, beforeY: 0, beforeZ: 0 }
    const solidNow = (x: number, y: number, z: number): boolean =>
        blockNow(book, seed, x + offX(), y, z + offZ(), gainNow()) !== AIR
    let pendingS = 0
    let replayS = 0
    let frames = 0
    let settledFrames = 0

    return {
        update(dtS) {
            traveler.step(dtS, speed.value)
            pendingS += dtS
            replayS += dtS
            // The film: the link's save, laid an edit at a time.
            if (replaying && replayed < Math.min(linked.count, Math.floor(replayS * REPLAY_EDITS_PER_S))) {
                const [x = 0, y = 0, z = 0, block = 0] = linked.data.subarray(replayed * 4, replayed * 4 + 4)
                change(x, y, z, block)
                replayed += 1
                resave()
            }
        },

        frame(dtS) {
            frames += 1
            // The terrain update: the function changed, so the whole world is made again. The edits are not.
            if (builtForGain !== gainNow()) {
                builtForGain = gainNow()
                world.dispose()
                world = createEditedWorld(ctx, origin, workers)
                settledFrames = 0
            }
            const { streamer } = world

            // ----- Camera -----
            const wantedY = groundAhead() + EYE_ABOVE_GROUND_M
            eyeY = ctx.mode === 'shot' ? wantedY : eyeY + (wantedY - eyeY) * Math.min(1, dtS * 4)
            walk.eyeHeightM = eyeY
            traveler.frame(true)
            gfx.cameras.update()

            // ----- A tap digs or places. One thumb takes turns (spike SW3): steer, let go, tap -----
            const { intents } = ctx
            if (intents.tapCount > 0 && ctx.mode === 'exhibit') {
                // The first tap also takes the world off autopilot, so that the next lands where it is aimed.
                traveler.autopilot = false
                const canvas = gfx.renderer.domElement
                const ndcX = (intents.tapX / canvas.clientWidth) * 2 - 1
                const ndcY = 1 - (intents.tapY / canvas.clientHeight) * 2
                screenRay(gfx.cameras.view, ndcX, ndcY, sight)
                const [ox = 0, oy = 0, oz = 0, dx = 0, dy = 0, dz = 0] = sight
                if (pickBlock(ox, oy, oz, dx, dy, dz, DIG_REACH_M, solidNow, hit)) {
                    const placing = tool.value === 'place'
                    const y = placing ? hit.beforeY : hit.y
                    if (y >= 0 && y < COLUMN_CHUNKS * CHUNK) {
                        const x = (placing ? hit.beforeX : hit.x) + offX()
                        const z = (placing ? hit.beforeZ : hit.z) + offZ()
                        change(x, y, z, placing ? MASONRY : AIR)
                        resave()
                    }
                }
            }

            // ----- E3.3's streamer and E3.6's generator, with the edits laid over each chunk in the worker -----
            const { faceX, faceZ, dirX, dirZ, speedMPerS } = traveler
            streamer.tick(pendingS, walk.x, walk.z, dirX, dirZ, speedMPerS)
            pendingS = 0
            const remeshing = world.swap()
            world.cull(walk.x, walk.z, faceX, faceZ, FOG_FAR_M)

            // ----- The Lens: what is stored. Placed blocks are lit by the material; dug ones are drawn here -----
            if (ctx.lens.mode.value !== 'off') {
                let ghosts = 0
                for (let e = 0; e < book.count * 4 && ghosts < GHOSTS; e += 4) {
                    if (book.data[e + 3] !== AIR) {
                        continue
                    }
                    const x = (book.data[e] ?? 0) - offX()
                    const y = book.data[e + 1] ?? 0
                    const z = (book.data[e + 2] ?? 0) - offZ()
                    if (Math.abs(x - walk.x) > GHOST_REACH_M || Math.abs(z - walk.z) > GHOST_REACH_M) {
                        continue
                    }
                    // A block that is not there, as E6.3's Lens draws a face that is not there: a blue wire ghost.
                    gfx.debugLens.box(x, y, z, x + 1, y + 1, z + 1, PALETTE.faceHidden.hex)
                    ghosts += 1
                }
            }

            // ----- HUD -----
            const fitting = onlyChanges.value && linkChars <= LINK_LIMIT_CHARS
            saveHud.set(onlyChanges.value ? saveBytes.length : wholeBytes)
            editsHud.set(book.count)
            linkHud.set(onlyChanges.value ? linkChars : Math.ceil((wholeBytes * 4) / 3))
            fitsHud.set(fitting ? 1 : 0)
            inPlaceHud.set(book.count === 0 ? 100 : Math.round((inPlace / book.count) * 100))
            touchedHud.set(wholeBytes / WHOLE_CHUNK_BYTES)
            remeshHud.set(workers.stats.lastGenerateMs)
            const busy =
                streamer.queueLength + streamer.fetchingCount + streamer.decodingCount + streamer.uploadingCount
            const replayDone = !replaying || replayed >= linked.count
            settledFrames =
                busy === 0 && remeshing === 0 && replayDone && streamer.liveCount > 0 ? settledFrames + 1 : 0
        },

        shotReady() {
            return settledFrames >= 12 && frames > 0
        },

        dispose() {
            world.dispose()
            workers.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('only-what-changed'),
    shots: {
        // The hook: a world opened from a link. The tower and the trench are 147 edits, 446 bytes.
        hook: { query: `save=${DEMO_SAVE}`, frames: 12 },
        // The reveal: the Lens darkens what the function made. Placed blocks stay lit; dug ones are wire ghosts.
        lens: { query: `lens=full&save=${DEMO_SAVE}`, frames: 12 },
        // Break it: every touched chunk stored entire.
        whole: { query: `delta=0&save=${DEMO_SAVE}`, frames: 12 },
        // The second switch: the generator's constant moved. The edits are where they were; the ground is not.
        update: { query: `update=1&save=${DEMO_SAVE}`, frames: 12 },
        // No save: the function alone, and a save of one byte.
        empty: { query: '', frames: 12 },
    },
    clip: {
        query: `lens=off&v=0&replay=1&save=${DEMO_SAVE}`,
        beats: [{ atS: 5.7, query: 'lens=full', label: 'Lens: only what is stored' }],
        seconds: 8,
    },
    mount,
})
