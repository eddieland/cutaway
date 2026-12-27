/**
 * Loads every file in ./data, parses it against ./schema, and returns typed
 * content or throws. This is the one place content meets code.
 *
 * Schemas are strict objects, so an unknown key is an error. Anything zod
 * cannot express -- cross-references between files -- is checked here.
 */
import breedsData from './data/breeds.json'
import foodsData from './data/foods.json'
import habitsData from './data/habits.json'
import pastimesData from './data/pastimes.json'
import techniquesData from './data/techniques.json'
import tournamentsData from './data/tournaments.json'
import trainingData from './data/training.json'
import tuningData from './data/tuning.json'
import { breedsFileSchema } from './schema/breed.ts'
import { foodsFileSchema } from './schema/food.ts'
import { habitsFileSchema, isBenefit, isDrawback } from './schema/habit.ts'
import type { Content, HabitEffect } from './schema/index.ts'
import { pastimesFileSchema } from './schema/pastime.ts'
import { RANK_IDS } from './schema/rank.ts'
import { STAT_IDS } from './schema/stats.ts'
import { techniquesFileSchema, TECHNIQUE_CLASSES } from './schema/technique.ts'
import { tournamentsFileSchema } from './schema/tournament.ts'
import { trainingFileSchema } from './schema/training.ts'
import { tuningSchema } from './schema/tuning.ts'

class ContentError extends Error {
    constructor(message: string) {
        super(`content: ${message}`)
        this.name = 'ContentError'
    }
}

function duplicates(ids: readonly string[]): readonly string[] {
    const seen = new Set<string>()
    const dupes = new Set<string>()
    for (const id of ids) {
        if (seen.has(id)) {
            dupes.add(id)
        }
        seen.add(id)
    }
    return [...dupes]
}

/**
 * The calendar and the ladder, checked against `tuning`. A rank with no
 * tournament is a rank nothing can be promoted to, and a prize above
 * `money.boundPerMonth` breaks invariant 4 by construction, so both are
 * content errors rather than balance findings.
 */
function crossCheckLadder(content: Content): void {
    const { tuning } = content
    /**
     * Meets of the same rank share a roster, so an opponent id may appear in
     * several tournaments -- but it must name the same creature every time,
     * and never twice in one bracket.
     */
    const roster = new Map<string, string>()

    for (const tournament of content.tournaments) {
        const dupes = duplicates(tournament.opponents.map((o) => o.id))
        if (dupes.length > 0) {
            throw new ContentError(`tournament '${tournament.id}' lists opponent ${dupes.join(', ')} twice`)
        }
        for (const opponent of tournament.opponents) {
            const shape = JSON.stringify([opponent.name, opponent.stats, opponent.techniques, opponent.stance])
            const known = roster.get(opponent.id)
            if (known !== undefined && known !== shape) {
                throw new ContentError(`opponent id '${opponent.id}' names two different creatures`)
            }
            roster.set(opponent.id, shape)
        }
    }

    for (const tournament of content.tournaments) {
        if (tournament.monthOfYear >= tuning.calendar.monthsPerYear) {
            throw new ContentError(
                `tournament '${tournament.id}' falls on month ${String(tournament.monthOfYear)} of a ${String(tuning.calendar.monthsPerYear)}-month year`,
            )
        }
        if (tournament.prize > tuning.money.boundPerMonth) {
            throw new ContentError(`tournament '${tournament.id}' pays more than money.boundPerMonth`)
        }
        for (const opponent of tournament.opponents) {
            if (opponent.stats.pace <= 0) {
                throw new ContentError(`opponent '${opponent.id}' has no pace and would never act`)
            }
            crossCheckOpponentStyle(opponent, content)
        }
    }

    for (const rank of RANK_IDS) {
        if (!content.tournaments.some((tournament) => tournament.rank === rank)) {
            throw new ContentError(`rank '${rank}' has no tournament and is unreachable`)
        }
    }
}

/**
 * Checks that hold across files, or that zod would only express awkwardly.
 * Shape and range checks belong in the schemas, not here. Exported so tests
 * can feed it content that must not be committed.
 */
export function crossCheck(content: Content): void {
    const collections = [
        ['breed', content.breeds.map((b) => b.id)],
        ['drill', content.drills.map((d) => d.id)],
        ['food', content.foods.map((f) => f.id)],
        ['tournament', content.tournaments.map((t) => t.id)],
        ['technique', content.techniques.map((t) => t.id)],
        ['pastime', content.pastimes.map((p) => p.id)],
        ['habit', content.habits.map((h) => h.id)],
    ] as const

    for (const [kind, ids] of collections) {
        const dupes = duplicates(ids)
        if (dupes.length > 0) {
            throw new ContentError(`duplicate ${kind} id: ${dupes.join(', ')}`)
        }
    }

    for (const drill of content.drills) {
        const total = STAT_IDS.reduce((sum, stat) => sum + drill.gains[stat], 0)
        if (total === 0) {
            throw new ContentError(`drill '${drill.id}' raises no stat`)
        }
    }

    crossCheckTechniques(content)
    crossCheckLadder(content)

    const { tuning } = content
    if (tuning.fullness.initial > tuning.fullness.cap) {
        throw new ContentError('fullness.initial exceeds fullness.cap')
    }
    if (tuning.fatigue.trainingPenaltyThreshold > tuning.fatigue.cap) {
        throw new ContentError('fatigue.trainingPenaltyThreshold is unreachable above fatigue.cap')
    }
    if (tuning.fatigue.trainingPenaltyMultiplier > tuning.scale) {
        throw new ContentError('fatigue.trainingPenaltyMultiplier must be a penalty, not a bonus')
    }
    if (tuning.training.jitter >= tuning.scale) {
        throw new ContentError('training.jitter must be smaller than scale')
    }
    // Invariant 7, by construction. An offspring that keeps its whole parent's
    // surplus compounds without limit; a roster that doubles training does the
    // same more slowly. Both are content errors, not balance findings.
    if (tuning.combine.inheritance >= tuning.scale) {
        throw new ContentError('combine.inheritance must be smaller than scale, or the ratchet compounds')
    }
    if (tuning.coach.totalCap > tuning.scale) {
        throw new ContentError('coach.totalCap must not exceed scale')
    }
    if (tuning.coach.perStatCap > tuning.coach.totalCap) {
        throw new ContentError('coach.perStatCap exceeds coach.totalCap and is unreachable')
    }
    for (const breed of content.breeds) {
        if (breed.baseWeight > tuning.weight.cap) {
            throw new ContentError(`breed '${breed.id}' starts above weight.cap`)
        }
        for (const stat of STAT_IDS) {
            if (breed.baseStats[stat] > tuning.stats.cap) {
                throw new ContentError(`breed '${breed.id}' starts above stats.cap on ${stat}`)
            }
        }
    }

    crossCheckShrine(content)
    crossCheckTemperament(content)
    crossCheckPastimes(content)
    crossCheckHabits(content)
}

/** The meters a temper moves, and the two foods it needs. */
function crossCheckTemperament(content: Content): void {
    const { tuning } = content
    // A loved food and a hated one, and never the same one.
    if (content.foods.length <= 1) {
        throw new ContentError('a creature loves one food and hates another, and there are not two')
    }
    if (tuning.spirits.neutral > tuning.spirits.cap) {
        throw new ContentError('spirits.neutral exceeds spirits.cap')
    }
    if (tuning.bond.initial > tuning.bond.cap) {
        throw new ContentError('bond.initial exceeds bond.cap')
    }
    // Low spirits may make a month worth less, and never less than nothing.
    if (tuning.spirits.neutral * tuning.spirits.trainingPerPoint >= tuning.scale) {
        throw new ContentError('spirits.trainingPerPoint can make a month of training worth nothing')
    }
    if (tuning.shrine.temper.spread * tuning.answers.stubbornness >= tuning.scale) {
        throw new ContentError('answers.stubbornness can read a creature that no answer changes')
    }
    if (tuning.combine.habits.inheritance >= tuning.scale) {
        throw new ContentError('combine.habits.inheritance must be smaller than scale, or a habit never leaves a line')
    }
}

/**
 * The pastimes open one generation at a time with no gap, so every succession
 * up to the last opening brings something new to do.
 */
function crossCheckPastimes(content: Content): void {
    const openings = new Set(content.pastimes.map((pastime) => pastime.opensAt))
    const last = Math.max(...openings)
    for (let generation = 0; generation <= last; generation += 1) {
        if (!openings.has(generation)) {
            throw new ContentError(`no pastime opens at generation ${String(generation)}, and a later one does`)
        }
    }
}

/** Where an effect lands: its kind, and its stat when it has one. */
function effectTarget(effect: HabitEffect): string {
    return 'stat' in effect ? `${effect.kind} ${effect.stat}` : effect.kind
}

/**
 * Every habit has a use and a price, no stack of habits turns a multiplier
 * negative, and no month finds more coins than invariant 4 allows.
 */
function crossCheckHabits(content: Content): void {
    const { tuning } = content
    const lowest = new Map<string, number>()
    let found = 0

    for (const habit of content.habits) {
        if (!habit.effects.some((effect) => isBenefit(effect))) {
            throw new ContentError(`habit '${habit.id}' has no good side`)
        }
        if (!habit.effects.some((effect) => isDrawback(effect))) {
            throw new ContentError(`habit '${habit.id}' has no bad side`)
        }
        for (const effect of habit.effects) {
            if (effect.kind === 'coins') {
                found += Math.max(0, effect.amount)
            } else {
                const target = effectTarget(effect)
                lowest.set(target, (lowest.get(target) ?? 0) + Math.min(0, effect.amount))
            }
        }
    }

    for (const [target, total] of lowest) {
        if (total <= -tuning.scale) {
            throw new ContentError(`the habits together take the whole of '${target}'`)
        }
    }
    // A month holds at most one prize and one find, so the two together are
    // what `money.boundPerMonth` has to cover.
    for (const tournament of content.tournaments) {
        if (tournament.prize - tournament.entryFee + found > tuning.money.boundPerMonth) {
            throw new ContentError(`tournament '${tournament.id}' and the habits together pay more than boundPerMonth`)
        }
    }
}

/**
 * Techniques, against themselves and against the rest of content.
 *
 * The shape rules zod cannot express are the ones that tie a field to the
 * class it belongs to: a ward is not rolled, so its `accuracy` must be 0 and
 * its `power` is a share and cannot exceed `scale`; an attack has no counter.
 * `innate` is the other: an innate technique is known at arrival, so it has
 * no teaching drill and no thresholds, and a learned one must have both a
 * drill to be taught by and, being learned, may have any thresholds at all.
 *
 * The two reachability rules are what keep a class or a breed from being
 * dead on arrival. A class with no technique cannot be a stance anyone can
 * fight in, and a breed with no innate attack would arrive unable to swing --
 * which is also what makes `selectTechnique` total without a fallback the
 * sim has to invent (techniques spec, "Technique content").
 */
function crossCheckTechniques(content: Content): void {
    const { tuning } = content
    const breeds = new Set(content.breeds.map((breed) => breed.id))
    const drills = new Set(content.drills.map((drill) => drill.id))

    for (const technique of content.techniques) {
        for (const breed of technique.breeds) {
            if (!breeds.has(breed)) {
                throw new ContentError(`technique '${technique.id}' lists unknown breed '${breed}'`)
            }
        }
        if (technique.tempo === 0) {
            throw new ContentError(`technique '${technique.id}' costs no tempo and could be used forever`)
        }
        if (technique.class === 'ward') {
            if (technique.accuracy !== 0) {
                throw new ContentError(`ward '${technique.id}' has an accuracy, but a ward is never rolled`)
            }
            if (technique.power > tuning.scale) {
                throw new ContentError(`ward '${technique.id}' prevents more than a whole hit`)
            }
            if (technique.bypass !== 0) {
                throw new ContentError(`ward '${technique.id}' bypasses a ward, which only an attack does`)
            }
        } else {
            if (technique.counter !== 0) {
                throw new ContentError(`${technique.class} '${technique.id}' counters, which only a ward does`)
            }
            if (technique.bypass > tuning.scale) {
                throw new ContentError(`${technique.class} '${technique.id}' bypasses more than a whole ward`)
            }
        }

        const thresholds = STAT_IDS.reduce((sum, stat) => sum + technique.requires[stat], 0)
        if (technique.innate) {
            if (technique.drill !== undefined) {
                throw new ContentError(`innate technique '${technique.id}' also names a drill that teaches it`)
            }
            if (thresholds !== 0) {
                throw new ContentError(`innate technique '${technique.id}' has a threshold it cannot have met`)
            }
        } else {
            if (technique.drill === undefined) {
                throw new ContentError(`technique '${technique.id}' is not innate and nothing teaches it`)
            }
            if (!drills.has(technique.drill)) {
                throw new ContentError(`technique '${technique.id}' names unknown drill '${technique.drill}'`)
            }
        }
    }

    for (const className of TECHNIQUE_CLASSES) {
        if (!content.techniques.some((technique) => technique.class === className)) {
            throw new ContentError(`class '${className}' has no technique and is a stance nobody can fight in`)
        }
    }

    for (const breed of content.breeds) {
        const armed = content.techniques.some(
            (technique) => technique.innate && technique.class !== 'ward' && technique.breeds.includes(breed.id),
        )
        if (!armed) {
            throw new ContentError(`breed '${breed.id}' has no innate attack and arrives unable to act`)
        }

        // Every breed reaches every stance. A breed with nothing in a class fights
        // that stance in some other one -- selection falls through -- so two of its
        // three stances are the same policy wearing different names, and the
        // liveness row is measuring a tie rather than a preference (ADR 0013).
        for (const className of TECHNIQUE_CLASSES) {
            const reachable = content.techniques.some(
                (technique) => technique.class === className && technique.breeds.includes(breed.id),
            )
            if (!reachable) {
                throw new ContentError(`breed '${breed.id}' has no '${className}' and cannot fight in that stance`)
            }
        }
    }
}

/**
 * An opponent's style: ids content has, and at least one of them an attack.
 * Not breed-gated -- an opponent is not a breed, it is whoever the meet put
 * in the ring (design D12).
 */
function crossCheckOpponentStyle(
    opponent: Content['tournaments'][number]['opponents'][number],
    content: Content,
): void {
    let attacks = 0
    for (const id of opponent.techniques) {
        const technique = content.techniques.find((candidate) => candidate.id === id)
        if (technique === undefined) {
            throw new ContentError(`opponent '${opponent.id}' names unknown technique '${id}'`)
        }
        if (technique.class !== 'ward') {
            attacks += 1
        }
    }
    if (attacks === 0) {
        throw new ContentError(`opponent '${opponent.id}' knows only wards and could never win a round`)
    }
}

/**
 * Every reading the shrine can produce is a valid creature, checked here
 * rather than clamped there. The bands are symmetric, so the worst reading on
 * an axis is the breed's value minus the spread (or plus it, for the cap), and
 * checking those four corners for every breed and stat covers every keyword
 * that will ever be hashed -- including the ones nobody samples.
 *
 * A band wide enough to zero an affinity or kill a newborn is a content error
 * in the same way a prize above `money.boundPerMonth` is: it is not a balance
 * finding to be read off a snapshot, it is a file that cannot be loaded.
 */
function crossCheckShrine(content: Content): void {
    const { tuning } = content
    const { base, affinity, lifespan } = tuning.shrine

    for (const breed of content.breeds) {
        for (const stat of STAT_IDS) {
            if (breed.baseStats[stat] - base.spread < 0) {
                throw new ContentError(`shrine.base.spread can read breed '${breed.id}' below 0 on ${stat}`)
            }
            if (breed.baseStats[stat] + base.spread > tuning.stats.cap) {
                throw new ContentError(`shrine.base.spread can read breed '${breed.id}' above stats.cap on ${stat}`)
            }
            if (breed.affinity[stat] - affinity.spread < 1) {
                throw new ContentError(`shrine.affinity.spread can zero breed '${breed.id}' affinity on ${stat}`)
            }
        }
        if (breed.lifespanMonths - lifespan.spread < 1) {
            throw new ContentError(`shrine.lifespan.spread can read breed '${breed.id}' dead on arrival`)
        }
    }
}

/** Parses the committed content. Throws on anything it cannot vouch for. */
export function loadContent(): Content {
    const content: Content = {
        breeds: breedsFileSchema.parse(breedsData).breeds,
        drills: trainingFileSchema.parse(trainingData).drills,
        foods: foodsFileSchema.parse(foodsData).foods,
        tournaments: tournamentsFileSchema.parse(tournamentsData).tournaments,
        techniques: techniquesFileSchema.parse(techniquesData).techniques,
        pastimes: pastimesFileSchema.parse(pastimesData).pastimes,
        habits: habitsFileSchema.parse(habitsData).habits,
        tuning: tuningSchema.parse(tuningData),
    }
    crossCheck(content)
    return content
}
