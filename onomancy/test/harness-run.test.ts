import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { REFERENCE_KEYWORD } from '@harness/reference'
import { CLIMBABLE_RANKS, runLifecycle } from '@harness/run'
import { neighbours, sweepSample } from '@harness/sweep'
import { dispositionNames, policies, policyNames } from '@policies/index'
import { consultShrine, initialState, innateTechniques, RANK_IDS, SHRINE_VERSION } from '@sim/index'

import { content } from './helpers.ts'

const TSX = join(process.cwd(), 'node_modules', '.bin', 'tsx')
const HARNESS = join('src', 'harness', 'index.ts')
const temp = mkdtempSync(join(tmpdir(), 'onomancy-harness-'))

afterAll(() => {
    rmSync(temp, { recursive: true, force: true })
})

function harness(args: readonly string[]): { stdout: string; status: number } {
    try {
        return { stdout: execFileSync(TSX, [HARNESS, ...args], { encoding: 'utf8' }), status: 0 }
    } catch (error) {
        const failure = error as { stdout?: string; status?: number }
        return { stdout: failure.stdout ?? '', status: failure.status ?? 1 }
    }
}

describe('runLifecycle', () => {
    it('records the months lived and the stats at death', () => {
        for (const name of policyNames) {
            const result = runLifecycle(policies[name], 1, REFERENCE_KEYWORD, content, name)
            expect(result.lifetimeMonths).toBeGreaterThan(0)
            expect(result.finalStatTotal).toBeGreaterThan(0)
            expect(result.peakRank).toBeGreaterThanOrEqual(0)
            expect(result.finalMoney).toBeGreaterThanOrEqual(0)
            expect(Object.keys(result.promotionMonth).toSorted()).toEqual([...CLIMBABLE_RANKS].toSorted())
            // A creature always dies knowing at least what it arrived knowing.
            const innate = innateTechniques(consultShrine(REFERENCE_KEYWORD, content).breed, content)
            expect(result.techniquesKnown.length).toBeGreaterThanOrEqual(innate.length)
            for (const id of innate) {
                expect(result.techniquesKnown).toContain(id)
            }
        }
    })

    it('is a function of the seed and the keyword alone', () => {
        expect(runLifecycle(policies.balanced, 42, REFERENCE_KEYWORD, content)).toEqual(
            runLifecycle(policies.balanced, 42, REFERENCE_KEYWORD, content),
        )
        expect(runLifecycle(policies.balanced, 42, REFERENCE_KEYWORD, content)).not.toEqual(
            runLifecycle(policies.balanced, 43, REFERENCE_KEYWORD, content),
        )
    })

    // Every number in the single-mode snapshot is this creature's, and the
    // header says so. The keyword was fixed before the hash was written and is
    // not to be changed on account of what it reads to (design D8).
    it('starts every single-mode run from the reference creature', () => {
        for (let index = 0; index < 5; index += 1) {
            const start = initialState(1 + index, REFERENCE_KEYWORD, content)
            expect(start.creature.origin).toEqual(consultShrine(REFERENCE_KEYWORD, content))
            expect(start.creature.origin.keyword).toBe('reference')
        }
    })

    it('records the month each promotion landed, and nothing for a rank never held', () => {
        const result = runLifecycle(policies.balanced, 42, REFERENCE_KEYWORD, content, 'balanced')

        // The CLI drives the same lifecycle; the two must agree month for month.
        const TSX_CLI = join('src', 'cli', 'index.ts')
        const stdout = execFileSync(TSX, [TSX_CLI, '--seed', '42', '--policy', 'balanced', '--until-death', '--json'], {
            encoding: 'utf8',
        })
        const run = JSON.parse(stdout) as {
            summary: {
                lifetimeMonths: number
                peakRank: string
                promotionMonth: Record<string, number | null>
                finalMoney: number
                finalStatTotal: number
            }
        }

        expect(run.summary.lifetimeMonths).toBe(result.lifetimeMonths)
        expect(run.summary.peakRank).toBe(RANK_IDS[result.peakRank])
        expect(run.summary.finalMoney).toBe(result.finalMoney)
        expect(run.summary.finalStatTotal).toBe(result.finalStatTotal)
        expect(run.summary.promotionMonth).toEqual(result.promotionMonth)

        for (const rank of CLIMBABLE_RANKS) {
            const month = result.promotionMonth[rank]
            if (month === null) {
                continue
            }
            expect(month).toBeGreaterThanOrEqual(0)
            expect(month).toBeLessThanOrEqual(result.lifetimeMonths)
        }
    })

    it('rejects a policy that stops making progress', () => {
        expect(() =>
            runLifecycle(() => ({ type: 'feed', food: 'no-such-food' }), 1, REFERENCE_KEYWORD, content, 'broken'),
        ).toThrow(/no effect/u)
    })
})

/** The character mode's file, under any `--out`. */
const CHARACTER = join('character', 'character.json')
const BREEDS = join('breeds', 'breeds.json')

const read = (dir: string) => readFileSync(join(dir, 'raising-loop.json'), 'utf8')

describe('the harness entry point', () => {
    it('writes a byte-identical snapshot on two identical runs', () => {
        const first = join(temp, 'first')
        const second = join(temp, 'second')
        // A failing design assertion still writes the file; only the exit code
        // carries the verdict, so this test reads bytes and not status.
        harness(['--mode', 'single', '--runs', '50', '--out', first])
        harness(['--mode', 'single', '--runs', '50', '--out', second])

        expect(read(second)).toBe(read(first))
    })

    it('records the run count, the versions, the keyword, and every policy', () => {
        const out = join(temp, 'shape')
        harness(['--mode', 'single', '--runs', '20', '--seed', '7', '--out', out])
        const snapshot = JSON.parse(readFileSync(join(out, 'raising-loop.json'), 'utf8')) as {
            version: number
            seed: number
            runs: number
            keyword: string
            shrineVersion: number
            tuningVersion: number
            policies: Record<
                string,
                {
                    promotion: Record<string, unknown>
                    techniquesKnown: { min: number }
                    learned: Record<string, number>
                }
            >
            assertions: { id: string; passed: boolean }[]
        }

        expect(snapshot.version).toBe(4)
        expect(snapshot.seed).toBe(7)
        expect(snapshot.runs).toBe(20)
        expect(snapshot.keyword).toBe(REFERENCE_KEYWORD)
        expect(snapshot.shrineVersion).toBe(SHRINE_VERSION)
        // Every innate technique the reference creature's breed lists is known by
        // every run, and one no breed of its lists is known by none. The block is
        // a check on the harness as much as a reading of the player.
        const breed = consultShrine(REFERENCE_KEYWORD, content).breed
        for (const summaries of Object.values(snapshot.policies)) {
            expect(Object.keys(summaries.promotion).toSorted()).toEqual([...CLIMBABLE_RANKS].toSorted())
            expect(Object.keys(summaries.learned)).toEqual(content.techniques.map((t) => t.id))
            for (const technique of content.techniques) {
                if (technique.innate && technique.breeds.includes(breed)) {
                    expect(summaries.learned[technique.id]).toBe(1000)
                }
                if (!technique.breeds.includes(breed)) {
                    expect(summaries.learned[technique.id]).toBe(0)
                }
            }
            expect(summaries.techniquesKnown.min).toBeGreaterThanOrEqual(innateTechniques(breed, content).length)
        }
        expect(snapshot.tuningVersion).toBe(content.tuning.version)
        expect(Object.keys(snapshot.policies)).toEqual([...policyNames].toSorted())
        expect(snapshot.assertions.map((a) => a.id)).toEqual([
            'train-heavy-lives-shorter',
            'train-heavy-climbs-higher',
            'train-heavy-ends-stronger',
            'balanced-reaches-rank-a',
            'money-stays-bounded',
        ])
    })

    it('exits non-zero on an unknown policy', () => {
        expect(harness(['--policy', 'nope', '--runs', '5']).status).not.toBe(0)
    })

    it('exits non-zero on an unknown mode', () => {
        expect(harness(['--mode', 'nope', '--runs', '5']).status).not.toBe(0)
    })

    it('matches the committed snapshot when run with its own settings', () => {
        const committed = JSON.parse(readFileSync(join('snapshots', 'raising-loop.json'), 'utf8')) as {
            seed: number
            runs: number
        }
        const out = join(temp, 'committed')
        harness(['--mode', 'single', '--runs', String(committed.runs), '--seed', String(committed.seed), '--out', out])
        expect(readFileSync(join(out, 'raising-loop.json'), 'utf8')).toBe(
            readFileSync(join('snapshots', 'raising-loop.json'), 'utf8'),
        )
    }, 60_000)
})

describe('chained mode', () => {
    const CHAINED = join('generations', 'chained-runs.json')

    it('leaves the chained and sweep snapshots alone in single mode', () => {
        const out = join(temp, 'single-only')
        harness(['--mode', 'single', '--runs', '20', '--out', out])
        expect(existsSync(join(out, 'raising-loop.json'))).toBe(true)
        expect(existsSync(join(out, CHAINED))).toBe(false)
        expect(existsSync(join(out, 'shrine', 'keyword-sweep.json'))).toBe(false)
    })

    it('leaves the single snapshot alone in chained mode', () => {
        const out = join(temp, 'chained-only')
        harness(['--mode', 'chained', '--chain-runs', '4', '--generations', '3', '--out', out])
        expect(existsSync(join(out, CHAINED))).toBe(true)
        expect(existsSync(join(out, 'raising-loop.json'))).toBe(false)
    })

    it('writes all five files in the default mode', () => {
        const out = join(temp, 'both')
        harness([
            '--runs',
            '20',
            '--chain-runs',
            '4',
            '--generations',
            '3',
            '--keywords',
            '4',
            '--keyword-runs',
            '4',
            '--habit-runs',
            '1',
            '--breed-runs',
            '2',
            '--hash-samples',
            '200',
            '--out',
            out,
        ])
        expect(existsSync(join(out, 'raising-loop.json'))).toBe(true)
        expect(existsSync(join(out, BREEDS))).toBe(true)
        expect(existsSync(join(out, CHAINED))).toBe(true)
        expect(existsSync(join(out, 'shrine', 'keyword-sweep.json'))).toBe(true)
        expect(existsSync(join(out, CHARACTER))).toBe(true)
    }, 60_000)

    it('writes a byte-identical chained snapshot on two identical runs', () => {
        const args = ['--mode', 'chained', '--chain-runs', '6', '--generations', '4']
        const first = join(temp, 'chained-first')
        const second = join(temp, 'chained-second')
        harness([...args, '--out', first])
        harness([...args, '--out', second])
        expect(readFileSync(join(second, CHAINED), 'utf8')).toBe(readFileSync(join(first, CHAINED), 'utf8'))
    })

    it('records every disposition, every comparison, and every assertion', () => {
        const out = join(temp, 'chained-shape')
        harness(['--mode', 'chained', '--chain-runs', '5', '--generations', '4', '--seed', '3', '--out', out])
        const snapshot = JSON.parse(readFileSync(join(out, CHAINED), 'utf8')) as {
            version: number
            seed: number
            chainRuns: number
            generations: number
            raisingPolicy: string
            keyword: string
            shrineVersion: number
            tuningVersion: number
            dispositions: Record<
                string,
                {
                    generations: { count: number; offspring: number; techniquesKnown: { min: number } }[]
                    increments: unknown[]
                }
            >
            comparisons: Record<string, unknown[]>
            assertions: { id: string; passed: boolean }[]
        }

        expect(snapshot.version).toBe(3)
        expect(snapshot.seed).toBe(3)
        expect(snapshot.chainRuns).toBe(5)
        expect(snapshot.generations).toBe(4)
        expect(snapshot.raisingPolicy).toBe('balanced')
        expect(snapshot.keyword).toBe(REFERENCE_KEYWORD)
        expect(snapshot.shrineVersion).toBe(SHRINE_VERSION)
        expect(snapshot.tuningVersion).toBe(content.tuning.version)
        expect(Object.keys(snapshot.dispositions)).toEqual([...dispositionNames])

        for (const [name, taken] of Object.entries(snapshot.dispositions)) {
            expect(taken.generations).toHaveLength(4)
            expect(taken.increments).toHaveLength(3)
            const innate = innateTechniques(consultShrine(REFERENCE_KEYWORD, content).breed, content).length
            for (const generation of taken.generations) {
                expect(generation.count).toBe(5)
                // Every generation arrives knowing its breed's innate techniques, so
                // the floor of the summary is that count whatever the ratchet did.
                expect(generation.techniquesKnown.min).toBeGreaterThanOrEqual(innate)
            }
            // Only the combining dispositions ever seat an offspring, and never at
            // generation 0: the farm's first creature comes from the shrine.
            expect(taken.generations[0]?.offspring).toBe(0)
            if (name === 'always-combine') {
                expect(taken.generations[1]?.offspring).toBe(1000)
            }
            if (name === 'no-ratchet' || name === 'always-coach') {
                expect(taken.generations.every((g) => g.offspring === 0)).toBe(true)
            }
        }

        expect(Object.keys(snapshot.comparisons)).toEqual([
            'always-coach-vs-always-combine',
            'coach-then-combine-vs-always-coach',
            'coach-then-combine-vs-always-combine',
            'always-coach-vs-no-ratchet',
            'always-combine-vs-no-ratchet',
            'coach-then-combine-vs-no-ratchet',
        ])

        expect(snapshot.assertions.map((a) => a.id)).toEqual([
            'ratchet-climbs',
            'ratchet-strengthens',
            'ratchet-does-not-regress',
            'ratchet-decelerates',
            'ratchet-stays-under-the-cap',
            'coaching-leads-somewhere',
            'combining-leads-somewhere',
            'both-beat-either',
            'control-is-flat',
            'chained-money-stays-bounded',
        ])
    })

    it('matches the committed chained snapshot when run with its own settings', () => {
        const committed = JSON.parse(readFileSync(join('snapshots', 'generations', 'chained-runs.json'), 'utf8')) as {
            seed: number
            chainRuns: number
            generations: number
        }
        const out = join(temp, 'chained-committed')
        harness([
            '--mode',
            'chained',
            '--chain-runs',
            String(committed.chainRuns),
            '--generations',
            String(committed.generations),
            '--seed',
            String(committed.seed),
            '--out',
            out,
        ])
        expect(readFileSync(join(out, CHAINED), 'utf8')).toBe(
            readFileSync(join('snapshots', 'generations', 'chained-runs.json'), 'utf8'),
        )
    }, 180_000)
})

describe('sweep mode', () => {
    const SWEEP = join('shrine', 'keyword-sweep.json')
    const SMALL = ['--mode', 'sweep', '--keywords', '6', '--keyword-runs', '4', '--hash-samples', '300', '--seed', '2']

    it('writes a byte-identical sweep snapshot on two identical runs', () => {
        const first = join(temp, 'sweep-first')
        const second = join(temp, 'sweep-second')
        harness([...SMALL, '--out', first])
        harness([...SMALL, '--out', second])
        expect(readFileSync(join(second, SWEEP), 'utf8')).toBe(readFileSync(join(first, SWEEP), 'utf8'))
    }, 60_000)

    it('leaves the other two snapshots alone', () => {
        const out = join(temp, 'sweep-only')
        harness([...SMALL, '--out', out])
        expect(existsSync(join(out, SWEEP))).toBe(true)
        expect(existsSync(join(out, 'raising-loop.json'))).toBe(false)
        expect(existsSync(join(out, 'generations', 'chained-runs.json'))).toBe(false)
    })

    it('records the header, the samples, the keyword rows, and every assertion', () => {
        const out = join(temp, 'sweep-shape')
        harness([...SMALL, '--out', out])
        const snapshot = JSON.parse(readFileSync(join(out, SWEEP), 'utf8')) as {
            version: number
            seed: number
            keywords: number
            keywordRuns: number
            hashSamples: number
            shrineVersion: number
            tuningVersion: number
            uniformity: Record<string, { size: number; chiSquareMilli: number }>
            keywordRows: { keyword: string; breed: string; floorShare: number }[]
            corners: Record<string, { floor: { floorShare: number }; ceiling: unknown }>
            spread: { pairShare: number; noiseFloor: number }
            play: { drill: { contrarianShare: number }; cadence: unknown; stance: unknown }
            access: {
                cells: { stats: string; access: string; learnedShare: number }[]
                byBreed: { breed: string; delta: number }[]
            }
            assertions: { id: string }[]
        }

        expect(snapshot.version).toBe(3)
        expect(snapshot.seed).toBe(2)
        expect(snapshot.keywords).toBe(6)
        expect(snapshot.keywordRuns).toBe(4)
        expect(snapshot.hashSamples).toBe(300)
        expect(snapshot.shrineVersion).toBe(SHRINE_VERSION)
        expect(snapshot.tuningVersion).toBe(content.tuning.version)

        expect(snapshot.uniformity['hash']?.size).toBe(300)
        expect(snapshot.uniformity['short']?.size).toBe(702)

        // Keyword rows are in sample order, so a tuning diff reads as changed
        // numbers and never as moved rows.
        expect(snapshot.keywordRows.map((row) => row.keyword)).toEqual([...sweepSample(2, 6)])
        expect(Object.keys(snapshot.corners)).toEqual(content.breeds.map((breed) => breed.id))

        // Each breed gets a cell for itself and each neighbour, and its own is the
        // breed under its own access -- the control its row is read against.
        const breeds = content.breeds.map((breed) => breed.id)
        expect(snapshot.access.cells.map((cell) => `${cell.stats}|${cell.access}`)).toEqual(
            breeds.flatMap((stats, i) => neighbours(i, content).map((access) => `${stats}|${access.id}`)),
        )
        expect(snapshot.access.byBreed.map((row) => row.breed)).toEqual(breeds)

        expect(snapshot.assertions.map((assertion) => assertion.id)).toEqual([
            'shrine-breeds-are-uniform-hash',
            'shrine-breeds-are-uniform-short',
            'shrine-no-dead-keywords',
            'shrine-no-dead-corners',
            'shrine-ceilings-differ',
            'shrine-play-differs',
            'no-dominant-technique-class',
            'technique-access-differentiates-breeds',
        ])
    })

    // A committed snapshot is always the reference creature's, so naming a
    // keyword prints and writes nothing -- the same rule `--policy` has.
    it('writes nothing when a keyword is named', () => {
        const out = join(temp, 'other-keyword')
        const { stdout, status } = harness(['--mode', 'single', '--runs', '10', '--keyword', 'fable', '--out', out])
        expect(status).toBe(0)
        expect(existsSync(out)).toBe(false)

        const printed = JSON.parse(stdout) as { keyword: string; origin: unknown }
        expect(printed.keyword).toBe('fable')
        expect(printed.origin).toEqual(consultShrine('fable', content))
    })
})

describe('character mode', () => {
    const args = ['--mode', 'character', '--keywords', '3', '--keyword-runs', '3', '--habit-runs', '2']

    it('writes its own file, byte-identical on two identical runs, and no other', () => {
        const first = join(temp, 'character-first')
        const second = join(temp, 'character-second')
        harness([...args, '--out', first])
        harness([...args, '--out', second])
        expect(readFileSync(join(second, CHARACTER), 'utf8')).toBe(readFileSync(join(first, CHARACTER), 'utf8'))
        expect(existsSync(join(first, 'raising-loop.json'))).toBe(false)

        const snapshot = JSON.parse(readFileSync(join(first, CHARACTER), 'utf8')) as {
            tuningVersion: number
            answers: unknown[]
            pastimes: unknown[]
            habits: { habit: string; cells: Record<string, number> }[]
            assertions: unknown[]
        }
        expect(snapshot.tuningVersion).toBe(content.tuning.version)
        expect(snapshot.answers).toHaveLength(6 + 4)
        expect(snapshot.pastimes).toHaveLength(2)
        expect(snapshot.habits.map((entry) => entry.habit)).toEqual(content.habits.map((habit) => habit.id))
        for (const { cells } of snapshot.habits) {
            expect(Object.keys(cells)).toHaveLength(content.breeds.length * (content.drills.length + 2))
        }
        expect(snapshot.assertions).toHaveLength(7)
    }, 60_000)

    it('is committed at the shipped tuning, with every assertion passing', () => {
        const committed = JSON.parse(readFileSync(join('snapshots', CHARACTER), 'utf8')) as {
            tuningVersion: number
            assertions: { id: string; passed: boolean }[]
        }
        expect(committed.tuningVersion).toBe(content.tuning.version)
        expect(committed.assertions.filter((entry) => !entry.passed)).toEqual([])
    })
})

describe('breeds mode', () => {
    it('writes its own file, byte-identical on two identical runs', () => {
        const args = ['--mode', 'breeds', '--breed-runs', '2']
        const first = join(temp, 'breeds-first')
        const second = join(temp, 'breeds-second')
        harness([...args, '--out', first])
        harness([...args, '--out', second])
        expect(readFileSync(join(second, BREEDS), 'utf8')).toBe(readFileSync(join(first, BREEDS), 'utf8'))
        expect(existsSync(join(first, 'raising-loop.json'))).toBe(false)

        const snapshot = JSON.parse(readFileSync(join(first, BREEDS), 'utf8')) as {
            measures: { measure: string; means: Record<string, number>; leader: string | null }[]
            leads: Record<string, string[]>
        }
        expect(Object.keys(snapshot.leads)).toEqual(content.breeds.map((breed) => breed.id))
        for (const row of snapshot.measures) {
            expect(Object.keys(row.means)).toEqual(content.breeds.map((breed) => breed.id))
        }
        const led = snapshot.measures.filter((row) => row.leader !== null)
        expect(Object.values(snapshot.leads).flat()).toHaveLength(led.length)
    }, 60_000)

    it('is committed at the shipped tuning, with every assertion passing', () => {
        const committed = JSON.parse(readFileSync(join('snapshots', BREEDS), 'utf8')) as {
            tuningVersion: number
            leads: Record<string, string[]>
            assertions: { id: string; passed: boolean }[]
        }
        expect(committed.tuningVersion).toBe(content.tuning.version)
        expect(Object.keys(committed.leads)).toEqual(content.breeds.map((breed) => breed.id))
        expect(committed.assertions.filter((entry) => !entry.passed)).toEqual([])
    })
})
