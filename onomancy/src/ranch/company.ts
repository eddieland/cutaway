/** What a hand, a habit, and a treat need to know of the ranch. `Place` is one, and a test can make a small one. */
import type { PerspectiveCamera, Vector3 } from 'three'

import type { Audio } from '@stage/audio/audio.ts'
import type { Rng } from '@stage/core/rng.ts'
import type { Lively } from '@stage/creature/creature.ts'
import type { ActionId } from '@stage/creature/types.ts'
import type { Looks } from '@stage/looks/looks.ts'
import type { Hollow } from '@stage/world/hollow.ts'

/** Somebody who lives here. */
export interface Dweller {
    creature: Lively
    looks: Looks
    path: Vector3[]
    pace: number
    trip: number
    boredS: number
    voiceAge: number
    /** What it does again and again, while the story has it. Nothing here disturbs that. */
    keeps: ActionId | null
}

export interface Yard {
    readonly stage: { camera: PerspectiveCamera; size: { width: number; height: number } }
    readonly hollow: Hollow
    readonly audio: Audio
    readonly rng: Rng
    readonly hero: Dweller | null
    readonly rival: Dweller | null
    readonly elders: readonly Dweller[]
    /** The rancher. She answers a tap, and nobody pats her. */
    readonly lead: Dweller | null
    /** Leaves to fall at this time of year, 0 to 1. */
    readonly leaves: number
    route: (who: Dweller, x: number, z: number, pace: number) => void
    wait: (seconds: number) => Promise<void>
    waitFor: (until: () => boolean, mostS: number) => Promise<void>
}

/** The story has it: it is at work, at supper, or in the ring, and it has no time of its own. */
export const isCalled = (who: Dweller): boolean => who.boredS === Infinity

/** How far in front of its middle its mouth comes down, in meters. One that stands on two legs reaches further. */
export function reachOf(who: Dweller): number {
    return who.creature.body.size.biteM + 0.06
}
