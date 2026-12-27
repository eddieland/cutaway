/**
 * One drill, forever. The `balanced` cadence with the rotation replaced by a
 * single drill, built one per drill in content order.
 *
 * These exist for one question, and it is the shrine's: does the affinity band
 * change how a creature is best trained? The band is exactly a statement about
 * which drill grows this creature fastest, so if it is live, drill preference
 * is where it shows. The sweep runs all four against each other on the climb
 * order, per keyword, on paired seeds.
 *
 * They are not registered in the `policies` map. Single mode, the CLI's
 * `--policy` list, and every committed snapshot but the sweep's are untouched
 * by their existence.
 */
import type { Cadence } from './cadence.ts'
import { cadencePolicy } from './cadence.ts'
import type { Policy } from './types.ts'

/** The `balanced` cadence: alternate train and rest over non-tournament months. */
const BALANCED_CADENCE: Cadence = { period: 2, restPhases: [1] }

/** A policy that trains only the drill at `drillIndex` in content order. */
export function focus(drillIndex: number): Policy {
    return cadencePolicy({ ...BALANCED_CADENCE, drill: drillIndex })
}

/** What the sweep calls the focus policy for a drill. */
export function focusName(drillId: string): string {
    return `focus:${drillId}`
}
