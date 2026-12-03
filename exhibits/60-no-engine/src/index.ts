import { Matrix4, Vector2 } from 'three'
import type { RenderTarget } from 'three'

import { TOWN_KINDS, extractPlanes, normalizePlanes } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance, ShotPicture } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { RawTown } from './raw.ts'
import { FRAME_FLOATS } from './raw.wgsl.ts'
import { GROUND_ALBEDO, buildTwoTowns, gpuTextureOf, isGpuDevice } from './scene.ts'
import { INDIRECT_U32S, cullTown, planDraws, totalCommands, writeIndirect } from './technique.ts'
import type { DrawPlan } from './technique.ts'

/** Objects in the town: E02's, at the size its gallery card runs. Every one is drawn twice. */
const TOWN_OBJECTS = 20_000
/** Frames between counts of three's commands, and between refreshes of the HUD's list. */
const CENSUS_EVERY = 30
/** Two pixels are called different when any channel is further apart than this, of 255. */
const DIFFER_LEVELS = 3
/** Rows in the HUD's list of what the raw side made. */
const LIST_ROWS = 12

/** The calls three makes on the device that count as commands, by the object they are made on. */
const COMMANDS: readonly (readonly [string, readonly string[]])[] = [
    [
        'GPURenderPassEncoder',
        [
            'setPipeline',
            'setBindGroup',
            'setVertexBuffer',
            'setIndexBuffer',
            'setViewport',
            'setScissorRect',
            'draw',
            'drawIndexed',
            'drawIndirect',
            'drawIndexedIndirect',
            'executeBundles',
        ],
    ],
    ['GPUCommandEncoder', ['beginRenderPass']],
    ['GPUQueue', ['writeBuffer', 'writeTexture', 'submit']],
]

/** Stand in front of one method and count its calls. Returns how to step away again. */
function tap(prototype: object, name: string, tally: { calls: number }): () => void {
    const original: unknown = Reflect.get(prototype, name)
    if (typeof original !== 'function') {
        return () => {}
    }
    Reflect.set(prototype, name, function counted(this: unknown, ...args: unknown[]): unknown {
        tally.calls += 1
        const result: unknown = Reflect.apply(original, this, args)
        return result
    })
    return () => {
        Reflect.set(prototype, name, original)
    }
}

/**
 * Count every command three sends while `during` runs, by standing in front of the device's methods for that
 * long. Only done once in a while: the stand-ins cost a little, and three's frame does not change between counts.
 */
function countThreeCommands(during: () => void): number {
    const tally = { calls: 0 }
    const restore: (() => void)[] = []
    for (const [owner, names] of COMMANDS) {
        const constructor: unknown = Reflect.get(globalThis, owner)
        const prototype: unknown = typeof constructor === 'function' ? constructor.prototype : null
        if (typeof prototype === 'object' && prototype !== null) {
            for (const name of names) {
                restore.push(tap(prototype, name, tally))
            }
        }
    }
    try {
        during()
    } finally {
        for (const undo of restore) {
            undo()
        }
    }
    return tally.calls
}

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const { renderer, stage, passes } = gfx
    const still = ctx.mode === 'shot'
    const device: unknown = 'device' in renderer.backend ? renderer.backend.device : null
    if (!isGpuDevice(device)) {
        throw new Error('E60 draws with WebGPU itself, and this renderer has no WebGPU device.')
    }

    // ----- Controls -----
    const reuse = panel.toggle({ id: 'reuse', label: 'Reuse', value: true, primary: true, breakIt: true })
    const bundle = panel.toggle({ id: 'bundle', label: 'Bundle', value: false, primary: true })
    const perDraw = panel.choice({
        id: 'per',
        label: 'Objects per draw',
        value: 'all',
        options: [
            { value: 'all', label: 'all' },
            { value: '256', label: '256' },
            { value: '32', label: '32' },
            { value: '4', label: '4' },
        ],
    })
    const split = panel.slider({ id: 'split', label: 'three | raw', min: 0, max: 1, step: 0.01, value: 0.5 })
    ctx.params.register({ kind: 'bool', id: 'check', value: false })
    const checking = still || ctx.params.bool('check')

    // ----- The town, twice -----
    const towns = buildTwoTowns(gfx, ctx.seed, TOWN_OBJECTS)
    const { town, bounds, instances } = towns
    stage.islandRadiusM.value = towns.radiusM * 1.02
    gfx.view.fogNearM = 55
    gfx.view.fogFarM = 125
    renderer.initTexture(gfx.artKit.texture)
    renderer.initRenderTarget(towns.byRaw)
    const palette = gpuTextureOf(renderer, gfx.artKit.texture)
    const firstTarget = gpuTextureOf(renderer, towns.byRaw.texture)
    if (palette === null || firstTarget === null) {
        throw new Error('E60 could not find the GPU textures three made.')
    }
    const raw = new RawTown({
        device,
        table: gfx.artKit.table,
        instances: towns.data.subarray(0, town.count * 8),
        palette,
        format: firstTarget.format,
    })

    // Which entry of the kit's mesh table each kind of object is, for the indirect draws.
    const { table, names } = gfx.artKit
    const indexCount = new Uint32Array(TOWN_KINDS.length)
    const firstIndex = new Uint32Array(TOWN_KINDS.length)
    const baseVertex = new Uint32Array(TOWN_KINDS.length)
    TOWN_KINDS.forEach((name, kind) => {
        const m = names.indexOf(name)
        indexCount[kind] = table.indexCount[m] ?? 0
        firstIndex[kind] = table.indexStart[m] ?? 0
        baseVertex[kind] = table.vertexStart[m] ?? 0
    })

    let plan: DrawPlan = planDraws(town.kindStart, Infinity)
    let planned = ''
    let indirect = new Uint32Array(INDIRECT_U32S)
    const visible = new Uint32Array(TOWN_KINDS.length)
    const planes = new Float32Array(24)
    const uniforms = new Float32Array(FRAME_FLOATS)
    const viewProjection = new Matrix4()
    const size = new Vector2()

    // ----- Camera -----
    const orbit = new OrbitRig()
    orbit.target.set(0, 0, 0)
    orbit.distanceM = 46 / Math.min(1, gfx.aspect) ** 0.6
    orbit.pitchRad = 0.5
    orbit.minDistanceM = 8
    orbit.maxDistanceM = 120
    orbit.autoRotateRadPerS = still ? 0 : 0.06
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const camera = gfx.cameras.cull
    camera.fov = 50
    camera.near = 0.5
    camera.far = 200
    camera.updateProjectionMatrix()

    // ----- HUD -----
    const headline = hud.headline('commands a frame, raw')
    const threeHud = hud.counter('threeCommands', 'commands a frame, three')
    const drawsHud = hud.counter('rawDraws', 'draws, raw')
    const bundledHud = hud.counter('bundled', 'commands in the bundle')
    const createdHud = hud.counter('created', 'GPU objects created this frame')
    const encodeHud = hud.counter('encodeMs', 'raw: script', 'ms')
    const rawGpuHud = hud.counter('rawGpuMs', 'raw: GPU', 'ms')
    const threeMsHud = hud.counter('threeMs', `three: ${passes.ledger.source === 'gpu' ? 'GPU' : 'script'}`, 'ms')
    const differHud = checking ? hud.counter('differ', 'pixels the two disagree on') : null
    const list = hud.list('What the raw side made · uses a frame', LIST_ROWS)

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            pieces: () => perDraw.value !== 'all',
            bundled: () => bundle.value,
            reuse: () => reuse.value,
        }),
    )

    // ----- The check: read both pictures back and count the pixels that differ -----
    let reading = false
    let checks = 0
    const read = async (target: RenderTarget): Promise<Uint8Array> => {
        const pixels = await renderer.readRenderTargetPixelsAsync(target, 0, 0, target.width, target.height)
        return pixels instanceof Uint8Array ? pixels : new Uint8Array(pixels.buffer)
    }
    const compare = async (): Promise<void> => {
        reading = true
        const [a, b] = await Promise.all([read(towns.byThree), read(towns.byRaw)])
        reading = false
        if (ctx.signal.aborted) {
            return
        }
        let differ = 0
        for (let i = 0; i < a.length; i += 4) {
            const apart = Math.max(
                Math.abs((a[i] ?? 0) - (b[i] ?? 0)),
                Math.abs((a[i + 1] ?? 0) - (b[i + 1] ?? 0)),
                Math.abs((a[i + 2] ?? 0) - (b[i + 2] ?? 0)),
            )
            differ += apart > DIFFER_LEVELS ? 1 : 0
        }
        differHud?.set(differ)
        checks += 1
    }

    let frames = 0
    let encodeMsSmoothed = 0
    let threeCommands = 0
    const drawThree = (): void => {
        renderer.render(towns.threeScene, camera)
    }

    return {
        update(dtS) {
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
        },

        frame(dtS) {
            // ----- Camera -----
            const spin = orbit.autoRotateRadPerS
            orbit.autoRotateRadPerS = 0
            orbit.update(ctx.intents, dtS)
            orbit.autoRotateRadPerS = spin
            orbit.apply(camera)
            gfx.cameras.update()
            viewProjection.copy(gfx.cameras.cullViewProjection)

            // ----- The plan changes only when the Play control does -----
            if (perDraw.value !== planned) {
                planned = perDraw.value
                plan = planDraws(town.kindStart, planned === 'all' ? Infinity : Number(planned))
                indirect = new Uint32Array(Math.max(1, plan.count) * INDIRECT_U32S)
                raw.setPlan(plan)
            }

            // ----- One cull, for both sides: the slot list says who is in view -----
            extractPlanes(viewProjection.elements, gfx.clipZeroToOne, planes)
            normalizePlanes(planes)
            cullTown(planes, bounds.center, bounds.radius, town.kindStart, instances.slots, visible)
            for (let kind = 0; kind < visible.length; kind++) {
                instances.setDrawn(kind, town.kindStart[kind] ?? 0, visible[kind] ?? 0)
            }
            instances.commit()
            const busy = writeIndirect(plan, visible, town.kindStart, indexCount, firstIndex, baseVertex, indirect)

            // ----- Both pictures are the size of the screen -----
            renderer.getDrawingBufferSize(size)
            if (towns.fit(Math.max(1, size.x), Math.max(1, size.y))) {
                renderer.initRenderTarget(towns.byRaw)
            }
            towns.splitPx.value = split.value * size.x
            // Kit sets the fog for its own render, which comes after this; the town is drawn here.
            stage.fogNearM.value = gfx.view.fogNearM
            stage.fogFarM.value = gfx.view.fogFarM

            // ----- Left: three draws the town -----
            const previous = renderer.getRenderTarget()
            passes.begin('three')
            renderer.setRenderTarget(towns.byThree)
            if (frames % CENSUS_EVERY === 0) {
                threeCommands = countThreeCommands(drawThree)
            } else {
                drawThree()
            }
            passes.end()
            renderer.setRenderTarget(previous)

            // ----- Right: the same town, with no engine -----
            const { elements } = viewProjection
            uniforms.set(elements, 0)
            uniforms.set([camera.position.x, camera.position.y, camera.position.z, stage.timeS.value], 16)
            uniforms.set([stage.fogNearM.value, stage.fogFarM.value, stage.islandRadiusM.value, 0], 20)
            stage.keyDirection.value.toArray(uniforms, 24)
            stage.keyColor.value.toArray(uniforms, 28)
            stage.skyColor.value.toArray(uniforms, 32)
            stage.groundColor.value.toArray(uniforms, 36)
            stage.stageColor.value.toArray(uniforms, 40)
            stage.lensCircle.value.toArray(uniforms, 44)
            stage.lensMode.value.toArray(uniforms, 48)
            uniforms.set(GROUND_ALBEDO, 52)
            uniforms[55] = towns.groundHalfM
            const target = gpuTextureOf(renderer, towns.byRaw.texture)
            if (target !== null) {
                passes.begin('raw')
                raw.frame(target, uniforms, instances.slots, town.count, indirect, bundle.value, reuse.value)
                passes.end()
            }
            gfx.view.passLabel = 'side by side'

            // ----- HUD -----
            encodeMsSmoothed = encodeMsSmoothed * 0.9 + raw.encodeMs * 0.1
            headline.set(totalCommands(raw.commands))
            threeHud.set(threeCommands)
            drawsHud.set(bundle.value ? plan.count + 1 : raw.commands.draw)
            bundledHud.set(bundle.value ? raw.bundledCommands : 0)
            createdHud.set(raw.created)
            encodeHud.set(encodeMsSmoothed)
            rawGpuHud.set(Math.max(0, raw.gpuMs))
            threeMsHud.set(passes.ledger.ms('three'))
            if (frames % CENSUS_EVERY === 0) {
                // Under the Lens: every pipeline, bind group and buffer by its label, and what used it this frame.
                const shown = ctx.lens.mode.value === 'off' ? 0 : Math.min(LIST_ROWS, raw.resources.length)
                for (let row = 0; row < shown; row++) {
                    const resource = raw.resources[row]
                    if (resource !== undefined) {
                        list.set(row, `${resource.type} "${resource.label}" · ${resource.uses}`, '#8fd3ff')
                    }
                }
                list.setCount(shown, ctx.lens.mode.value === 'off' ? 0 : raw.resources.length - shown)
            }
            // A shot compares once, when both towns have been drawn: the device pass measures the frames after it,
            // and a read-back in every fourth of them would be measured too. `?check=1` keeps comparing.
            const due = still ? checks === 0 && frames >= 2 : frames % 4 === 2
            if (checking && !reading && due && busy > 0) {
                void compare()
            }
            frames += 1
        },

        // A capture waits for the two pictures to have been compared. A clip compares nothing, and must not wait.
        shotReady: () => !checking || checks >= 1,

        async shotPictures(): Promise<readonly ShotPicture[]> {
            const [byThree, byRaw] = await Promise.all([read(towns.byThree), read(towns.byRaw)])
            const { width: widthPx, height: heightPx } = towns.byRaw
            return [
                { name: 'three', widthPx, heightPx, rgba: byThree },
                { name: 'raw', widthPx, heightPx, rgba: byRaw },
            ]
        },

        dispose() {
            raw.dispose()
            towns.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('60-no-engine'),
    shots: {
        hook: { query: 'lens=off', frames: 12 },
        lens: { query: 'lens=full', frames: 12 },
        pieces: { query: 'per=32&lens=full', frames: 12 },
        bundle: { query: 'per=32&bundle=1&lens=off', frames: 12 },
        broken: { query: 'reuse=0&lens=off', frames: 12 },
        'all-raw': { query: 'split=0&lens=off', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2.5, query: 'lens=full', label: 'One colour a draw call' },
            { atS: 4.5, query: 'per=32', label: '32 objects a draw' },
        ],
        seconds: 7,
    },
    mount,
})
