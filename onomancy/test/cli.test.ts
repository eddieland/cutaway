import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { runFarm } from '@harness/generations'
import { REFERENCE_KEYWORD } from '@harness/reference'
import { CLIMBABLE_RANKS, runLifecycle } from '@harness/run'
import { chain, dispositions, policies } from '@policies/index'
import { consultShrine, innateTechniques, RANK_IDS } from '@sim/index'

import { content } from './helpers.ts'

const TSX = join(process.cwd(), 'node_modules', '.bin', 'tsx')
const CLI = join('src', 'cli', 'index.ts')

/**
 * Room for the largest thing the CLI prints. A multi-generation `--json` farm
 * runs past a megabyte, and `execFileSync`'s default buffer is exactly that:
 * over it the call throws `ENOBUFS`, the catch below hands back a *truncated*
 * stdout, and the test fails as a JSON syntax error a megabyte in rather than
 * as the buffer overrun it is.
 */
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024

function sim(args: readonly string[]): { stdout: string; status: number } {
    try {
        return {
            stdout: execFileSync(TSX, [CLI, ...args], { encoding: 'utf8', maxBuffer: MAX_OUTPUT_BYTES }),
            status: 0,
        }
    } catch (error) {
        const failure = error as { stdout?: string; status?: number }
        return { stdout: failure.stdout ?? '', status: failure.status ?? 1 }
    }
}

describe('pnpm sim', () => {
    it('runs a balanced lifecycle to death and agrees with the harness', () => {
        const { stdout, status } = sim(['--seed', '42', '--policy', 'balanced', '--until-death'])
        expect(status).toBe(0)

        const lines = stdout.trimEnd().split('\n')
        const lastMonth = lines.at(-2)
        expect(lastMonth).toMatch(/life\s+0 /u)

        const expected = runLifecycle(policies.balanced, 42, REFERENCE_KEYWORD, content, 'balanced')
        const promotions = CLIMBABLE_RANKS.map(
            (rank) => `${rank} ${expected.promotionMonth[rank] === null ? '-' : String(expected.promotionMonth[rank])}`,
        ).join(' ')
        expect(lines.at(-1)).toBe(
            [
                `summary: lifetimeMonths ${String(expected.lifetimeMonths)}`,
                `peakRank ${String(RANK_IDS[expected.peakRank])}`,
                `promoted ${promotions}`,
                `finalMoney ${String(expected.finalMoney)}`,
                `finalStatTotal ${String(expected.finalStatTotal)}`,
                `techniques ${expected.techniquesKnown.join(',')}`,
            ].join('  '),
        )
    })

    it('names the innate techniques on the origin line', () => {
        const { stdout } = sim(['--seed', '42', '--policy', 'balanced', '--years', '1'])
        const origin = stdout.split('\n')[1] ?? ''
        const innate = innateTechniques(consultShrine(REFERENCE_KEYWORD, content).breed, content)
        expect(origin).toContain(`techniques ${innate.join(',')}`)
    })

    it('names each technique in the month it was learned, and never again', () => {
        const { stdout } = sim(['--seed', '42', '--policy', 'balanced', '--until-death'])
        const months = stdout.split('\n').filter((line) => line.startsWith('month'))
        const learned = months.flatMap((line) => {
            const named = /learned (\S+)$/u.exec(line)?.[1] ?? '-'
            return named === '-' ? [] : named.split(',')
        })

        expect(learned.length).toBeGreaterThan(0)
        // Each id appears on exactly one month line, and every one of them is in
        // the summary's list.
        expect(new Set(learned).size).toBe(learned.length)
        const summary = stdout.trimEnd().split('\n').at(-1) ?? ''
        for (const id of learned) {
            expect(summary).toContain(id)
        }
    })

    it('shows the months spent competing and what came of them', () => {
        const { stdout } = sim(['--seed', '42', '--policy', 'balanced', '--until-death'])
        const competed = stdout.split('\n').filter((line) => line.includes('compete'))
        expect(competed.length).toBeGreaterThan(0)
        for (const line of competed) {
            // The regimen carries the stance the creature fought in.
            expect(line).toMatch(/compete:(?:strike|feint|ward)\s+(?:won|lost) \d/u)
            expect(line).toMatch(/rank [EDCBA]/u)
            expect(line).toMatch(/money\s+\d/u)
        }
    })

    // The CLI is not a renderer: a beat name never reaches the text output.
    it('prints no battle log in the text form', () => {
        const { stdout } = sim(['--seed', '42', '--policy', 'balanced', '--until-death'])
        for (const beat of ['wind_up', 'impact', 'reaction', 'staggered', 'glancing', 'evaded', 'countered']) {
            expect(stdout).not.toContain(beat)
        }
    })

    it('carries one narrated log per battle fought into --json, and nowhere else', () => {
        const { stdout } = sim(['--seed', '42', '--policy', 'balanced', '--until-death', '--json'])
        const run = JSON.parse(stdout) as {
            months: {
                regimen: string
                tournament: { stance: string; roundsWon: number; won: boolean } | null
                battles: { winner: string; events: { beat: string }[] }[]
            }[]
        }

        const competed = run.months.filter((month) => month.regimen === 'compete')
        expect(competed.length).toBeGreaterThan(0)
        for (const month of competed) {
            const result = month.tournament
            if (result === null) {
                throw new Error('a competing month has a result')
            }
            // One log per battle fought: every round won, plus the one that was
            // lost when the bracket did not go all the way.
            const fought = result.won ? result.roundsWon : result.roundsWon + 1
            expect(month.battles).toHaveLength(fought)
            expect(month.battles.filter((log) => log.winner === 'self')).toHaveLength(result.roundsWon)
            for (const log of month.battles) {
                expect(log.events.length).toBeGreaterThan(0)
            }
        }
        // A month that did not compete narrates nothing.
        for (const month of run.months) {
            if (month.regimen !== 'compete') {
                expect(month.battles).toEqual([])
            }
        }
    })

    it('prints byte-identical output for the same command twice', () => {
        const args = ['--seed', '3', '--policy', 'train-heavy', '--until-death']
        expect(sim(args).stdout).toBe(sim(args).stdout)
    })

    it('caps the run at --years when --until-death is absent', () => {
        const { stdout, status } = sim(['--seed', '1', '--policy', 'balanced', '--years', '2', '--json'])
        expect(status).toBe(0)
        const run = JSON.parse(stdout) as {
            months: { rank: string; money: number }[]
            summary: { lifetimeMonths: number; peakRank: string; finalMoney: number }
        }
        expect(run.months).toHaveLength(24)
        expect(run.summary.lifetimeMonths).toBe(24)
        expect(RANK_IDS).toContain(run.summary.peakRank)
        expect(run.months.every((m) => typeof m.money === 'number')).toBe(true)
    })

    it('lets --until-death win when both are given', () => {
        const { stdout } = sim(['--seed', '1', '--policy', 'balanced', '--years', '1', '--until-death', '--json'])
        const run = JSON.parse(stdout) as { summary: { lifetimeMonths: number } }
        expect(run.summary.lifetimeMonths).toBe(
            runLifecycle(policies.balanced, 1, REFERENCE_KEYWORD, content).lifetimeMonths,
        )
    })

    it('emits the same month data in --json as in the text form', () => {
        const { stdout } = sim(['--seed', '9', '--policy', 'rest-heavy', '--years', '1', '--json'])
        const run = JSON.parse(stdout) as {
            seed: number
            policy: string
            keyword: string
            origin: { keyword: string; breed: string }
            months: { month: number; regimen: string; food: string | null; lifespan: number }[]
        }
        expect(run.seed).toBe(9)
        expect(run.policy).toBe('rest-heavy')
        expect(run.keyword).toBe(REFERENCE_KEYWORD)
        expect(run.origin).toEqual(consultShrine(REFERENCE_KEYWORD, content))
        expect(run.months.map((m) => m.month)).toEqual(Array.from({ length: 12 }, (_month, index) => index))
        // Fed every month, and never twice on what it turned out to hate.
        const { hates } = consultShrine(REFERENCE_KEYWORD, content)
        expect(run.months.every((m) => content.foods.some((food) => food.id === m.food))).toBe(true)
        expect(run.months.filter((m) => m.food === hates).length).toBeLessThanOrEqual(1)
    })

    it('lists the policies and exits non-zero on an unknown one', () => {
        const { status } = sim(['--policy', 'nope'])
        expect(status).not.toBe(0)
    })

    it('exits non-zero on a malformed argument', () => {
        expect(sim(['--seed', 'twelve']).status).not.toBe(0)
        expect(sim(['--years', '0']).status).not.toBe(0)
        expect(sim(['--nonsense']).status).not.toBe(0)
    })
})

const body = (out: string) => out.split('\n').filter((line) => line.startsWith('month ') || line.startsWith('summary:'))

describe('pnpm sim --generations', () => {
    it('runs three generations and prints one succession line between each pair', () => {
        const { stdout, status } = sim([
            '--seed',
            '42',
            '--policy',
            'balanced',
            '--disposition',
            'coach-then-combine',
            '--generations',
            '3',
        ])
        expect(status).toBe(0)

        const successions = stdout.split('\n').filter((line) => line.startsWith('succession:'))
        expect(successions).toHaveLength(2)
        expect(successions[0]).toContain('legacy coach')
        expect(successions[0]).toContain('generation 1')
        expect(successions[1]).toContain('legacy offspring')
        expect(successions[1]).toContain('generation 2')
        // The coached successor is a plain newborn; the offspring is not.
        expect(successions[0]).toContain('offspring false')
        expect(successions[1]).toContain('offspring true')

        expect(stdout.split('\n').filter((line) => line.startsWith('summary:'))).toHaveLength(3)
        expect(stdout.split('\n').filter((line) => line.startsWith('generation '))).toHaveLength(3)
    })

    it('agrees with the harness on generation 2 for seed 42', () => {
        const { stdout } = sim([
            '--seed',
            '42',
            '--policy',
            'balanced',
            '--disposition',
            'coach-then-combine',
            '--generations',
            '3',
            '--json',
        ])
        const farm = JSON.parse(stdout) as {
            generations: {
                generation: number
                summary: { peakRank: string; promotionMonth: Record<string, number | null> }
            }[]
        }

        const chained = runFarm(
            chain(policies.balanced, dispositions['coach-then-combine']),
            42,
            REFERENCE_KEYWORD,
            content,
            3,
            'coach-then-combine',
        )

        for (const record of chained) {
            const printed = farm.generations[record.generation]
            expect(printed).toBeDefined()
            expect(printed?.summary.peakRank).toBe(RANK_IDS[record.peakRank])
            const ageAtPeak = printed?.summary.promotionMonth[printed.summary.peakRank] ?? 0
            expect(ageAtPeak).toBe(record.monthsToPeak)
        }
    })

    it('dates each generation summary from its own arrival', () => {
        const { stdout } = sim(['--seed', '42', '--generations', '3', '--json'])
        const farm = JSON.parse(stdout) as {
            generations: {
                arrivedAtMonth: number
                months: { month: number }[]
                summary: { lifetimeMonths: number }
            }[]
        }

        let arrival = 0
        for (const generation of farm.generations) {
            expect(generation.arrivedAtMonth).toBe(arrival)
            // Month labels stay on the farm's clock; the summary's ages do not.
            expect(generation.months[0]?.month).toBe(arrival)
            expect(generation.summary.lifetimeMonths).toBe(generation.months.length)
            arrival += generation.summary.lifetimeMonths
        }
        expect(farm.generations[1]?.arrivedAtMonth).toBeGreaterThan(0)
    })

    it('lists the dispositions and exits non-zero on an unknown one', () => {
        const { stdout, status } = sim(['--disposition', 'nope', '--generations', '2'])
        expect(status).not.toBe(0)
        expect(stdout).not.toContain('succession:')
    })

    it('exits non-zero on a generation count below one', () => {
        expect(sim(['--generations', '0']).status).not.toBe(0)
        expect(sim(['--generations', 'two']).status).not.toBe(0)
    })

    it('prints byte-identical output for the same chained command twice', () => {
        const args = ['--seed', '7', '--policy', 'balanced', '--disposition', 'always-coach', '--generations', '3']
        expect(sim(args).stdout).toBe(sim(args).stdout)
    })

    it('leaves a single-creature run untouched', () => {
        const plain = sim(['--seed', '42', '--policy', 'balanced', '--until-death']).stdout
        const chained = sim([
            '--seed',
            '42',
            '--policy',
            'balanced',
            '--disposition',
            'no-ratchet',
            '--generations',
            '1',
        ]).stdout

        // Same months and the same summary. The chained form adds a disposition to
        // the header and one table row at the end; the run itself is untouched.
        expect(body(chained)).toEqual(body(plain))
        expect(body(plain).length).toBeGreaterThan(1)
    })
})

describe('the keyword is the creature', () => {
    it('prints an origin line naming the reference keyword by default', () => {
        const { stdout, status } = sim(['--seed', '42', '--policy', 'balanced', '--until-death'])
        expect(status).toBe(0)

        const origin = stdout.split('\n')[1] ?? ''
        const expected = consultShrine(REFERENCE_KEYWORD, content)
        expect(origin).toMatch(/^origin: keyword "reference"/u)
        expect(origin).toContain(`breed ${expected.breed}`)
        expect(origin).toContain(`lifespan ${String(expected.lifespanMonths)}`)
        expect(origin).toContain(`shrine ${String(expected.version)}`)
    })

    it('prints a different origin line for a keyword that reads differently', () => {
        const readings = ['reference', 'fable'].map((keyword) => ({
            keyword,
            origin: consultShrine(keyword, content),
            line:
                sim(['--seed', '42', '--policy', 'balanced', '--keyword', keyword, '--until-death']).stdout.split(
                    '\n',
                )[1] ?? '',
        }))

        expect(readings[0]?.origin.breed).not.toBe(readings[1]?.origin.breed)
        expect(readings[0]?.line).not.toBe(readings[1]?.line)
        for (const reading of readings) {
            expect(reading.line).toContain(`keyword ${JSON.stringify(reading.keyword)}`)
            expect(reading.line).toContain(`breed ${reading.origin.breed}`)
            expect(reading.line).toContain(`lifespan ${String(reading.origin.lifespanMonths)}`)
        }
    })

    it('accepts the empty string as a keyword', () => {
        const { stdout, status } = sim(['--seed', '3', '--policy', 'balanced', '--keyword', '', '--years', '1'])
        expect(status).toBe(0)
        expect(stdout.split('\n')[1]).toMatch(/^origin: keyword ""/u)
    })

    it('carries the origin into --json, and the keyword onto every succession line', () => {
        const { stdout } = sim([
            '--seed',
            '42',
            '--policy',
            'balanced',
            '--keyword',
            'fable',
            '--generations',
            '3',
            '--json',
        ])
        const farm = JSON.parse(stdout) as {
            keyword: string
            origin: unknown
            successions: { keyword: string; breed: string }[]
            generations: { origin: { keyword: string } }[]
        }

        expect(farm.keyword).toBe('fable')
        expect(farm.origin).toEqual(consultShrine('fable', content))
        expect(farm.successions).toHaveLength(2)
        for (const succession of farm.successions) {
            expect(succession.keyword).toBe('fable')
        }
        for (const generation of farm.generations) {
            expect(generation.origin.keyword).toBe('fable')
        }
    })

    it('prints byte-identical output for two identical runs, with or without --keyword', () => {
        const args = ['--seed', '5', '--policy', 'balanced', '--keyword', 'ember', '--years', '2']
        expect(sim(args).stdout).toBe(sim(args).stdout)

        const chained = ['--seed', '5', '--policy', 'balanced', '--generations', '2']
        expect(sim(chained).stdout).toBe(sim(chained).stdout)
    })
})
