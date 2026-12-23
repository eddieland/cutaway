import type { Scene } from 'three'
import type { WebGPURenderer } from 'three/webgpu'

import type {
    CapabilityTier,
    FixedClock,
    Intents,
    Lesson,
    ParamStore,
    PassLedger,
    ResolutionGovernor,
    Rng,
} from '@cutaway/core'
import type { ArtKit, Cameras, DebugDraw, StageUniforms } from '@cutaway/gfx'
import type {
    BarCard,
    BarCardOptions,
    ChapterCard,
    ChapterCardOptions,
    Control,
    Hud,
    Panel,
    Seismograph,
    SeismographOptions,
} from '@cutaway/shell'

import type { ExhibitMeta } from './catalog.ts'

/** A named, reproducible state for capture tests: a query string and a frame count. */
export interface ExhibitShot {
    readonly query: string
    readonly frames: number
}

/**
 * A short film of the exhibit for its gallery card: the hook, then the reveal. Recorded by the capture harness
 * (`npm run capture -- --clips`) at a fixed step of 1/24 s, in hero mode (no chrome, plays itself), so the same
 * seed gives the same film.
 */
export interface ExhibitClip {
    /** The state the clip opens in, as a query string: the hook. */
    readonly query: string
    /** Changes during the clip, in order: the reveal, and anything that leads to it. */
    readonly beats: readonly ClipBeat[]
    /** Length of the film. Five to eight seconds. */
    readonly seconds: number
}

export interface ClipBeat {
    /** Seconds from the clip's first frame. */
    readonly atS: number
    /** Parameters to set, as a query string. */
    readonly query: string
    /** A few words drawn on the film from this beat on, such as "Lens on". '' for none. */
    readonly label: string
}

/**
 * A picture an exhibit drew somewhere other than the screen, read back for a capture to keep (D52, D73): RGBA,
 * 8 bits a channel, top row first.
 */
export interface ShotPicture {
    /** Names the file: `<exhibit>-<shot>.<name>.png`. */
    readonly name: string
    readonly widthPx: number
    readonly heightPx: number
    readonly rgba: Uint8Array
}

/** What an exhibit package exports. */
export interface ExhibitModule {
    readonly meta: ExhibitMeta
    readonly shots?: Readonly<Record<string, ExhibitShot>>
    readonly clip?: ExhibitClip
    /** The Lens shape this exhibit opens with. Most start with it off. */
    readonly lensDefault?: 'off' | 'circle' | 'wipe' | 'full'
    mount: (ctx: ExhibitContext) => ExhibitInstance | Promise<ExhibitInstance>
}

export interface ExhibitInstance {
    /** One fixed simulation step. Pause and slow motion affect how often this runs. */
    update: (dtS: number) => void
    /**
     * Once per display frame, after the fixed steps and before rendering: move cameras,
     * cull, and draw the X-ray. Runs even while the simulation is paused.
     */
    frame?: (dtS: number) => void
    /**
     * A capture waits for this to be true (after its frame count) before it holds the frame.
     * For exhibits whose content arrives asynchronously.
     */
    shotReady?: () => boolean
    /**
     * The exhibit's own off-screen targets, read back when a capture holds its frame: what the frame was made
     * from, which the screenshot shows only part of. The harness saves each beside the screenshot and fails the
     * shot if one is blank.
     */
    shotPictures?: () => Promise<readonly ShotPicture[]>
    dispose: () => void
}

/** How the frame's views are fogged and labeled. Exhibits adjust these freely. */
export interface ViewSettings {
    fogNearM: number
    fogFarM: number
    /** The observer sees the whole diorama, so it gets its own, longer fog. */
    observerFogNearM: number
    observerFogFarM: number
    /** While frozen, also show what the culling camera sees as a second, smaller view. */
    showInset: boolean
    insetCaption: string
    /** What kit's own render of the scene is called in the frame's pass timings (D57). "scene" unless the exhibit
     * draws the scene itself and kit's render is something else, such as a composite. */
    passLabel: string
}

/** The frame's resolution: who decides it, and how to see what was decided. */
export interface ResolutionControl {
    /**
     * The governor that turns frame times into a pixel ratio (packages/core/src/governor.ts). It runs under
     * every exhibit; most never look at it. E5.3 reads it and moves its settings.
     */
    readonly governor: ResolutionGovernor
    /**
     * While the Lens is out, draw its side of the screen at the device's own resolution and the rest at the
     * governor's, so the two can be compared. It costs a second render of the scene, and for as long as it
     * is on no material shows its own Lens colors.
     */
    compareInLens: boolean
}

/**
 * The frame, pass by pass (D57). kit labels its own renders ("scene", "inset"); an exhibit that draws or computes in
 * `frame()` wraps each stretch in `begin(label)` and `end()`, and anything left unlabeled is counted as "other".
 */
export interface FramePasses {
    begin: (label: string) => void
    end: () => void
    /**
     * Milliseconds per label: GPU time from timestamp queries where the device has them (`ledger.source` 'gpu'),
     * otherwise the main thread's time to submit each pass ('cpu'). A frame or two late on the GPU.
     */
    readonly ledger: PassLedger
}

export interface ExhibitGfx {
    readonly renderer: WebGPURenderer
    readonly scene: Scene
    /** The view camera and the culling camera, and `frozen`, which detaches them. */
    readonly cameras: Cameras
    /** Shared uniforms: light rig, fog, the Lens, simulated time. */
    readonly stage: StageUniforms
    /** Debug lines seen in every view. */
    readonly debug: DebugDraw
    /** Debug lines seen only inside the Lens. */
    readonly debugLens: DebugDraw
    /** Debug lines seen only by the observer. */
    readonly debugObserver: DebugDraw
    readonly artKit: ArtKit
    readonly tier: CapabilityTier
    readonly clipZeroToOne: boolean
    readonly view: ViewSettings
    /** Width over height of the canvas. */
    readonly aspect: number
    /** Height of the canvas in CSS pixels: what an error "in pixels" is measured against (E2.6, E3.5). */
    readonly heightPx: number
    /** What the previous frame cost. Measurements for X-ray views; never schedule from them. */
    readonly lastFrame: FrameTimes
    readonly resolution: ResolutionControl
    readonly passes: FramePasses
}

/** One frame's wall-clock costs, in milliseconds. */
export interface FrameTimes {
    /** Time from the previous frame's start to this one's. */
    frameMs: number
    /** Main-thread time inside the frame callback. */
    cpuMs: number
    /** The part of `cpuMs` spent submitting the scene to the renderer. */
    renderMs: number
}

export interface LensState {
    /** "off", "circle", "wipe" or "full". */
    readonly mode: Control<string>
    readonly radiusPx: Control<number>
    /** Center in CSS pixels from the canvas's top-left corner. */
    xCss: number
    yCss: number
}

export interface ExhibitContext {
    readonly gfx: ExhibitGfx
    readonly hud: Hud
    readonly panel: Panel
    readonly lesson: Lesson
    readonly clock: FixedClock
    readonly rng: Rng
    readonly seed: number
    /** Aborted on unmount. Pass it to anything asynchronous. */
    readonly signal: AbortSignal
    /** This frame's input, already translated from touch, mouse or keys. */
    readonly intents: Intents
    readonly lens: LensState
    readonly params: ParamStore
    /** Where baked assets are served from. Ends with a slash. */
    readonly assetsUrl: string
    /**
     * `exhibit` is the normal page. `hero` is the gallery's front-page loop: no chrome, and
     * the exhibit should play itself. `shot` is a capture test: fixed time step, no autopilot
     * surprises.
     */
    readonly mode: 'exhibit' | 'hero' | 'shot'
    /** Extra instruments an exhibit may add above its captions. Removed on unmount. */
    readonly widgets: {
        seismograph: (options: SeismographOptions) => Seismograph
        barCard: (options: BarCardOptions) => BarCard
        chapterCard: (options: ChapterCardOptions) => ChapterCard
    }
    /** Show the virtual stick on touch screens, or put it away again. Exhibits that walk or drive ask for it. */
    useStick: (shown?: boolean) => void
    /**
     * Keep a camera pose in the URL. `get` is polled; `set` is called once at mount when the
     * link carries a pose.
     */
    bindPose: (id: string, length: number, get: () => number[], set: (pose: readonly number[]) => void) => void
}
