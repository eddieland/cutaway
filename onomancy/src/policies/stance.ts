/**
 * One stance, forever. The `balanced` cadence with a fixed entry stance,
 * built one per technique class in canonical order.
 *
 * These exist for one question, and it is the techniques change's: does any
 * class sweep? A stance is the only lever a policy has over how its creature
 * fights, so if one class is best for every creature, this is where it shows.
 * The sweep runs all three against each other on the climb order, per
 * keyword, on paired seeds.
 *
 * They are not registered in the `policies` map, exactly as the focus
 * policies are not. Single mode, the CLI's `--policy` list, and every
 * committed snapshot but the sweep's are untouched by their existence.
 *
 * `stance('strike')` is `balanced` action for action, because `strike` is
 * what the reference cadence already enters in (design D6); a test says so.
 */
import type { TechniqueClass } from '@content/schema/index.ts'

import type { Cadence } from './cadence.ts'
import { cadencePolicy } from './cadence.ts'
import type { Policy } from './types.ts'

/** The `balanced` cadence: alternate train and rest over non-tournament months. */
const BALANCED_CADENCE: Cadence = { period: 2, restPhases: [1] }

/** A policy that enters every applicable meet in `className`. */
export function stance(className: TechniqueClass): Policy {
    return cadencePolicy({ ...BALANCED_CADENCE, stance: className })
}

/** What the sweep calls the stance policy for a class. */
export function stanceName(className: TechniqueClass): string {
    return `stance:${className}`
}
