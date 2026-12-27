/** Trains one month in four. The floor of the trade-off: healthy and weak. */
import { cadencePolicy } from './cadence.ts'

export const restHeavy = cadencePolicy({ period: 4, restPhases: [0, 1, 2] })
