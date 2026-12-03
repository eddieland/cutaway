import type { ExhibitModule } from './types.ts'

export { CATALOGUE, WINGS, catalogueEntry, type ExhibitMeta, type Wing } from './catalogue.ts'
export {
    mountExhibit,
    type CutawayClipFrame,
    type CutawayProbe,
    type MountOptions,
    type MountedExhibit,
} from './mount.ts'
export type {
    ClipBeat,
    ExhibitClip,
    ExhibitContext,
    ExhibitGfx,
    ExhibitInstance,
    ExhibitModule,
    ExhibitShot,
    FramePasses,
    FrameTimes,
    LensState,
    ResolutionControl,
    ShotPicture,
    ViewSettings,
} from './types.ts'

export { createWorldStream, type WorldStream, type WorldStreamOptions } from './world-stream.ts'
export { Traveller } from './traveller.ts'
export {
    buildHorizonWorld,
    type HorizonRefineOptions,
    type HorizonWorld,
    type HorizonWorldOptions,
} from './horizon-world.ts'
export { drawLifecycle, drawRings, drawSeams, type StreamerView } from './stream-xray.ts'

/** Identity helper: gives an exhibit's export its type, and a place to hang future checks. */
export function defineExhibit(module: ExhibitModule): ExhibitModule {
    return module
}
