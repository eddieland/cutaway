import { PALETTE, cssHex, extractPlanes, isTextureManifest, lodRampHex } from '@cutaway/core'
import { MipTextures, WalkRig, createLevelDecoder } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'
import {
    SimulatedTransport,
    TEXTURE_STATE,
    TextureStreamer,
    createFetchTransport,
    defaultTexturePolicy,
} from '@cutaway/stream'
import type { Transport } from '@cutaway/stream'

import { createLesson } from './lesson.ts'
import { buildWall } from './scene.ts'
import { BUDGET_STEPS_MB, DEFAULT_BUDGET_MB, applySettings, assess } from './technique.ts'
import { createLabelCache, drawGauges, drawOutOfMemory, drawPanelLabels } from './xray.ts'

const MB = 2 ** 20
const FOV_DEG = 55
const EYE_M = 1.8
/**
 * The walk the hook takes by itself: [time s, x, z, look x, look y], looping. Along the wall a few metres out,
 * looking ahead along it, so the photograph beside you is large and the ones further on recede; then a turn to
 * look back at the ones passed, and a step back to see the whole wall.
 */
const PATH = [
    [0, -9, 9, 14, 3.2],
    [10, 6, 5, 22, 3.2],
    [24, 36, 5, 52, 3.2],
    [32, 54, 8, 34, 3.2],
    [42, 30, 18, 20, 3.4],
    [52, -9, 9, 14, 3.2],
] as const
const PATH_S = PATH.at(-1)?.[0] ?? 44

/** Where the walk is at `timeS`: position and look target, eased between the keys. */
function pathAt(timeS: number, out: Float64Array): void {
    const s = ((timeS % PATH_S) + PATH_S) % PATH_S
    let k = 0
    while (k < PATH.length - 2 && s >= (PATH[k + 1]?.[0] ?? 0)) {
        k++
    }
    const a = PATH[k] ?? PATH[0]
    const b = PATH[k + 1] ?? PATH[0]
    const u = Math.min(1, Math.max(0, (s - a[0]) / Math.max(1e-6, b[0] - a[0])))
    const e = u * u * (3 - 2 * u)
    for (let i = 1; i < 5; i++) {
        out[i - 1] = (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * e
    }
}

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const response = await fetch(`${ctx.assetsUrl}textures.json`, { signal: ctx.signal })
    const manifest: unknown = response.ok ? await response.json() : null
    if (!isTextureManifest(manifest)) {
        throw new Error('Texture manifest missing. Run `npm run bake`.')
    }
    const files = manifest.textures.map((texture) => texture.file)
    const count = files.length
    const texels = manifest.textures[0]?.width ?? 2048
    const levelCount = Math.floor(Math.log2(texels)) + 1

    // ----- Controls -----
    const streaming = panel.toggle({ id: 'stream', label: 'Streaming', value: true, primary: true, breakIt: true })
    panel.section('Memory')
    const budget = panel.slider({
        id: 'mem',
        label: 'Memory budget',
        min: 0,
        max: BUDGET_STEPS_MB.length - 1,
        step: 1,
        value: BUDGET_STEPS_MB.indexOf(DEFAULT_BUDGET_MB),
        format: (at) => `${BUDGET_STEPS_MB[at] ?? DEFAULT_BUDGET_MB} MB`,
    })
    panel.section('Network (simulated)')
    const net = panel.choice({
        id: 'net',
        label: 'Network',
        value: ctx.mode === 'shot' ? 'instant' : '4g',
        options: [
            { value: 'instant', label: 'instant' },
            { value: '4g', label: '4G' },
            { value: '3g', label: '3G' },
        ],
    })
    ctx.params.register({ kind: 'bool', id: 'fly', value: ctx.mode !== 'shot' })
    ctx.params.register({ kind: 'number', id: 'at', value: 0, min: 0, max: PATH_S, step: 0.5 })
    const budgetMb = (): number => BUDGET_STEPS_MB[budget.value] ?? DEFAULT_BUDGET_MB

    // ----- The network: the real files, through a simulated link unless "instant" -----
    let rangeIgnored = 0
    const direct = createFetchTransport(`${ctx.assetsUrl}${manifest.dir}`, () => {
        rangeIgnored += 1
    })
    const network = new SimulatedTransport({
        source: (url, range, signal) => direct.fetch(url, range, signal),
        sizeOf: (url) => manifest.textures.find((texture) => texture.file === url)?.bytes ?? 0,
        rng: ctx.rng.fork('network'),
    })
    const transport: Transport = {
        fetch: (url, range, signal) =>
            net.value === 'instant' ? direct.fetch(url, range, signal) : network.fetch(url, range, signal),
    }
    const decoder = createLevelDecoder(2)
    const policy = defaultTexturePolicy()
    const newStreamer = (): TextureStreamer =>
        new TextureStreamer({
            files,
            fileBytes: manifest.textures.map((texture) => texture.bytes),
            transport,
            decode: decoder.decode,
            policy,
        })
    let streamer = newStreamer()

    // ----- World -----
    // The textures call back into the wall, which is built with their placeholder: a holder breaks the circle.
    const holder: { wall: ReturnType<typeof buildWall> | null } = { wall: null }
    const mips = new MipTextures(count, [64, 66, 72], (slot, texture) => {
        holder.wall?.setTexture(slot, texture, texture === mips.placeholder ? 99 : (streamer.finest[slot] ?? 99))
    })
    const wall = buildWall(gfx.scene, gfx.stage, count, mips.placeholder, texels)
    holder.wall = wall
    gfx.view.fogNearM = 60
    gfx.view.fogFarM = 140

    // ----- Camera: a walk along the wall, by itself until you take over -----
    const walk = new WalkRig()
    walk.eyeHeightM = EYE_M
    walk.speedMPerS = 4
    walk.limitX = 200
    walk.limitZ = 200
    const pose = new Float64Array(4)
    let autopilot = ctx.params.bool('fly')
    const pathStartS = -ctx.params.number('at')
    const placeOnPath = (timeS: number): void => {
        pathAt(timeS, pose)
        const [x = 0, z = 0, lookX = 0, lookY = 0] = pose
        walk.x = x
        walk.z = z
        walk.yawRad = Math.atan2(-(lookX - x), -(0 - z))
        walk.pitchRad = Math.atan2(lookY - EYE_M, Math.hypot(lookX - x, z))
    }
    placeOnPath(-pathStartS)
    ctx.bindPose(
        'cam',
        4,
        () => walk.getPose(),
        (value) => {
            walk.setPose(value)
            autopilot = false
        },
    )
    ctx.useStick()
    const cull = gfx.cameras.cull
    cull.fov = FOV_DEG
    cull.near = 0.1
    cull.far = 300
    cull.updateProjectionMatrix()

    // ----- HUD -----
    const memoryHud = hud.headline('texture memory, MB')
    const requestsHud = hud.counter('requests', 'range requests')
    const wireHud = hud.counter('wireMb', 'downloaded, MB')
    const softerHud = hud.counter('softer', 'softer than wanted')
    const evictedHud = hud.counter('evicted', 'levels dropped')
    const ignoredHud = hud.counter('rangeIgnored', 'ranges ignored')
    const oomHud = hud.counter('outOfMemory', 'out of memory')
    const listHud = hud.list('each photograph', count)
    const names = manifest.textures.map((texture) => texture.name.replaceAll('_', ' ').slice(0, 18))
    const waitingCss = cssHex(PALETTE.chunkQueued.hex)

    ctx.lesson.setSteps(
        createLesson({
            sharpest: () => {
                let best = levelCount
                for (let t = 0; t < count; t++) {
                    const finest = streamer.finest[t] ?? -1
                    if (finest >= 0) {
                        best = Math.min(best, finest)
                    }
                }
                return best
            },
            lensOn: () => ctx.lens.mode.value !== 'off',
            budgetMb,
            streaming: () => streaming.value,
        }),
    )

    let wasStreaming = streaming.value
    const planes = new Float32Array(24)
    const labels = createLabelCache(count)
    let frames = 0
    let settledFrames = 0

    return {
        update(dtS) {
            // The simulated link runs on the simulation clock: pause, and every level hangs in the air.
            network.advance(dtS)
        },

        frame(dtS) {
            const { intents } = ctx
            frames += 1

            // ----- Break it: a loader that does not stream starts from nothing -----
            if (streaming.value !== wasStreaming) {
                wasStreaming = streaming.value
                streamer.dispose()
                streamer = newStreamer()
                mips.reset()
                rangeIgnored = 0
            }
            applySettings(policy, streaming.value, budgetMb())

            // ----- Camera -----
            const steering = intents.moveX !== 0 || intents.moveY !== 0 || intents.lookDxPx !== 0
            if (ctx.mode !== 'hero' && steering) {
                autopilot = false
            }
            if (autopilot) {
                placeOnPath(ctx.clock.timeS - pathStartS)
            } else {
                walk.update(intents.moveX, intents.moveY, intents.lookDxPx, intents.lookDyPx, dtS)
            }
            walk.apply(cull)
            gfx.cameras.update()

            // ----- The technique: how sharp each photograph needs to be, then one tick of the streamer -----
            extractPlanes(gfx.cameras.cullViewProjection.elements, gfx.clipZeroToOne, planes)
            const { x, y, z } = cull.position
            const heightPx = gfx.heightPx * gfx.renderer.getPixelRatio()
            assess(
                { x, y, z, planes, heightPx, fovRad: (cull.fov * Math.PI) / 180 },
                texels,
                levelCount,
                streamer.wanted,
                streamer.priority,
            )
            if (!streaming.value) {
                // A loader that does not stream wants every level of everything.
                streamer.wanted.fill(0)
            }
            streamer.tick()
            const rebuilt = mips.sync(streamer, 1)

            // ----- X-ray: the memory bar is part of the world; labels under the Lens -----
            drawGauges(gfx.debug, streamer)
            if (ctx.lens.mode.value !== 'off') {
                drawPanelLabels(gfx.debugLens, streamer, labels)
            }
            if (streamer.outOfMemory) {
                drawOutOfMemory(gfx.debug, streamer)
            }

            // ----- HUD -----
            // The budget stays on show with streaming off, so the headline can be seen passing it.
            memoryHud.set(streamer.heldBytes / MB, budgetMb())
            requestsHud.set(streamer.stats.requests)
            wireHud.set(streamer.stats.wireBytes / MB)
            let softer = 0
            for (let t = 0; t < count; t++) {
                softer += streamer.starved(t) && streamer.state[t] === TEXTURE_STATE.idle ? 1 : 0
            }
            softerHud.set(softer)
            evictedHud.set(streamer.stats.evicted)
            ignoredHud.set(rangeIgnored)
            oomHud.set(streamer.outOfMemory ? 1 : 0)
            if (rebuilt > 0 || frames % 10 === 1) {
                for (let t = 0; t < count; t++) {
                    const finest = streamer.finest[t] ?? -1
                    const held = finest >= 0 && finest < levelCount
                    const width = held ? texels >> finest : 0
                    const mb = held ? (streamer.bytesFrom(t, finest) / MB).toFixed(1) : ''
                    const text = held ? `${String(width).padStart(4)} px ${mb.padStart(5)} MB` : '  waiting'
                    listHud.set(
                        t,
                        `${(names[t] ?? '').padEnd(18)} ${text}`,
                        held ? cssHex(lodRampHex(finest)) : waitingCss,
                    )
                }
                listHud.setCount(count)
            }

            // Quiet: nothing in flight, nothing to upload, and no texture asking for a level it could get.
            let busy = streamer.inFlight
            for (let t = 0; t < count; t++) {
                busy += streamer.dirty[t] ?? 0
                busy += streamer.state[t] === TEXTURE_STATE.idle || streamer.state[t] === TEXTURE_STATE.failed ? 0 : 1
            }
            settledFrames = busy === 0 && frames > 4 ? settledFrames + 1 : 0
        },

        shotReady() {
            return settledFrames >= 3
        },

        dispose() {
            streamer.dispose()
            decoder.dispose()
            mips.dispose()
            wall.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('11-sharpen-on-approach'),
    shots: {
        // Walking along the wall, every level wanted in: the photograph beside you sharp, the far ones soft.
        hook: { query: 'at=12', frames: 12 },
        // The same view with the Lens wiped across: the heat ramp of levels, labels over each photograph.
        lens: { query: 'at=12&lens=wipe&lx=0.6', frames: 12 },
        // Where the walk starts, off the end of the wall: memory is a sliver of the budget.
        far: { query: 'at=0', frames: 12 },
        // A small budget: the near photograph keeps its detail, the rest give it up.
        tight: { query: 'at=12&mem=0&lens=wipe&lx=0.6', frames: 12 },
        // Break it: whole files, no budget, and the simulated out-of-memory.
        broken: { query: 'at=12&stream=0', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'lens=wipe&lx=0.6', label: 'Lens: mip levels' }],
        seconds: 7,
    },
    mount,
})
