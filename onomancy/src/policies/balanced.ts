/** Alternates training and resting. The reference player. */
import { cadencePolicy } from './cadence.ts'

export const balanced = cadencePolicy({ period: 2, restPhases: [1] })
