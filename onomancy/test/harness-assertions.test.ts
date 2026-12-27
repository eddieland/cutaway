import { describe, expect, it } from 'vitest'

import type { ChainedSamples, GenerationDistributions, TradeOffInput } from '@harness/assertions'
import {
    accessDifferentiationAssertions,
    breedAssertions,
    chainedMoneyBoundAssertions,
    characterAssertions,
    classLivenessAssertions,
    controlAssertions,
    decelerationAssertions,
    dominanceAssertions,
    moneyBoundAssertions,
    rankProgressionAssertions,
    ratchetClimbAssertions,
    tradeOffAssertions,
} from '@harness/assertions'
import { leaderOf } from '@harness/breeds'
import {
    ANSWER_LIVENESS,
    CHARACTER_EFFECT_SIZE,
    HABIT_PLAN_COST_MAX,
    HABIT_PLAN_SHARE,
    PASTIME_SHARE,
    RANK_A_REACH_MAX,
    RANK_A_REACH_MIN,
    RATCHET_CAP_HIT_MAX,
    BREED_LEAD_MIN,
    RATCHET_CEILING_SHARE,
    RATCHET_EFFECT_SIZE,
    RATCHET_GENERATIONS,
    RATCHET_MIN_LEAD,
    RATCHET_SLACK,
    TECHNIQUE_ACCESS_EFFECT_SIZE,
    TECHNIQUE_CLASS_LIVENESS,
    TRADE_OFF_EFFECT_SIZE,
} from '@harness/targets'

const tau = TRADE_OFF_EFFECT_SIZE

function verdicts(deltas: TradeOffInput) {
    return Object.fromEntries(tradeOffAssertions(deltas).map((a) => [a.id, a.passed]))
}

function reach(value: number): boolean {
    const [assertion] = rankProgressionAssertions(value)
    if (assertion === undefined) {
        throw new Error('no rank progression assertion')
    }
    return assertion.passed
}

describe('the train/rest design assertion', () => {
    it('passes when train-heavy is shorter-lived, higher-ranked, and stronger', () => {
        expect(verdicts({ lifetimeDelta: -tau, peakRankDelta: tau, statTotalDelta: tau })).toEqual({
            'train-heavy-lives-shorter': true,
            'train-heavy-climbs-higher': true,
            'train-heavy-ends-stronger': true,
        })
    })

    it('fails the rank assertion when rest-heavy dominates on rank', () => {
        // Rest-heavy both outlives and out-climbs train-heavy.
        expect(verdicts({ lifetimeDelta: -1000, peakRankDelta: -1000, statTotalDelta: 1000 })).toEqual({
            'train-heavy-lives-shorter': true,
            'train-heavy-climbs-higher': false,
            'train-heavy-ends-stronger': true,
        })
    })

    it('fails the lifetime assertion when train-heavy dominates', () => {
        expect(verdicts({ lifetimeDelta: 1000, peakRankDelta: 1000, statTotalDelta: 1000 })).toEqual({
            'train-heavy-lives-shorter': false,
            'train-heavy-climbs-higher': true,
            'train-heavy-ends-stronger': true,
        })
    })

    it('fails when the policies are indistinguishable on rank', () => {
        expect(verdicts({ lifetimeDelta: -1000, peakRankDelta: tau - 1, statTotalDelta: 1000 })).toEqual({
            'train-heavy-lives-shorter': true,
            'train-heavy-climbs-higher': false,
            'train-heavy-ends-stronger': true,
        })
        expect(verdicts({ lifetimeDelta: 0, peakRankDelta: 0, statTotalDelta: 0 })).toEqual({
            'train-heavy-lives-shorter': false,
            'train-heavy-climbs-higher': false,
            'train-heavy-ends-stronger': false,
        })
    })

    it('reports what it measured against what it wanted', () => {
        expect(tradeOffAssertions({ lifetimeDelta: -800, peakRankDelta: 500, statTotalDelta: 600 })).toEqual([
            { id: 'train-heavy-lives-shorter', passed: true, observed: -800, threshold: -tau },
            { id: 'train-heavy-climbs-higher', passed: true, observed: 500, threshold: tau },
            { id: 'train-heavy-ends-stronger', passed: true, observed: 600, threshold: tau },
        ])
    })
})

describe('the rank progression assertion', () => {
    it('fails when the ladder is unreachable', () => {
        expect(reach(0)).toBe(false)
        expect(reach(RANK_A_REACH_MIN - 1)).toBe(false)
    })

    it('fails when the ladder is guaranteed', () => {
        expect(reach(1000)).toBe(false)
        expect(reach(RANK_A_REACH_MAX + 1)).toBe(false)
    })

    it('passes across the whole intended range, ends included', () => {
        for (const value of [RANK_A_REACH_MIN, 200, RANK_A_REACH_MAX]) {
            expect(reach(value)).toBe(true)
        }
    })

    it('reports the bound it missed', () => {
        expect(rankProgressionAssertions(0)).toEqual([
            { id: 'balanced-reaches-rank-a', passed: false, observed: 0, threshold: RANK_A_REACH_MIN },
        ])
        expect(rankProgressionAssertions(1000)).toEqual([
            { id: 'balanced-reaches-rank-a', passed: false, observed: 1000, threshold: RANK_A_REACH_MAX },
        ])
    })
})

describe('the money bound assertion', () => {
    it('passes while no run outruns the curve by more than its starting purse', () => {
        expect(moneyBoundAssertions({ worstOverrun: -5000, initial: 100 })).toEqual([
            { id: 'money-stays-bounded', passed: true, observed: -5000, threshold: 100 },
        ])
        expect(moneyBoundAssertions({ worstOverrun: 100, initial: 100 })[0]?.passed).toBe(true)
    })

    it('fails on a run that outruns it', () => {
        expect(moneyBoundAssertions({ worstOverrun: 101, initial: 100 })[0]?.passed).toBe(false)
    })
})

// ---------------------------------------------------------------------------
// The chained design assertions, fed synthetic per-generation distributions.
// Nothing here runs the sim: the point is that the assertion says what the
// spec says it says, for shapes a real run may never produce.
// ---------------------------------------------------------------------------

const SPREAD = 40

/**
 * A generation whose stat totals sit around `centre` and whose climb orders sit
 * around `climb`. The spread is wide enough that Cliff's delta is not saturated
 * by a one-point shift, which is what makes the median-lead gate meaningful.
 */
function generation(
    centre: number,
    climb: number,
    extra: { perfectClimb?: number; capHit?: number } = {},
): GenerationDistributions {
    const finalStatTotal: number[] = []
    const climbOrder: number[] = []
    for (let step = -SPREAD; step <= SPREAD; step += 1) {
        finalStatTotal.push(centre + step)
        climbOrder.push(climb + step)
    }
    return {
        climbOrder,
        finalStatTotal,
        perfectClimb: extra.perfectClimb ?? 0,
        capHit: extra.capHit ?? 0,
    }
}

/** A line of generations from a list of `[statCentre, climbCentre]` pairs. */
function line(
    points: readonly (readonly [number, number])[],
    extra: { perfectClimb?: number; capHit?: number } = {},
): readonly GenerationDistributions[] {
    return points.map(([stat, climb]) => generation(stat, climb, extra))
}

/** A flat line of `length` generations, all at the same centre. */
function flat(length: number, stat = 500, climb = 200): readonly GenerationDistributions[] {
    return line(Array.from({ length }, () => [stat, climb] as const))
}

/** A climbing line: each generation `step` points and `climbStep` ahead. */
function rising(
    length: number,
    step: number,
    climbStep: number,
    extra: { perfectClimb?: number; capHit?: number } = {},
): readonly GenerationDistributions[] {
    return line(
        Array.from({ length }, (_unused, index) => [500 + index * step, 200 + index * climbStep] as const),
        extra,
    )
}

/** A decelerating line: gains halve each generation, which is the target shape. */
function decelerating(length: number, first: number): readonly GenerationDistributions[] {
    const points: (readonly [number, number])[] = []
    let stat = 500
    let gain = first
    for (let index = 0; index < length; index += 1) {
        points.push([stat, 200 + index * 100] as const)
        stat += Math.round(gain)
        gain /= 2
    }
    return line(points)
}

function verdictsOf(assertions: readonly { id: string; passed: boolean }[]) {
    return Object.fromEntries(assertions.map((a) => [a.id, a.passed]))
}

function observedOf(assertions: readonly { id: string; observed: number }[], id: string): number {
    const found = assertions.find((a) => a.id === id)
    if (found === undefined) {
        throw new Error(`no assertion '${id}'`)
    }
    return found.observed
}

/**
 * The shape the design claims, written out: coaching leads early and
 * saturates, combining starts slower and overtakes, the mix ends ahead of
 * both, every line decelerates, and the control does nothing.
 */
const CLIMBING = line([
    [500, 200],
    [900, 400],
    [1200, 600],
    [1400, 800],
    [1550, 1000],
    [1660, 1200],
    [1740, 1400],
    [1790, 1600],
    [1820, 1800],
])

const SATURATING = line([
    [500, 200],
    [800, 300],
    [830, 400],
    [845, 500],
    [852, 600],
    [856, 700],
    [858, 800],
    [859, 900],
    [860, 1000],
])

const OVERTAKING = line([
    [500, 200],
    [700, 300],
    [810, 400],
    [880, 500],
    [920, 600],
    [942, 700],
    [953, 800],
    [958, 900],
    [961, 1000],
])

/** A sample where every chained assertion passes. Perturbed per test. */
function healthy(overrides: Partial<Record<string, readonly GenerationDistributions[]>> = {}): ChainedSamples {
    return {
        'no-ratchet': flat(9),
        'always-coach': SATURATING,
        'always-combine': OVERTAKING,
        'coach-then-combine': CLIMBING,
        ...overrides,
    }
}

describe('the ratchet-climbs assertion', () => {
    it('passes when every generation out-climbs the one before it', () => {
        expect(verdictsOf(ratchetClimbAssertions(healthy()))).toEqual({
            'ratchet-climbs': true,
            'ratchet-strengthens': true,
        })
    })

    it('fails on a flat generation inside the covered range', () => {
        const stalled = [...CLIMBING]
        stalled[2] = stalled[1] ?? generation(500, 200)
        const result = ratchetClimbAssertions(healthy({ 'coach-then-combine': stalled }))
        expect(verdictsOf(result)['ratchet-climbs']).toBe(false)
        expect(observedOf(result, 'ratchet-climbs')).toBeLessThan(RATCHET_EFFECT_SIZE)
    })

    it('ignores a flat generation past the covered range', () => {
        const stalled = [...CLIMBING]
        for (let index = RATCHET_GENERATIONS; index < stalled.length; index += 1) {
            stalled[index] = stalled[RATCHET_GENERATIONS - 1] ?? generation(500, 200)
        }
        expect(verdictsOf(ratchetClimbAssertions(healthy({ 'coach-then-combine': stalled })))['ratchet-climbs']).toBe(
            true,
        )
    })

    it('lets a generation at the calendar floor hold rather than improve', () => {
        const atCeiling = CLIMBING.map((g) => ({ ...g, perfectClimb: RATCHET_CEILING_SHARE }))
        const held = [...atCeiling]
        held[2] = { ...(atCeiling[1] ?? generation(500, 200)), perfectClimb: RATCHET_CEILING_SHARE }
        expect(verdictsOf(ratchetClimbAssertions(healthy({ 'coach-then-combine': held })))['ratchet-climbs']).toBe(true)
    })

    it('still fails a generation that regresses at the ceiling', () => {
        const atCeiling = CLIMBING.map((g) => ({ ...g, perfectClimb: 1000 }))
        const slipped = [...atCeiling]
        slipped[2] = generation(900, 100, { perfectClimb: 1000 })
        expect(verdictsOf(ratchetClimbAssertions(healthy({ 'coach-then-combine': slipped })))['ratchet-climbs']).toBe(
            false,
        )
    })

    it('fails the secondary on consistent but tiny stat gains', () => {
        // Every generation is ahead, and by enough to clear the effect size, but
        // by less than the minimum median lead. The gate reports the lead.
        const creeping = rising(9, RATCHET_MIN_LEAD - 1, 200)
        const result = ratchetClimbAssertions(healthy({ 'coach-then-combine': creeping }))
        expect(verdictsOf(result)['ratchet-strengthens']).toBe(false)
        expect(observedOf(result, 'ratchet-strengthens')).toBe(RATCHET_MIN_LEAD - 1)
    })
})

describe('the deceleration assertions', () => {
    it('passes a geometric approach with nothing pinned at the cap', () => {
        const shape = decelerating(9, 400)
        expect(
            verdictsOf(
                decelerationAssertions(
                    healthy({ 'always-coach': shape, 'always-combine': shape, 'coach-then-combine': shape }),
                ),
            ),
        ).toEqual({
            'ratchet-does-not-regress': true,
            'ratchet-decelerates': true,
            'ratchet-stays-under-the-cap': true,
        })
    })

    it('fails when the second half gains more than the first', () => {
        const compounding = line([
            [500, 200],
            [510, 210],
            [520, 220],
            [540, 230],
            [560, 240],
            [620, 250],
            [700, 260],
            [820, 270],
            [980, 280],
        ])
        const result = decelerationAssertions(healthy({ 'always-combine': compounding }))
        expect(verdictsOf(result)['ratchet-decelerates']).toBe(false)
    })

    it('fails a flat second half that the stat cap produced', () => {
        const clamped = decelerating(9, 400).map((g, index) =>
            index >= 4 ? { ...g, capHit: RATCHET_CAP_HIT_MAX + 1 } : g,
        )
        const result = decelerationAssertions(healthy({ 'always-coach': clamped }))
        expect(verdictsOf(result)['ratchet-stays-under-the-cap']).toBe(false)
        expect(observedOf(result, 'ratchet-stays-under-the-cap')).toBe(RATCHET_CAP_HIT_MAX + 1)
    })

    it('fails a generation that gives back more than the slack', () => {
        const dipping = [...decelerating(9, 400)]
        dipping[5] = generation(300, 400)
        const result = decelerationAssertions(healthy({ 'coach-then-combine': dipping }))
        expect(verdictsOf(result)['ratchet-does-not-regress']).toBe(false)
        expect(observedOf(result, 'ratchet-does-not-regress')).toBeLessThan(-RATCHET_SLACK)
    })

    it('tolerates a wobble no deeper than the slack', () => {
        const wobbling = [...SATURATING]
        const before = wobbling[4]
        if (before === undefined) {
            throw new Error('fixture lost a generation')
        }
        wobbling[5] = generation((before.finalStatTotal[SPREAD] ?? 0) - RATCHET_SLACK, 700)
        expect(
            verdictsOf(decelerationAssertions(healthy({ 'always-coach': wobbling })))['ratchet-does-not-regress'],
        ).toBe(true)
    })
})

describe('the no-dominant-disposition assertions', () => {
    it('passes when each option leads somewhere and the mix beats both', () => {
        expect(verdictsOf(dominanceAssertions(healthy()))).toEqual({
            'coaching-leads-somewhere': true,
            'combining-leads-somewhere': true,
            'both-beat-either': true,
        })
    })

    it('fails when combining leads or ties at every generation', () => {
        const dominant = rising(9, 400, 100)
        const result = dominanceAssertions(healthy({ 'always-combine': dominant }))
        expect(verdictsOf(result)['coaching-leads-somewhere']).toBe(false)
    })

    it('fails when coaching leads or ties at every generation', () => {
        const weak = flat(9, 400)
        expect(verdictsOf(dominanceAssertions(healthy({ 'always-combine': weak })))['combining-leads-somewhere']).toBe(
            false,
        )
    })

    it('fails when mixing ends within the minimum lead of a pure option', () => {
        const rival = healthy()['coach-then-combine']
        if (rival === undefined) {
            throw new Error('fixture lost a disposition')
        }
        const close = rival.map((g) => generation(g.finalStatTotal[SPREAD] ?? 0, g.climbOrder[SPREAD] ?? 0))
        const result = dominanceAssertions(healthy({ 'always-combine': close }))
        expect(verdictsOf(result)['both-beat-either']).toBe(false)
    })
})

describe('the control assertion', () => {
    it('passes when every generation is within the slack of the first', () => {
        expect(verdictsOf(controlAssertions(healthy()))).toEqual({ 'control-is-flat': true })
    })

    it('fails when the control drifts, and reports the drift', () => {
        const drifting = [...flat(9)]
        drifting[4] = generation(500 + RATCHET_SLACK + 7, 200)
        const result = controlAssertions(healthy({ 'no-ratchet': drifting }))
        expect(verdictsOf(result)['control-is-flat']).toBe(false)
        expect(observedOf(result, 'control-is-flat')).toBe(RATCHET_SLACK + 7)
    })

    it('fails on a drift in either direction', () => {
        const sagging = [...flat(9)]
        sagging[7] = generation(500 - RATCHET_SLACK - 1, 200)
        expect(verdictsOf(controlAssertions(healthy({ 'no-ratchet': sagging })))['control-is-flat']).toBe(false)
    })
})

describe('the chained money bound', () => {
    it('passes while no farm outruns the curve by more than its whole allowance', () => {
        expect(chainedMoneyBoundAssertions({ worstOverrun: -500, initial: 100 })[0]?.passed).toBe(true)
        expect(chainedMoneyBoundAssertions({ worstOverrun: 100, initial: 100 })[0]?.passed).toBe(true)
    })

    it('fails the moment one does', () => {
        expect(chainedMoneyBoundAssertions({ worstOverrun: 101, initial: 100 })[0]?.passed).toBe(false)
    })
})

describe('the technique class liveness assertion', () => {
    const live = [
        { className: 'strike', share: 400 },
        { className: 'feint', share: 350 },
        { className: 'ward', share: 150 },
    ]

    it('passes when every class is the decided best for enough keywords', () => {
        const result = classLivenessAssertions(live)
        expect(result[0]?.passed).toBe(true)
        // `observed` is the minimum, which is the class the row is really about.
        expect(result[0]?.observed).toBe(150)
        expect(result[0]?.threshold).toBe(TECHNIQUE_CLASS_LIVENESS)
    })

    it('fails when one class sweeps, and reports the class that was swept', () => {
        const swept = [
            { className: 'strike', share: 800 },
            { className: 'feint', share: 150 },
            { className: 'ward', share: 20 },
        ]
        const result = classLivenessAssertions(swept)
        expect(result[0]?.passed).toBe(false)
        expect(result[0]?.observed).toBe(20)
    })

    it('fails outright when a single class is best for every decided keyword', () => {
        const only = [
            { className: 'strike', share: 1000 },
            { className: 'feint', share: 0 },
            { className: 'ward', share: 0 },
        ]
        expect(classLivenessAssertions(only)[0]?.passed).toBe(false)
    })

    // Undecided keywords count against every class and for none, so a sample
    // in which nothing is decided reads 0 for all three: noise is not liveness.
    it('fails when nothing is decided, however the argmaxes fell', () => {
        const undecided = [
            { className: 'strike', share: 0 },
            { className: 'feint', share: 0 },
            { className: 'ward', share: 0 },
        ]
        const result = classLivenessAssertions(undecided)
        expect(result[0]?.passed).toBe(false)
        expect(result[0]?.observed).toBe(0)
    })

    it('fails on an empty sample rather than passing vacuously', () => {
        expect(classLivenessAssertions([])[0]?.passed).toBe(false)
    })

    it('passes exactly at the threshold', () => {
        const edge = [
            { className: 'strike', share: TECHNIQUE_CLASS_LIVENESS },
            { className: 'feint', share: 500 },
            { className: 'ward', share: 400 },
        ]
        expect(classLivenessAssertions(edge)[0]?.passed).toBe(true)
        expect(classLivenessAssertions([{ className: 'strike', share: TECHNIQUE_CLASS_LIVENESS - 1 }])[0]?.passed).toBe(
            false,
        )
    })
})

describe('the technique access assertion', () => {
    it("passes when every breed's list moves its own reading", () => {
        const moved = [
            { breed: 'loam-strider', delta: 500 },
            { breed: 'cinderstrut', delta: 420 },
            { breed: 'mirefox', delta: 380 },
        ]
        const result = accessDifferentiationAssertions(moved)
        expect(result[0]?.passed).toBe(true)
        expect(result[0]?.observed).toBe(380)
        expect(result[0]?.threshold).toBe(TECHNIQUE_ACCESS_EFFECT_SIZE)
    })

    it("fails when one breed's list changes nothing, and reports that breed", () => {
        const costume = [
            { breed: 'loam-strider', delta: 500 },
            { breed: 'cinderstrut', delta: 12 },
            { breed: 'mirefox', delta: 380 },
        ]
        const result = accessDifferentiationAssertions(costume)
        expect(result[0]?.passed).toBe(false)
        expect(result[0]?.observed).toBe(12)
    })

    // A per-breed minimum, not an average: one list that decides nothing is the
    // finding, however far the other two move.
    it('is not rescued by the other breeds', () => {
        expect(
            accessDifferentiationAssertions([
                { breed: 'a', delta: 1000 },
                { breed: 'b', delta: 1000 },
                { breed: 'c', delta: 0 },
            ])[0]?.passed,
        ).toBe(false)
    })

    it('fails on an empty experiment rather than passing vacuously', () => {
        expect(accessDifferentiationAssertions([])[0]?.passed).toBe(false)
    })

    it('passes exactly at the threshold', () => {
        expect(accessDifferentiationAssertions([{ breed: 'a', delta: TECHNIQUE_ACCESS_EFFECT_SIZE }])[0]?.passed).toBe(
            true,
        )
        expect(
            accessDifferentiationAssertions([{ breed: 'a', delta: TECHNIQUE_ACCESS_EFFECT_SIZE - 1 }])[0]?.passed,
        ).toBe(false)
    })
})

/** One matchup, with the parts an assertion reads. */
const entry = (better: string, worse: string, wins: number, losses = 0, p50 = 0) => ({
    better,
    worse,
    delta: { p50 },
    wins,
    losses,
})

/** The ids of the assertions that fail on this input. */
const failed = (input: Parameters<typeof characterAssertions>[0]) =>
    characterAssertions(input).flatMap((result) => (result.passed ? [] : [result.id]))

describe('the character assertions', () => {
    const effect = CHARACTER_EFFECT_SIZE
    const names = ['silent', 'praise', 'scold']
    const blanket = (wins: number) =>
        names.flatMap((better) => names.filter((worse) => worse !== better).map((worse) => entry(better, worse, wins)))
    const good = {
        answers: [...blanket(ANSWER_LIVENESS), entry('plan', 'fickle', HABIT_PLAN_SHARE, HABIT_PLAN_COST_MAX)],
        pastimes: [
            entry('playful', 'balanced', PASTIME_SHARE, 0, effect),
            entry('idler', 'balanced', 0, 1000, -effect),
        ],
        habits: [{ best: effect, worst: -effect }],
    }
    it('pass at every threshold', () => {
        expect(failed(good)).toEqual([])
    })

    it('fail one at a time, on the claim that broke', () => {
        const [first, ...others] = good.answers
        if (first === undefined) {
            throw new Error('no matchups')
        }
        expect(failed({ ...good, answers: [{ ...first, wins: ANSWER_LIVENESS - 1 }, ...others] })).toEqual([
            'no-answer-is-always-right',
        ])
        expect(failed({ ...good, answers: [...blanket(1000), entry('plan', 'fickle', 0)] })).toEqual([
            'a-habit-plan-beats-random-answers',
        ])
        expect(failed({ ...good, answers: [...blanket(1000), entry('plan', 'fickle', 1000, 51)] })).toEqual([
            'a-habit-plan-seldom-costs',
        ])
        const idler = entry('idler', 'balanced', 0, 1000, -effect)
        expect(failed({ ...good, pastimes: [entry('playful', 'balanced', 0), idler] })).toEqual([
            'pastimes-are-worth-using',
        ])
        expect(failed({ ...good, pastimes: [entry('playful', 'balanced', 1000, 0, effect + 1), idler] })).toEqual([
            'pastimes-do-not-pull-away',
        ])
        expect(
            failed({ ...good, pastimes: [entry('playful', 'balanced', 1000), { ...idler, delta: { p50: 0 } }] }),
        ).toEqual(['pastimes-do-not-replace-training'])
        expect(failed({ ...good, habits: [...good.habits, { best: 1000, worst: 0 }] })).toEqual([
            'every-habit-has-two-sides',
        ])
    })
})

const breedVerdicts = (leads: Record<string, string[]>, measures: number): Record<string, boolean> =>
    Object.fromEntries(breedAssertions(leads, measures).map((row) => [row.id, row.passed]))

describe('the breed assertions', () => {
    it('pass when each breed leads something and none leads most', () => {
        expect(breedVerdicts({ a: ['x'], b: ['y', 'z'], c: ['w'] }, 6)).toEqual({
            'every-breed-is-best-at-something': true,
            'no-breed-sweeps-the-field': true,
        })
    })

    it('fail for a breed that leads nothing, and for one that leads too much', () => {
        expect(breedVerdicts({ a: [], b: ['y'] }, 6)['every-breed-is-best-at-something']).toBe(false)
        expect(breedVerdicts({ a: ['x'], b: ['y', 'z', 'w'] }, 6)['no-breed-sweeps-the-field']).toBe(false)
        expect(breedVerdicts({}, 0)['every-breed-is-best-at-something']).toBe(false)
    })

    it('call nobody the leader of a tie, or of a lead too small to see', () => {
        expect(leaderOf({ a: 5000, b: 5000 })).toBeNull()
        expect(leaderOf({ a: 5000 + BREED_LEAD_MIN * 5 - 1, b: 5000 })).toBeNull()
        expect(leaderOf({ a: 5000, b: 5000 + BREED_LEAD_MIN * 5 })).toBe('b')
        expect(leaderOf({ a: 0, b: 0 })).toBeNull()
        expect(leaderOf({})).toBeNull()
    })
})
