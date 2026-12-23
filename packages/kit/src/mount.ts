import { Color, Scene } from 'three'

import {
    FixedClock,
    FrameMeter,
    Lesson,
    PALETTE,
    ParamStore,
    ResolutionGovernor,
    createRng,
    endIntentFrame,
} from '@cutaway/core'
import type { FrameSample, PassLedger, ScreenLabel, ViewRect } from '@cutaway/core'
import { Cameras, DebugDraw, PassTimer, ScaledFrame, createStageUniforms } from '@cutaway/gfx'
import type { ArtKit, Gfx } from '@cutaway/gfx'
import {
    createBarCard,
    createCaptions,
    createChapterCard,
    createHud,
    createInput,
    createOverlays,
    createPanel,
    createSeismograph,
    createTopBar,
    el,
    replaceQuery,
} from '@cutaway/shell'

import type {
    ExhibitContext,
    ExhibitGfx,
    ExhibitInstance,
    ExhibitModule,
    ExhibitShot,
    ResolutionControl,
    ViewSettings,
} from './types.ts'

export interface MountOptions {
    readonly gfx: Gfx
    readonly artKit: ArtKit
    /** The element that holds the canvas. Chrome is added beside it. */
    readonly host: HTMLElement
    /** Where baked assets are served from. Ends with a slash. */
    readonly assetsUrl: string
    /** The page's query string, without the leading "?". */
    readonly query: string
    readonly mode: 'exhibit' | 'hero'
    /** Query parameters that belong to the app's router and must survive URL updates. */
    readonly keepParams: readonly string[]
    onBack: () => void
    /** Deliver a perf report; resolves to a short status for the viewer. */
    sendReport: (report: unknown) => Promise<string>
    copyLink: () => Promise<string>
    /**
     * The device pass: measure, do not capture. With a shot's name the exhibit is put in that shot's state and
     * told it is in `shot` mode, but time is real, the governor runs and no frame is held. Every frame's times
     * are handed to `onFrame`.
     */
    readonly measure?: {
        readonly shot: string
        onFrame: (frameMs: number, cpuMs: number) => void
    }
}

export interface MountedExhibit {
    /** Current HUD values. The gallery hero and the capture harness read these. */
    counters: () => Record<string, number>
    /** Stop or resume the frame loop, for when the canvas scrolls out of view. */
    setRunning: (running: boolean) => void
    /** True once the exhibit's content has arrived: what a capture waits for before it holds a frame. */
    ready: () => boolean
    /** The pixel ratio the canvas is drawn at now. */
    pixelRatio: () => number
    /** The capture shot whose state the exhibit was mounted in, or ''. */
    shotName: () => string
    /** The label under the headline number, or '' when the exhibit has none. */
    headlineLabel: () => string
    /** The frame's milliseconds by pass (D57). The device pass measures through it. */
    passes: () => PassLedger
    /** Unmount. Resolves to the leak check: GPU objects left behind, which should be zero. */
    dispose: () => { geometries: number; textures: number }
}

/**
 * What the capture harness reads while it records a clip (`?clip=1`): the frame just drawn, held until `next()`.
 * Counters are what the film's caption is drawn from.
 */
export interface CutawayClipFrame {
    readonly exhibit: string
    /** This frame's index from 0, and how many the clip has. */
    readonly frame: number
    readonly frames: number
    readonly fps: number
    readonly counters: Record<string, number>
    readonly headlineLabel: string
    /** The latest beat's label, or ''. */
    readonly label: string
    /** Draw the next frame. */
    next: () => void
}

/** What a capture test reads from the page. */
export interface CutawayProbe {
    ready: boolean
    exhibit: string
    shot: string
    frames: number
    backend: string
    counters: Record<string, number>
    /** Smoothed milliseconds per pass when the frame was held, and whether the GPU or the CPU timed them. */
    passSource: string
    passes: Record<string, number>
    /** Names of the exhibit's own pictures, each painted into a `canvas.cw-shot-picture[data-name]` (D73). */
    pictures: string[]
}

declare global {
    // oxlint-disable-next-line eslint/no-var, vars-on-top -- only `var` declares a property of globalThis
    var cutawayProbe: CutawayProbe | undefined
    // oxlint-disable-next-line eslint/no-var, vars-on-top -- only `var` declares a property of globalThis
    var cutawayClip: CutawayClipFrame | undefined
}

const PIXEL_RATIO_CAP = 2
/** Clips are filmed at this many frames a second, one fixed step of time per frame (tools/capture/src/clips.ts). */
const CLIP_FPS = 24
/** Frames drawn before filming starts, so the first frame is not the one that compiled every pipeline. */
const CLIP_WARMUP_FRAMES = 4

/**
 * Mount an exhibit: build its context, run the frame loop, and tear it all down again.
 *
 * The frame, in order (docs/ARCHITECTURE.md):
 *   intents -> fixed steps -> exhibit.frame (cameras, cull, X-ray) -> render -> HUD
 */
export async function mountExhibit(module: ExhibitModule, options: MountOptions): Promise<MountedExhibit> {
    const { gfx, host } = options
    const { renderer } = gfx
    const abort = new AbortController()

    // A shot is a preset query. Parameters given explicitly in the URL still win.
    const pageQuery = new URLSearchParams(options.query)
    const { measure } = options
    const shotName = measure?.shot ?? (options.mode === 'exhibit' ? (pageQuery.get('shot') ?? '') : '')
    const shot: ExhibitShot | undefined = shotName === '' ? undefined : module.shots?.[shotName]
    // A clip is filmed in hero mode, which plays itself with no chrome, on the capture's perfect clock.
    const clip =
        shot === undefined && measure === undefined && options.mode === 'exhibit' && pageQuery.has('clip')
            ? module.clip
            : undefined
    if (pageQuery.has('clip') && module.clip === undefined) {
        console.warn(`[kit] ${module.meta.id} has no clip`)
    }
    const mode = clip === undefined ? (shot === undefined ? options.mode : 'shot') : 'hero'
    /** A capture holds a frame on a perfect clock. A measurement of the same state runs on. */
    const capturing = shot !== undefined && measure === undefined
    const fixedStep = capturing || clip !== undefined
    let query = options.query
    if (shot !== undefined) {
        query = `${options.query}&${shot.query}`
    } else if (clip !== undefined) {
        query = `${options.query}&${clip.query}`
    }
    const chrome = mode !== 'hero'

    const memoryBefore = {
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
    }

    // ----- DOM -----
    const overlayRoot = el('div', 'cw-overlays')
    const ui = el('div', 'cw-ui')
    const dock = el('div', 'cw-dock')
    ui.append(dock)
    ui.hidden = !chrome
    host.append(overlayRoot, ui)

    const params = new ParamStore(query)
    params.register({ kind: 'number', id: 'seed', value: 1, min: 0, max: 999_999, step: 1 })
    params.register({ kind: 'number', id: 'step', value: 0, min: 0, max: 9, step: 1 })
    // Where the Lens rests before the viewer points anywhere, as fractions of the canvas.
    params.register({ kind: 'number', id: 'lx', value: 0.5, min: 0, max: 1, step: 0.01 })
    params.register({ kind: 'number', id: 'ly', value: 0.5, min: 0, max: 1, step: 0.01 })
    // The per-pass breakdown under the frame meter is open (D57).
    params.register({ kind: 'bool', id: 'ms', value: false })
    const seed = params.number('seed')
    // The gallery's hero rests its Lens off center; a clip says where in its own query.
    const heroLens = mode === 'hero' && clip === undefined
    const lensX = heroLens ? 0.7 : params.number('lx')
    const lensY = heroLens ? 0.4 : params.number('ly')

    const input = createInput(gfx.canvas, ui, { passive: mode === 'hero' })
    const hud = createHud(ui)
    const panel = createPanel(dock, params)
    const overlays = createOverlays(overlayRoot)
    const lesson = new Lesson()
    const clock = new FixedClock()
    const meter = new FrameMeter()
    const cpuMeter = new FrameMeter()
    const passes = new PassTimer(renderer, gfx.gpuTiming)
    gfx.gpuMs = -1

    // ----- Scene -----
    const stage = createStageUniforms()
    const scene = new Scene()
    // Rule 9: everything in the scene has a name, so a scene dump reads as a list of things.
    scene.name = `${module.meta.id}-scene`
    scene.background = new Color(PALETTE.stage.hex)
    const cameras = new Cameras()
    const debug = new DebugDraw(stage)
    const debugLens = new DebugDraw(stage, { lensOnly: true })
    const debugObserver = new DebugDraw(stage, { layer: 1 })
    debug.object.name = 'debug-lines'
    debugLens.object.name = 'debug-lines-lens'
    debugObserver.object.name = 'debug-lines-observer'
    scene.add(debug.object, debugLens.object, debugObserver.object)

    const view: ViewSettings = {
        fogNearM: 40,
        fogFarM: 80,
        observerFogNearM: 400,
        observerFogFarM: 900,
        showInset: true,
        insetCaption: 'culling camera',
        passLabel: 'scene',
    }
    let widthCss = 1
    let heightCss = 1
    const lastFrame = { frameMs: 0, cpuMs: 0, renderMs: 0 }
    const governor = new ResolutionGovernor(Math.min(PIXEL_RATIO_CAP, globalThis.devicePixelRatio || 1))
    governor.enabled = !fixedStep
    // A shot is drawn at one pixel per CSS pixel, whatever the page's ratio. A clip keeps the page's own ratio:
    // the harness films a wing's film from a page at twice the ratio of a card's (D75).
    if (capturing) {
        governor.ratio = 1
    }
    const resolution: ResolutionControl = { governor, compareInLens: false }
    const exhibitGfx: ExhibitGfx = {
        renderer,
        scene,
        cameras,
        stage,
        debug,
        debugLens,
        debugObserver,
        artKit: options.artKit,
        tier: gfx.tier,
        clipZeroToOne: gfx.clipZeroToOne,
        view,
        lastFrame,
        resolution,
        passes: {
            begin: (label) => passes.begin(label),
            end: () => passes.end(),
            ledger: passes.ledger,
        },
        get aspect() {
            return widthCss / heightCss
        },
        get heightPx() {
            return heightCss
        },
    }

    const poses: { id: string; get: () => number[] }[] = []
    const widgets: { heightPx: () => number; dispose: () => void }[] = []
    // oxlint-disable-next-line eslint/prefer-const -- read by the closure below before it is assigned
    let lensControls: ExhibitContext['lens'] | undefined
    const ctx: ExhibitContext = {
        gfx: exhibitGfx,
        hud,
        panel,
        lesson,
        clock,
        rng: createRng(seed),
        seed,
        signal: abort.signal,
        intents: input.intents,
        get lens() {
            if (lensControls === undefined) {
                throw new Error('The Lens is not ready during mount.')
            }
            return lensControls
        },
        params,
        assetsUrl: options.assetsUrl,
        mode,
        widgets: {
            seismograph(widgetOptions) {
                const widget = createSeismograph(dock, widgetOptions)
                widgets.push(widget)
                return widget
            },
            barCard(widgetOptions) {
                const widget = createBarCard(dock, widgetOptions)
                widgets.push(widget)
                return widget
            },
            chapterCard(widgetOptions) {
                const widget = createChapterCard(dock, widgetOptions)
                widgets.push(widget)
                return widget
            },
        },
        useStick(shown = true) {
            input.setStickVisible(chrome && shown)
        },
        bindPose(id, length, get, set) {
            const zero = Array.from({ length }, () => 0)
            params.register({ kind: 'vector', id, value: zero, digits: 3 })
            const initial = params.vector(id)
            if (initial.some((n) => n !== 0)) {
                set(initial)
            }
            poses.push({ id, get })
        },
    }

    /** True while this frame shows two resolutions side by side (`ResolutionControl.compareInLens`). */
    let comparing = false
    let scaled: ScaledFrame | null = null
    let appliedRatio = 0
    const resize = (): void => {
        const w = Math.max(1, host.clientWidth)
        const h = Math.max(1, host.clientHeight)
        // For a comparison the canvas itself is at the device's resolution; the scaled half is drawn apart.
        const ratio = comparing ? governor.maxRatio : governor.ratio
        if (w === widthCss && h === heightCss && ratio === appliedRatio) {
            return
        }
        widthCss = w
        heightCss = h
        appliedRatio = ratio
        gfx.resize(w, h, ratio)
    }

    // Size the drawing buffer first, so the exhibit can frame its cameras for the real aspect.
    resize()

    // The exhibit registers its controls first, so they lead the action bar.
    const instance: ExhibitInstance = await module.mount(ctx)

    // ----- Controls every exhibit gets -----
    const lensMode = panel.choice({
        id: 'lens',
        label: 'Lens',
        value: mode === 'hero' ? 'circle' : (module.lensDefault ?? 'off'),
        primary: true,
        options: [
            { value: 'off', label: 'off' },
            { value: 'circle', label: 'circle' },
            { value: 'wipe', label: 'wipe' },
            { value: 'full', label: 'full' },
        ],
    })
    panel.section('X-ray')
    const lensRadius = panel.slider({
        id: 'lensr',
        label: 'Lens size',
        min: 60,
        max: 260,
        step: 10,
        value: 120,
        unit: ' px',
    })
    panel.section('Time')
    const speed = panel.choice({
        id: 'speed',
        label: 'Simulation speed',
        value: '1',
        options: [
            { value: '1', label: '1×' },
            { value: '0.25', label: '¼×' },
            { value: '0', label: 'pause' },
        ],
    })
    panel.button('Single step', () => {
        speed.value = '0'
        clock.requestSingleStep()
    })
    const captionsOn = panel.toggle({ id: 'captions', label: 'Captions', value: true })
    panel.section('Share')
    panel.button('Copy link to this view', () => options.copyLink())
    panel.button('Send perf report', () => options.sendReport(report()))
    lensControls = { mode: lensMode, radiusPx: lensRadius, xCss: -1, yCss: -1 }
    const lens = lensControls

    const captions = createCaptions(dock, lesson)
    captions.setVisible(captionsOn.value)
    captionsOn.onChange((on) => captions.setVisible(on))
    if (lesson.steps.length > 0) {
        lesson.goTo(params.number('step'))
    }
    lesson.changed.on((index) => params.set('step', index))

    hud.passes(passes.ledger, params.bool('ms'), (open) => params.set('ms', open))
    const drawCalls = hud.counter('drawCalls', 'draw calls')
    const triangles = hud.counter('triangles', 'triangles')

    const report = (): unknown => ({
        exhibit: module.meta.id,
        url: location.href,
        backend: gfx.backend,
        tier: gfx.tier,
        pixelRatio: appliedRatio,
        canvasCss: [widthCss, heightCss],
        frameMs: { average: meter.averageMs(), max: meter.maxMs(), overBudget: meter.overBudgetFrames },
        cpuMs: { average: cpuMeter.averageMs(), max: cpuMeter.maxMs() },
        gpuMs: gfx.gpuMs,
        passSource: passes.ledger.source,
        passes: passes.ledger.rows(),
        frames: meter.totalFrames,
        counters: hud.snapshot(),
    })
    const topBar = chrome
        ? createTopBar(ui, {
              number: module.meta.number,
              title: module.meta.title,
              onBack: () => options.onBack(),
          })
        : null

    // ----- URL sync -----
    let urlDirty = false
    const syncUrl = mode === 'exhibit'
    params.changed.on(() => {
        urlDirty = true
    })

    // ----- Frame loop -----
    const labels: ScreenLabel[] = []
    const insetRect: ViewRect = { x: 0, y: 0, width: 0, height: 0 }
    const sample: FrameSample = { frameMs: 0, cpuMs: 0, gpuMs: -1 }
    let lastMs = -1
    let frameCount = 0
    let raf = 0
    let running = true
    let shotDone = false
    /** Clip filming: the frame being filmed (-1 before the first), and whether the harness has it yet. */
    let clipFrame = -1
    let clipHolding = false
    let clipBeat = 0
    let clipLabel = ''
    const clipFrames = clip === undefined ? 0 : Math.round(clip.seconds * CLIP_FPS)
    let stickLiftPx = 0

    const setAspect = (aspect: number): void => {
        for (const camera of [cameras.cull, cameras.observer]) {
            if (Math.abs(camera.aspect - aspect) > 1e-4) {
                camera.aspect = aspect
                camera.updateProjectionMatrix()
            }
        }
    }

    /** The second view keeps the canvas's aspect, so freezing never reshapes the frustum. */
    const layoutInset = (): void => {
        const wide = widthCss >= 900 && heightCss > 480
        let scale = 0.36
        if (wide) {
            scale = Math.max(0.24, Math.min(0.4, (heightCss - 450) / heightCss))
        } else if (heightCss <= 480) {
            scale = 0.32
        }
        insetRect.width = Math.round(widthCss * scale)
        insetRect.height = Math.round(heightCss * scale)
        insetRect.x = wide ? 20 : widthCss - insetRect.width - 10
        insetRect.y = wide ? 280 : heightCss <= 480 ? 128 : 144
    }

    const frame = (nowMs: number): void => {
        raf = requestAnimationFrame(frame)
        if (shotDone || clipHolding || (measure === undefined && gfx.gpuBusy())) {
            // Off screen, wait for the GPU to finish the last frame first (Gfx.gpuBusy), so neither a capture's
            // read-backs nor the next page wait behind a growing pile of frames. Only the device pass's measurement
            // runs on, as a phone does.
            return
        }
        // performance.now() only feeds the HUD and the governor, never the simulation.
        const startMs = performance.now()
        const frameMs = lastMs < 0 ? 1000 / 60 : nowMs - lastMs
        lastMs = nowMs
        // A capture runs on a perfect clock: the same frames on any machine.
        let dtS = capturing ? 1 / 60 : Math.min(frameMs / 1000, 0.1)
        if (clip !== undefined) {
            dtS = 1 / CLIP_FPS
            if (clipFrame < 0 && frameCount >= CLIP_WARMUP_FRAMES && (instance.shotReady?.() ?? true)) {
                clipFrame = 0
            }
            // Beats land before anything reads the controls this frame.
            const nowS = clipFrame < 0 ? -1 : clipFrame / CLIP_FPS + 1e-6
            for (let beat = clip.beats[clipBeat]; beat !== undefined && beat.atS <= nowS; beat = clip.beats[clipBeat]) {
                params.apply(beat.query)
                clipLabel = beat.label
                clipBeat += 1
            }
        }

        const lensModeNow = lensMode.value
        comparing = resolution.compareInLens && lensModeNow !== 'off' && !cameras.frozen
        resize()
        setAspect(widthCss / heightCss)

        // Lens: follows the pointer; starts centered until the viewer points somewhere.
        const intents = input.intents
        if (lens.xCss < 0 || !intents.touched) {
            lens.xCss = widthCss * lensX
            lens.yCss = heightCss * lensY
        }
        if (intents.pointerActive && mode !== 'shot') {
            lens.xCss = intents.pointerX
            lens.yCss = intents.pointerY
        }
        const ratio = appliedRatio
        stage.lensCircle.value.set(lens.xCss * ratio, lens.yCss * ratio, lensRadius.value * ratio)
        stage.lensMode.value.set(
            lensModeNow === 'circle' ? 1 : 0,
            lensModeNow === 'wipe' ? 1 : 0,
            lensModeNow === 'full' ? 1 : 0,
        )

        // Fixed steps.
        const speedNow = Number(speed.value)
        clock.paused = speedNow === 0
        clock.scale = speedNow === 0 ? 1 : speedNow
        const steps = clock.beginFrame(dtS)
        for (let i = 0; i < steps; i++) {
            instance.update(clock.stepS)
            lesson.update()
            clock.step()
        }
        stage.timeS.value = clock.timeS

        // The exhibit's per-frame work: cameras, culling, X-ray drawing.
        debug.begin()
        debugLens.begin()
        debugObserver.begin()
        instance.frame?.(dtS)
        debug.end()
        debugLens.end()
        debugObserver.end()

        // Render. One view normally; two while frozen.
        renderer.info.reset()
        const frozen = cameras.frozen
        const withInset = frozen && view.showInset && chrome
        gfx.setViewport(0, 0, widthCss, heightCss, false)
        stage.xray.value = frozen ? 1 : 0
        stage.fogNearM.value = frozen ? view.observerFogNearM : view.fogNearM
        stage.fogFarM.value = frozen ? view.observerFogFarM : view.fogFarM
        renderer.autoClear = true
        const renderStartMs = performance.now()
        if (comparing) {
            // Two resolutions in one picture: the scene at the governor's resolution, off screen; then at
            // the canvas's own; then the first stretched over the second everywhere the Lens is not. The
            // scene's materials are told the Lens is away, so the only thing it changes is the pixels.
            const { x: circle, y: wipe, z: full } = stage.lensMode.value
            stage.lensMode.value.set(0, 0, 0)
            scaled ??= new ScaledFrame(stage)
            passes.begin('scaled')
            scaled.capture(renderer, scene, cameras.view, widthCss * governor.ratio, heightCss * governor.ratio)
            passes.end()
            passes.begin('scene')
            renderer.render(scene, cameras.view)
            passes.end()
            stage.lensMode.value.set(circle, wipe, full)
            passes.begin('present')
            scaled.present(renderer)
        } else {
            passes.begin(view.passLabel)
            renderer.render(scene, cameras.view)
        }
        passes.end()
        if (withInset) {
            layoutInset()
            // Same frame, second viewpoint: what the culling camera itself would show.
            renderer.autoClear = false
            gfx.setViewport(insetRect.x, insetRect.y, insetRect.width, insetRect.height, true)
            // Off screen, three's manual clear wipes the whole output target and not the inset alone, which
            // loses the main view (D52). The scene's color background clears the inset's pass by itself.
            if (!gfx.offscreen) {
                renderer.clear(true, true, false)
            }
            stage.xray.value = 0
            stage.fogNearM.value = view.fogNearM
            stage.fogFarM.value = view.fogFarM
            passes.begin('inset')
            renderer.render(scene, cameras.cull)
            passes.end()
            gfx.setViewport(0, 0, widthCss, heightCss, false)
        }
        const renderMs = performance.now() - renderStartMs
        passes.endFrame()
        gfx.gpuMs = passes.ledger.source === 'gpu' ? passes.ledger.latestTotalMs : -1
        if (measure === undefined) {
            gfx.frameSubmitted()
        }

        // Overlays that follow the scene.
        if (chrome) {
            let labelCount = debug.projectLabels(cameras.view, 0, 0, widthCss, heightCss, labels, 0)
            const lensLabelsFrom = labelCount
            labelCount = debugLens.projectLabels(cameras.view, 0, 0, widthCss, heightCss, labels, labelCount)
            // Lens-only labels obey the Lens, like the lines they annotate.
            for (let i = lensLabelsFrom; i < labelCount; i++) {
                const label = labels[i]
                if (label === undefined) {
                    continue
                }
                if (lensModeNow === 'off') {
                    label.visible = false
                } else if (lensModeNow === 'circle') {
                    const d = Math.hypot(label.xPx - lens.xCss, label.yPx - lens.yCss)
                    label.visible &&= d < lensRadius.value
                } else if (lensModeNow === 'wipe') {
                    label.visible &&= label.xPx < lens.xCss
                }
            }
            if (frozen) {
                labelCount = debugObserver.projectLabels(cameras.view, 0, 0, widthCss, heightCss, labels, labelCount)
            }
            overlays.labels(labels, labelCount, widthCss)
            overlays.inset(withInset ? insetRect : null, view.insetCaption)
        }
        overlays.lens(lensModeNow, lens.xCss, lens.yCss, lensRadius.value)

        endIntentFrame(intents)
        frameCount += 1

        // HUD.
        drawCalls.set(renderer.info.render.drawCalls)
        triangles.set(renderer.info.render.triangles)
        const cpuMs = performance.now() - startMs
        sample.frameMs = frameMs
        sample.cpuMs = cpuMs
        sample.gpuMs = gfx.gpuMs
        lastFrame.frameMs = frameMs
        lastFrame.cpuMs = cpuMs
        lastFrame.renderMs = renderMs
        meter.push(frameMs)
        cpuMeter.push(cpuMs)
        hud.sample(sample)
        measure?.onFrame(frameMs, cpuMs)
        if (governor.update(frameMs)) {
            resize()
        }
        if (frameCount % 10 === 0) {
            captions.update()
            // Keep the virtual stick clear of whatever instruments the exhibit stacked on the dock.
            let liftPx = 0
            for (const widget of widgets) {
                const heightPx = widget.heightPx()
                liftPx += heightPx > 0 ? heightPx + 8 : 0
            }
            if (liftPx !== stickLiftPx) {
                stickLiftPx = liftPx
                ui.style.setProperty('--cw-stick-lift', `${liftPx}px`)
            }
        }

        // URL: controls immediately, camera pose twice a second.
        if (syncUrl && frameCount % 30 === 0) {
            for (const pose of poses) {
                const next = pose.get()
                const previous = params.vector(pose.id)
                if (next.some((n, i) => Math.abs(n - (previous[i] ?? 0)) > 1e-3)) {
                    params.setQuiet(pose.id, next)
                    urlDirty = true
                }
            }
        }
        if (syncUrl && urlDirty) {
            urlDirty = false
            replaceQuery(params.toQuery(options.keepParams))
        }

        if (clip !== undefined && clipFrame >= 0) {
            clipHolding = true
            void holdClipFrame(clipFrame)
        }

        if (capturing && frameCount >= shot.frames && (instance.shotReady?.() ?? true)) {
            // Hold this frame. The harness screenshots it and reads the counters.
            shotDone = true
            const probe = {
                ready: true,
                exhibit: module.meta.id,
                shot: shotName,
                frames: frameCount,
                backend: gfx.offscreen ? `${gfx.backend}, off screen` : gfx.backend,
                counters: hud.snapshot(),
                passSource: passes.ledger.source,
                passes: Object.fromEntries(
                    passes.ledger.rows().map((row) => [row.label, Number(row.ms.toFixed(3))] as const),
                ),
                pictures: [],
            }
            void publishProbe(probe)
        }
    }

    const publishProbe = async (probe: CutawayProbe): Promise<void> => {
        // The exhibit's own targets first: reading the frame back comes last, as it always has.
        for (const picture of (await instance.shotPictures?.()) ?? []) {
            const canvas = el('canvas', 'cw-shot-picture')
            canvas.dataset['name'] = picture.name
            canvas.width = picture.widthPx
            canvas.height = picture.heightPx
            // Kept out of the page's picture; the harness reads its pixels directly.
            canvas.style.display = 'none'
            const pixels = new Uint8ClampedArray(picture.widthPx * picture.heightPx * 4)
            pixels.set(picture.rgba.subarray(0, pixels.length))
            for (let i = 3; i < pixels.length; i += 4) {
                pixels[i] = 255
            }
            canvas.getContext('2d')?.putImageData(new ImageData(pixels, picture.widthPx, picture.heightPx), 0, 0)
            host.append(canvas)
            probe.pictures.push(picture.name)
        }
        if (abort.signal.aborted) {
            return
        }
        if (!gfx.offscreen || (await showReadback())) {
            globalThis.cutawayProbe = probe
        }
    }

    /** Hand the frame just drawn to the clip harness, and wait for it to ask for the next. */
    const holdClipFrame = async (index: number): Promise<void> => {
        if (gfx.offscreen && !(await showReadback())) {
            return
        }
        globalThis.cutawayClip = {
            exhibit: module.meta.id,
            frame: index,
            frames: clipFrames,
            fps: CLIP_FPS,
            counters: hud.snapshot(),
            headlineLabel: hud.headlineLabel(),
            label: clipLabel,
            next() {
                clipFrame = index + 1
                shotDone = clipFrame >= clipFrames
                clipHolding = false
            },
        }
    }
    /**
     * Off-screen mode never presents (D52): the held frame is read back from the GPU and painted into a 2D canvas
     * laid over the real one, so a screenshot of the page shows the scene under the interface as usual.
     */
    let readbackCanvas: HTMLCanvasElement | null = null
    const showReadback = async (): Promise<boolean> => {
        const picture = await gfx.readPixels()
        if (picture === null || abort.signal.aborted) {
            return false
        }
        // A clip paints every frame into the same canvas.
        const canvas = readbackCanvas ?? el('canvas', 'cw-canvas-readback')
        canvas.width = picture.widthPx
        canvas.height = picture.heightPx
        canvas.style.cssText = `position:absolute;left:0;top:0;width:${widthCss}px;height:${heightCss}px`
        const context = canvas.getContext('2d')
        const pixels = new Uint8ClampedArray(picture.widthPx * picture.heightPx * 4)
        pixels.set(picture.rgba.subarray(0, pixels.length))
        // The target holds no alpha worth keeping: the canvas is opaque.
        for (let i = 3; i < pixels.length; i += 4) {
            pixels[i] = 255
        }
        context?.putImageData(new ImageData(pixels, picture.widthPx, picture.heightPx), 0, 0)
        if (readbackCanvas === null) {
            host.prepend(canvas)
            gfx.canvas.style.visibility = 'hidden'
            readbackCanvas = canvas
        }
        return true
    }

    raf = requestAnimationFrame(frame)

    // Rendering pauses by itself in a hidden tab (no animation frames). Forget the gap when
    // the tab returns, so the clock does not try to catch up.
    document.addEventListener(
        'visibilitychange',
        () => {
            lastMs = -1
        },
        { signal: abort.signal },
    )

    return {
        counters: () => hud.snapshot(),
        ready: () => frameCount >= (shot?.frames ?? 1) && (instance.shotReady?.() ?? true),
        pixelRatio: () => appliedRatio,
        shotName: () => (shot === undefined ? '' : shotName),
        headlineLabel: () => hud.headlineLabel(),
        passes: () => passes.ledger,
        setRunning(next) {
            if (next === running) {
                return
            }
            running = next
            cancelAnimationFrame(raf)
            lastMs = -1
            if (running) {
                raf = requestAnimationFrame(frame)
            }
        },
        dispose() {
            cancelAnimationFrame(raf)
            abort.abort()
            instance.dispose()
            passes.dispose()
            debug.dispose()
            debugLens.dispose()
            debugObserver.dispose()
            scaled?.dispose()
            input.dispose()
            hud.dispose()
            panel.dispose()
            captions.dispose()
            for (const widget of widgets) {
                widget.dispose()
            }
            overlays.dispose()
            topBar?.dispose()
            overlayRoot.remove()
            ui.remove()
            readbackCanvas?.remove()
            gfx.canvas.style.visibility = ''
            lesson.changed.clear()
            params.changed.clear()
            globalThis.cutawayProbe = undefined
            globalThis.cutawayClip = undefined
            // Lifecycle rule: after dispose, the renderer holds what it held before mount.
            const leak = {
                geometries: renderer.info.memory.geometries - memoryBefore.geometries,
                textures: renderer.info.memory.textures - memoryBefore.textures,
            }
            if (leak.geometries !== 0 || leak.textures !== 0) {
                console.warn(
                    `[kit] ${module.meta.id} left GPU resources behind: ` +
                        `${leak.geometries} geometries, ${leak.textures} textures`,
                )
            }
            return leak
        },
    }
}
