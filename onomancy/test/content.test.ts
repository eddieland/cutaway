import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import breedsData from '@content/data/breeds.json'
import techniquesData from '@content/data/techniques.json'
import tournamentsData from '@content/data/tournaments.json'
import tuningData from '@content/data/tuning.json'
import {
    breedsFileSchema,
    foodsFileSchema,
    nextRank,
    RANK_IDS,
    rankIndex,
    STAT_IDS,
    TECHNIQUE_CLASSES,
    techniqueSchema,
    techniquesFileSchema,
    tournamentSchema,
    tournamentsFileSchema,
    trainingFileSchema,
    tuningSchema,
} from '@content/schema/index'
import type { Technique } from '@content/schema/index'
import { crossCheck, loadContent } from '@content/validate'

describe('content', () => {
    it('loads the committed data', () => {
        const content = loadContent()
        expect(content.breeds).toHaveLength(12)
        expect(content.drills).toHaveLength(4)
        expect(content.foods).toHaveLength(3)
        expect(content.tournaments).toHaveLength(content.tuning.calendar.monthsPerYear)
        expect(content.pastimes).toHaveLength(6)
        expect(content.habits).toHaveLength(8)
        expect(content.tuning.version).toBe(6)
    })

    it('exposes exactly six stats on every breed and drill', () => {
        const content = loadContent()
        expect(STAT_IDS).toHaveLength(6)
        for (const breed of content.breeds) {
            expect(Object.keys(breed.baseStats).toSorted()).toEqual([...STAT_IDS].toSorted())
            expect(Object.keys(breed.affinity).toSorted()).toEqual([...STAT_IDS].toSorted())
        }
        for (const drill of content.drills) {
            expect(Object.keys(drill.gains).toSorted()).toEqual([...STAT_IDS].toSorted())
        }
    })

    it('reads every tuning key the sim uses', () => {
        const { tuning } = loadContent()
        expect(Object.keys(tuning.intensity).toSorted()).toEqual(['hard', 'light', 'normal'])
        expect(tuning.scale).toBeGreaterThan(0)
        expect(tuning.stats.cap).toBeGreaterThan(0)
        expect(tuning.mistreatment.fatigue.threshold).toBeGreaterThan(0)
        expect(tuning.calendar.monthsPerYear).toBeGreaterThan(0)
        expect(tuning.money.boundPerMonth).toBeGreaterThan(0)
        expect(tuning.battle.tempo.threshold).toBeGreaterThan(0)
        expect(tuning.battle.maxActions).toBeGreaterThan(0)
        expect(tuning.coach.slots).toBeGreaterThan(0)
        expect(tuning.coach.perPoint).toBeGreaterThanOrEqual(0)
        expect(tuning.combine.inheritance).toBeLessThan(tuning.scale)
        expect(tuning.shrine.base.spread).toBeGreaterThanOrEqual(0)
        expect(tuning.shrine.affinity.spread).toBeGreaterThanOrEqual(0)
        expect(tuning.shrine.lifespan.spread).toBeGreaterThanOrEqual(0)
    })

    it('rejects a breed missing a stat', () => {
        const broken = structuredClone(breedsData) as { breeds: { baseStats: Record<string, number> }[] }
        const first = broken.breeds[0]
        if (first === undefined) {
            throw new Error('fixture has no breeds')
        }
        delete first.baseStats['poise']
        expect(() => breedsFileSchema.parse(broken)).toThrow(z.ZodError)
    })

    it('rejects a tuning file with an extra key', () => {
        expect(() => tuningSchema.parse({ ...tuningData, wobble: 3 })).toThrow(z.ZodError)
    })

    it('rejects a drill or food with an unknown field', () => {
        expect(() =>
            trainingFileSchema.parse({
                version: 1,
                drills: [{ id: 'x', name: 'X', gains: {}, fatigue: 1, stress: 1 }],
            }),
        ).toThrow(z.ZodError)
        expect(() =>
            foodsFileSchema.parse({
                version: 1,
                foods: [{ id: 'x', name: 'X', fullness: 1, weight: 0, stress: 0, colour: 'red' }],
            }),
        ).toThrow(z.ZodError)
    })

    it('rejects duplicate ids across a collection', () => {
        const content = loadContent()
        const first = content.breeds[0]
        if (first === undefined) {
            throw new Error('content has no breeds')
        }
        expect(() => {
            crossCheck({ ...content, breeds: [first, first] })
        }).toThrow(/duplicate breed id/u)
    })

    it('rejects a drill that raises nothing', () => {
        const content = loadContent()
        const inert = {
            id: 'inert',
            name: 'Inert',
            gains: { might: 0, guard: 0, pace: 0, wit: 0, grit: 0, poise: 0 },
            fatigue: 1,
            stress: 1,
        }
        expect(() => {
            crossCheck({ ...content, drills: [inert] })
        }).toThrow(/raises no stat/u)
    })
})

describe('the rank ladder', () => {
    it('runs E to A with no demotion step', () => {
        expect([...RANK_IDS]).toEqual(['E', 'D', 'C', 'B', 'A'])
        expect(RANK_IDS.map((rank) => rankIndex(rank))).toEqual([0, 1, 2, 3, 4])
        expect(RANK_IDS.map((rank) => nextRank(rank))).toEqual(['D', 'C', 'B', 'A', 'A'])
    })
})

describe('tournament content', () => {
    const shipped = tournamentsData.tournaments[0]
    if (shipped === undefined) {
        throw new Error('fixture has no tournaments')
    }

    it('parses the committed file against its schema', () => {
        expect(() => tournamentsFileSchema.parse(tournamentsData)).not.toThrow(z.ZodError)
    })

    it('parses a valid tournament', () => {
        const parsed = tournamentSchema.parse(structuredClone(shipped))
        expect(parsed.opponents.length).toBeGreaterThan(0)
        expect(RANK_IDS).toContain(parsed.rank)
    })

    it('rejects an opponent missing a stat', () => {
        const broken = structuredClone(shipped) as { opponents: { stats: Record<string, number> }[] }
        const first = broken.opponents[0]
        if (first === undefined) {
            throw new Error('fixture has no opponents')
        }
        delete first.stats['poise']
        expect(() => tournamentSchema.parse(broken)).toThrow(z.ZodError)
    })

    it('rejects an opponent that would never act', () => {
        const still = structuredClone(shipped) as { opponents: { stats: Record<string, number> }[] }
        const first = still.opponents[0]
        if (first === undefined) {
            throw new Error('fixture has no opponents')
        }
        first.stats['pace'] = 0
        expect(() => tournamentSchema.parse(still)).toThrow(z.ZodError)
    })

    it('gives every rank a tournament and every prize a ceiling', () => {
        const content = loadContent()
        for (const rank of RANK_IDS) {
            expect(content.tournaments.some((t) => t.rank === rank)).toBe(true)
        }
        for (const tournament of content.tournaments) {
            expect(tournament.prize).toBeLessThanOrEqual(content.tuning.money.boundPerMonth)
            expect(tournament.monthOfYear).toBeLessThan(content.tuning.calendar.monthsPerYear)
        }
    })

    it('rejects a ladder with a rank nothing can be promoted to', () => {
        const content = loadContent()
        const withoutB = content.tournaments.filter((t) => t.rank !== 'B')
        expect(() => {
            crossCheck({ ...content, tournaments: withoutB })
        }).toThrow(/rank 'B' has no tournament/u)
    })

    it('rejects a meet outside the calendar and a prize above the money bound', () => {
        const content = loadContent()
        const first = content.tournaments[0]
        if (first === undefined) {
            throw new Error('content has no tournaments')
        }
        const offCalendar = { ...first, monthOfYear: content.tuning.calendar.monthsPerYear }
        expect(() => {
            crossCheck({ ...content, tournaments: [offCalendar] })
        }).toThrow(/falls on month/u)

        const overpaid = { ...first, prize: content.tuning.money.boundPerMonth + 1 }
        expect(() => {
            crossCheck({ ...content, tournaments: [overpaid] })
        }).toThrow(/money.boundPerMonth/u)
    })

    it('rejects one bracket listing the same opponent twice', () => {
        const content = loadContent()
        const first = content.tournaments[0]
        const opponent = first?.opponents[0]
        if (first === undefined || opponent === undefined) {
            throw new Error('content has no opponents')
        }
        const doubled = { ...first, opponents: [opponent, opponent] }
        expect(() => {
            crossCheck({ ...content, tournaments: [doubled] })
        }).toThrow(/twice/u)
    })
})

describe('technique content', () => {
    const content = loadContent()

    /** The shipped technique with this id, or a failure that names it. */
    function technique(id: string): Technique {
        const found = content.techniques.find((candidate) => candidate.id === id)
        if (found === undefined) {
            throw new Error(`content has no technique '${id}'`)
        }
        return found
    }

    /** The same content with one technique replaced, for a rejection test. */
    function withTechnique(replacement: Technique) {
        return {
            ...content,
            techniques: content.techniques.map((candidate) =>
                candidate.id === replacement.id ? replacement : candidate,
            ),
        }
    }

    it('parses the committed file against its schema', () => {
        expect(() => techniquesFileSchema.parse(techniquesData)).not.toThrow(z.ZodError)
        expect(content.techniques.length).toBeGreaterThan(0)
        expect(techniquesData.version).toBe(3)
    })

    it('parses a valid technique and rejects one missing its thresholds', () => {
        const shipped = structuredClone(technique('ram')) as Record<string, unknown>
        expect(() => techniqueSchema.parse(shipped)).not.toThrow(z.ZodError)
        delete shipped['requires']
        expect(() => techniqueSchema.parse(shipped)).toThrow(z.ZodError)
    })

    it('ships at least one technique per class and an innate attack for every breed', () => {
        for (const className of TECHNIQUE_CLASSES) {
            expect(content.techniques.some((candidate) => candidate.class === className)).toBe(true)
        }
        for (const breed of content.breeds) {
            const armed = content.techniques.filter(
                (candidate) => candidate.innate && candidate.class !== 'ward' && candidate.breeds.includes(breed.id),
            )
            expect(armed.length).toBeGreaterThan(0)
        }
    })

    it('resolves every opponent technique id and gives every opponent an attack', () => {
        const known = new Map(content.techniques.map((candidate) => [candidate.id, candidate]))
        for (const tournament of content.tournaments) {
            for (const opponent of tournament.opponents) {
                expect(opponent.techniques.length).toBeGreaterThan(0)
                expect(TECHNIQUE_CLASSES).toContain(opponent.stance)
                const resolved = opponent.techniques.map((id) => known.get(id))
                expect(resolved.every((candidate) => candidate !== undefined)).toBe(true)
                expect(resolved.some((candidate) => candidate?.class !== 'ward')).toBe(true)
            }
        }
    })

    it('rejects a ward that hits', () => {
        const ward = technique('set-guard')
        expect(() => {
            crossCheck(withTechnique({ ...ward, accuracy: 50 }))
        }).toThrow(/never rolled/u)
        expect(() => {
            crossCheck(withTechnique({ ...ward, power: content.tuning.scale + 1 }))
        }).toThrow(/more than a whole hit/u)
    })

    it('rejects a bypass on a ward and one that goes through more than a ward', () => {
        // `bypass` is the attack's side of the class triangle, so a ward carrying
        // one is a content mistake and an attack that goes through more than a
        // whole brace is arithmetic that has no meaning (ADR 0013).
        const ward = technique('set-guard')
        expect(() => {
            crossCheck(withTechnique({ ...ward, bypass: 100 }))
        }).toThrow(/bypasses a ward/u)
        const blow = technique('plain-blow')
        expect(() => {
            crossCheck(withTechnique({ ...blow, bypass: content.tuning.scale + 1 }))
        }).toThrow(/more than a whole ward/u)
    })

    it('rejects a breed that cannot fight in one of the stances', () => {
        // Selection falls through, so a breed with nothing in a class fights that
        // stance in another one: two of its three stances would be the same
        // policy wearing different names (ADR 0013).
        const ward = technique('set-guard')
        const breed = ward.breeds[0] ?? ''
        expect(() => {
            crossCheck(withTechnique({ ...ward, breeds: ward.breeds.filter((candidate) => candidate !== breed) }))
        }).toThrow(/cannot fight in that stance/u)
    })

    it('rejects an attack that counters and a technique that costs no tempo', () => {
        const blow = technique('plain-blow')
        expect(() => {
            crossCheck(withTechnique({ ...blow, counter: 100 }))
        }).toThrow(/only a ward does/u)
        expect(() => {
            crossCheck(withTechnique({ ...blow, tempo: 0 }))
        }).toThrow(/costs no tempo/u)
    })

    it('rejects a technique naming an unknown drill or an unknown breed', () => {
        const ram = technique('ram')
        expect(() => {
            crossCheck(withTechnique({ ...ram, drill: 'nope' }))
        }).toThrow(/unknown drill 'nope'/u)
        expect(() => {
            crossCheck(withTechnique({ ...ram, breeds: ['no-such-breed'] }))
        }).toThrow(/unknown breed/u)
    })

    it('ties innate to having no drill and no thresholds', () => {
        const blow = technique('plain-blow')
        expect(() => {
            crossCheck(withTechnique({ ...blow, drill: 'stone-haul' }))
        }).toThrow(/also names a drill/u)
        expect(() => {
            crossCheck(withTechnique({ ...blow, requires: { ...blow.requires, might: 5 } }))
        }).toThrow(/threshold it cannot have met/u)

        const ram = technique('ram')
        const { drill: _drill, ...taught } = ram
        expect(() => {
            crossCheck(withTechnique({ ...taught, innate: false }))
        }).toThrow(/nothing teaches it/u)
    })

    it('rejects a class with no technique', () => {
        expect(() => {
            crossCheck({
                ...content,
                techniques: content.techniques.filter((candidate) => candidate.class !== 'ward'),
            })
        }).toThrow(/class 'ward' has no technique/u)
    })

    it('rejects a breed no innate attack lists', () => {
        const blow = technique('plain-blow')
        const orphaned = content.breeds.at(-1)
        if (orphaned === undefined) {
            throw new Error('content has no breeds')
        }
        expect(() => {
            crossCheck(withTechnique({ ...blow, breeds: blow.breeds.filter((breed) => breed !== orphaned.id) }))
        }).toThrow(/has no innate attack/u)
    })

    it('rejects an opponent that cannot attack or names a technique content lacks', () => {
        const first = content.tournaments[0]
        const opponent = first?.opponents[0]
        if (first === undefined || opponent === undefined) {
            throw new Error('content has no opponents')
        }

        const warding = { ...first, opponents: [{ ...opponent, techniques: ['set-guard'] }] }
        expect(() => {
            crossCheck({ ...content, tournaments: [warding] })
        }).toThrow(/only wards/u)

        const unknown = { ...first, opponents: [{ ...opponent, techniques: ['no-such-move'] }] }
        expect(() => {
            crossCheck({ ...content, tournaments: [unknown] })
        }).toThrow(/unknown technique/u)
    })
})

describe('the ratchet blocks', () => {
    it('ships a coach block and a combine block that converges', () => {
        const { tuning } = loadContent()
        expect(tuning.coach.slots).toBeGreaterThanOrEqual(1)
        expect(tuning.coach.perStatCap).toBeLessThanOrEqual(tuning.coach.totalCap)
        expect(tuning.coach.totalCap).toBeLessThanOrEqual(tuning.scale)
        expect(tuning.combine.inheritance).toBeLessThan(tuning.scale)
    })

    it('rejects a file missing the combine block', () => {
        const { combine: _combine, ...withoutCombine } = tuningData
        expect(() => tuningSchema.parse(withoutCombine)).toThrow(z.ZodError)
    })

    it('rejects a file missing the coach block', () => {
        const { coach: _coach, ...withoutCoach } = tuningData
        expect(() => tuningSchema.parse(withoutCoach)).toThrow(z.ZodError)
    })

    it('rejects a roster with no slots', () => {
        expect(() => tuningSchema.parse({ ...tuningData, coach: { ...tuningData.coach, slots: 0 } })).toThrow(
            z.ZodError,
        )
    })

    it('rejects an inheritance fraction that would compound', () => {
        const content = loadContent()
        const tuning = { ...content.tuning, combine: { ...content.tuning.combine, inheritance: content.tuning.scale } }
        expect(() => {
            crossCheck({ ...content, tuning })
        }).toThrow(/combine.inheritance/u)
    })

    it('rejects a coach cap above scale, or a per-coach cap above the total', () => {
        const content = loadContent()
        const oversized = {
            ...content.tuning,
            coach: { ...content.tuning.coach, totalCap: content.tuning.scale + 1 },
        }
        expect(() => {
            crossCheck({ ...content, tuning: oversized })
        }).toThrow(/coach.totalCap/u)

        const lopsided = {
            ...content.tuning,
            coach: { ...content.tuning.coach, perStatCap: content.tuning.coach.totalCap + 1 },
        }
        expect(() => {
            crossCheck({ ...content, tuning: lopsided })
        }).toThrow(/coach.perStatCap/u)
    })
})

describe('the tuning file', () => {
    it('rejects a file with no battle block', () => {
        const { battle: _battle, ...withoutBattle } = tuningData
        expect(() => tuningSchema.parse(withoutBattle)).toThrow(z.ZodError)
    })

    it('rejects a file with no calendar or money block', () => {
        const { calendar: _calendar, ...withoutCalendar } = tuningData
        expect(() => tuningSchema.parse(withoutCalendar)).toThrow(z.ZodError)
        const { money: _money, ...withoutMoney } = tuningData
        expect(() => tuningSchema.parse(withoutMoney)).toThrow(z.ZodError)
    })
})

describe('the shrine block', () => {
    it('ships bands every breed clears on all four checks', () => {
        const content = loadContent()
        const { shrine, stats } = content.tuning
        for (const breed of content.breeds) {
            for (const stat of STAT_IDS) {
                expect(breed.baseStats[stat] - shrine.base.spread).toBeGreaterThanOrEqual(0)
                expect(breed.baseStats[stat] + shrine.base.spread).toBeLessThanOrEqual(stats.cap)
                expect(breed.affinity[stat] - shrine.affinity.spread).toBeGreaterThanOrEqual(1)
            }
            expect(breed.lifespanMonths - shrine.lifespan.spread).toBeGreaterThanOrEqual(1)
        }
    })

    it('rejects a file missing the shrine block', () => {
        const { shrine: _shrine, ...withoutShrine } = tuningData
        expect(() => tuningSchema.parse(withoutShrine)).toThrow(z.ZodError)
    })

    it('rejects a negative spread', () => {
        expect(() =>
            tuningSchema.parse({
                ...tuningData,
                shrine: { ...tuningData.shrine, base: { spread: -1 } },
            }),
        ).toThrow(z.ZodError)
    })

    // Hushbell's might is the tightest base stat in content at 10, so a spread
    // above it is the first band that can read a creature below zero.
    it('rejects a base spread that can read below zero', () => {
        const content = loadContent()
        const lowest = Math.min(...content.breeds.flatMap((breed) => STAT_IDS.map((stat) => breed.baseStats[stat])))
        const tuning = {
            ...content.tuning,
            shrine: { ...content.tuning.shrine, base: { spread: lowest + 1 } },
        }
        expect(() => {
            crossCheck({ ...content, tuning })
        }).toThrow(/below 0/u)
    })

    it('rejects a base spread that can read above the cap', () => {
        const content = loadContent()
        const first = content.breeds[0]
        if (first === undefined) {
            throw new Error('content has no breeds')
        }
        // A breed sitting exactly on the cap: any spread at all reads above it,
        // and no other shrine check can fire first. The other two breeds stay so
        // the innate techniques that list them still resolve.
        const atTheCap = {
            ...first,
            baseStats: Object.fromEntries(
                STAT_IDS.map((stat) => [stat, content.tuning.stats.cap]),
            ) as typeof first.baseStats,
        }
        const tuning = {
            ...content.tuning,
            shrine: { ...content.tuning.shrine, base: { spread: 1 } },
        }
        expect(() => {
            crossCheck({ ...content, breeds: [atTheCap, ...content.breeds.slice(1)], tuning })
        }).toThrow(/above stats.cap/u)
    })

    // Hushbell's might affinity is 500, the lowest of all: a spread of 700 reads it below 0,
    // and a creature that cannot train a stat at all is not a valid reading.
    it('rejects an affinity spread that can zero a stat', () => {
        const content = loadContent()
        const tuning = {
            ...content.tuning,
            shrine: { ...content.tuning.shrine, affinity: { spread: 700 } },
        }
        expect(() => {
            crossCheck({ ...content, tuning })
        }).toThrow(/zero breed/u)
    })

    // Cinderstrut lives 60 months: a spread of 60 reads a newborn dead on arrival.
    it('rejects a lifespan spread that can kill a newborn', () => {
        const content = loadContent()
        const tuning = {
            ...content.tuning,
            shrine: { ...content.tuning.shrine, lifespan: { spread: 60 } },
        }
        expect(() => {
            crossCheck({ ...content, tuning })
        }).toThrow(/dead on arrival/u)
    })
})
