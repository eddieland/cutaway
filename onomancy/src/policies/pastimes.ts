/**
 * Two players who use pastimes, for the harness's two questions about them:
 * is a pastime worth a month, and does it replace training?
 *
 * Neither is in the `policies` map, for the reason the focus and stance
 * policies are not: they are an instrument and not a way to play.
 */
import { cadencePolicy } from './cadence.ts'

/** `balanced`, with every second rest spent on a pastime instead. */
export const playful = cadencePolicy({ period: 4, restPhases: [1], playPhases: [3] })

/** `balanced`, with every training month spent on a pastime instead. */
export const idler = cadencePolicy({ period: 2, restPhases: [1], playPhases: [0] })
