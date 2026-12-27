/** Trains three months in four. Finds the fatigue cliff and the cost of it. */
import { cadencePolicy } from './cadence.ts'

export const trainHeavy = cadencePolicy({ period: 4, restPhases: [3] })
