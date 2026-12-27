/**
 * The composed content bundle. `Content` is what the sim receives as its
 * third argument; it never loads a file itself.
 */
import type { Breed } from './breed.ts'
import type { Food } from './food.ts'
import type { Habit } from './habit.ts'
import type { Pastime } from './pastime.ts'
import type { Technique } from './technique.ts'
import type { Tournament } from './tournament.ts'
import type { Drill } from './training.ts'
import type { Tuning } from './tuning.ts'

export interface Content {
    readonly breeds: readonly Breed[]
    readonly drills: readonly Drill[]
    readonly foods: readonly Food[]
    readonly tournaments: readonly Tournament[]
    readonly techniques: readonly Technique[]
    readonly pastimes: readonly Pastime[]
    readonly habits: readonly Habit[]
    readonly tuning: Tuning
}

export { breedSchema, breedsFileSchema } from './breed.ts'
export { drillSchema, trainingFileSchema } from './training.ts'
export { foodSchema, foodsFileSchema } from './food.ts'
export { habitEffectSchema, habitSchema, habitsFileSchema, isBenefit, isDrawback } from './habit.ts'
export { pastimeSchema, pastimesFileSchema } from './pastime.ts'
export { TEMPER_IDS, temperBlockSchema } from './temper.ts'
export { opponentSchema, tournamentSchema, tournamentsFileSchema } from './tournament.ts'
export { TECHNIQUE_CLASSES, techniqueClassSchema, techniqueSchema, techniquesFileSchema } from './technique.ts'
export { RANK_IDS, nextRank, rankIndex, rankSchema } from './rank.ts'
export { tuningSchema, INTENSITIES } from './tuning.ts'
export { STAT_IDS, statBlockSchema, affinityBlockSchema } from './stats.ts'

export type { Breed } from './breed.ts'
export type { Drill } from './training.ts'
export type { Food } from './food.ts'
export type { Habit, HabitEffect, HabitEffectKind } from './habit.ts'
export type { Pastime } from './pastime.ts'
export type { TemperBlock, TemperId } from './temper.ts'
export type { Opponent, Tournament } from './tournament.ts'
export type { Technique, TechniqueClass } from './technique.ts'
export type { RankId } from './rank.ts'
export type { Tuning, Intensity } from './tuning.ts'
export type { StatId, StatBlock, AffinityBlock } from './stats.ts'
