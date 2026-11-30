import type { ExhibitModule } from './types.ts'

export { CATALOGUE, WINGS, catalogueEntry, type ExhibitMeta, type Wing } from './catalogue.ts'
export { mountExhibit, type CutawayProbe, type MountOptions, type MountedExhibit } from './mount.ts'
export type {
    ExhibitContext,
    ExhibitGfx,
    ExhibitInstance,
    ExhibitModule,
    ExhibitShot,
    LensState,
    ViewSettings,
} from './types.ts'

/** Identity helper: gives an exhibit's export its type, and a place to hang future checks. */
export function defineExhibit(module: ExhibitModule): ExhibitModule {
    return module
}
