import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createBot, SKILLS } from './bot.ts'
import type { SkillId } from './bot.ts'
import { vec } from './math.ts'
import { RESPAWN } from './move.ts'
import type { Input } from './move.ts'
import { makeCourse } from './play.ts'
import type { CourseId } from './play.ts'
import { createRun, createRunner, record, replay } from './run.ts'
import type { Run } from './run.ts'
import { clonePreset, steppingOf } from './settings.ts'
import type { PresetId } from './settings.ts'
import { chase, createNovice } from './spark-bot.ts'
import { collect, createHaul, laySparks, REACH } from './sparks.ts'
import type { Haul, Spark, SparkUse } from './sparks.ts'

const IDS: CourseId[] = ['first-light', 'long-water']
const PRESETS: PresetId[] = ['easy', 'source', 'cs16']

const play = (
    id: CourseId,
    preset: PresetId,
    use: SparkUse,
    makeBot: (sparks: readonly Spark[]) => (run: Run) => Input,
    inputs: number[] = [],
): { run: Run; haul: Haul; sparks: Spark[] } => {
    const settings = clonePreset(preset)
    const course = makeCourse(id, settings)
    const sparks = laySparks(course, use)
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const haul = createHaul(sparks, run)
    const bot = makeBot(sparks)
    const most = 120_000 / steppingOf(settings).wallMs
    while (run.phase !== 'finished' && run.tick < most) {
        const input = bot(run)
        record(inputs, input)
        step(run, input)
        collect(sparks, haul, run)
    }
    return { run, haul, sparks }
}
const chaser =
    (skill: SkillId, seed: number) =>
    (sparks: readonly Spark[]): ((run: Run) => Input) =>
        chase(createBot(SKILLS[skill], seed), sparks)

test('a replay of the inputs collects the same sparks', () => {
    const inputs: number[] = []
    // A beginner, so that the run has falls and misses in it.
    const first = play('long-water', 'source', 'flow', chaser('beginner', 3), inputs)
    assert.ok(first.run.falls > 0)
    const settings = clonePreset('source')
    const course = makeCourse('long-water', settings)
    const again = createRun(course, settings)
    const haul = createHaul(first.sparks, again)
    const next = replay(inputs, createRunner(course, settings), again)
    while (next()) {
        collect(first.sparks, haul, again)
    }
    assert.deepEqual(haul, first.haul)
    assert.deepEqual(again.mover, first.run.mover)
})

/** A run that is only moved by hand, to try the collector alone. */
const byHand = (): { run: Run; sparks: Spark[]; haul: Haul } => {
    const settings = clonePreset('easy')
    const run = createRun(makeCourse('first-light', settings), settings)
    run.phase = 'running'
    const sparks = laySparks(run.course, 'guide')
    return { run, sparks, haul: createHaul(sparks, run) }
}
const goTo = ({ run, sparks, haul }: ReturnType<typeof byHand>, z: number, right = 0): void => {
    const near = sparks.reduce((a, b) => (Math.abs(a.at.z - z) < Math.abs(b.at.z - z) ? a : b))
    run.mover.position = vec(near.at.x + right, near.at.y - 36, z)
    run.lineIndex = Math.max(0, run.course.line.findIndex((point) => point.at.z < z) - 1)
    collect(sparks, haul, run)
}

test('speed never skips a spark, and a wide pass misses it', () => {
    for (const [right, taken] of [
        [0, true],
        [REACH - 2, true],
        [REACH + 2, false],
    ] as const) {
        const state = byHand()
        const spark = state.sparks[0]
        assert.ok(spark)
        // One step from well before it to well past it, at some 30,000 units a second.
        goTo(state, spark.at.z + 120, right)
        assert.equal(state.haul.count, 0)
        goTo(state, spark.at.z - 120, right)
        assert.equal(state.haul.taken[0], taken)
        assert.equal(state.haul.missed, !taken)
        assert.equal(state.haul.chain, taken ? 1 : 0)
    }
})

test('a fall gives back the sparks of its ramp, keeps the earlier ones, and ends the chain', () => {
    const settings = clonePreset('easy')
    const course = makeCourse('first-light', settings)
    const sparks = laySparks(course, 'guide')
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const haul = createHaul(sparks, run)
    const bot = chaser('expert', 1)(sparks)
    while (run.lineIndex < course.line.findIndex((point) => point.section === 1) + 8) {
        step(run, bot(run))
        collect(sparks, haul, run)
    }
    const earlier = sparks.filter((spark) => spark.section === 0).length
    assert.ok(haul.count > earlier)
    step(run, { yaw: 0, keys: RESPAWN })
    collect(sparks, haul, run)
    assert.equal(haul.count, earlier)
    assert.equal(haul.chain, 0)
    assert.ok(haul.longest > earlier)
    // The jump back to the checkpoint sweeps up nothing on its way.
    step(run, bot(run))
    collect(sparks, haul, run)
    assert.ok(haul.taken.slice(earlier + 1).every((taken) => !taken))
})

test('the trail hangs where an expert goes, on every preset', () => {
    for (const id of IDS) {
        for (const preset of PRESETS) {
            const { haul, sparks, run } = play(id, preset, 'guide', chaser('expert', 2))
            assert.equal(run.phase, 'finished')
            assert.ok(haul.longest > sparks.length * 0.25, `${id} on ${preset}: a chain of ${haul.longest}`)
            assert.ok(haul.count > sparks.length * 0.8, `${id} on ${preset}: ${haul.count} of ${sparks.length}`)
        }
    }
})

test('an expert who tries gets most dares, and the safe line on Easy does not pass through any', () => {
    for (const id of IDS) {
        const runs = Array.from({ length: 12 }, (_, seed) => play(id, 'easy', 'dare', chaser('expert', seed + 1)))
        const { sparks } = runs[0] ?? { sparks: [] }
        for (const [i, spark] of sparks.entries()) {
            const got = runs.filter(({ haul }) => haul.taken[i]).length
            assert.ok(got >= 7, `${id}, section ${spark.section}: only ${got} of 12 got the dare`)
        }
        // Now and then one, by a wobble. More would be a dare that lies on the way.
        const safe = Array.from({ length: 20 }, (_, seed) =>
            play(id, 'easy', 'dare', () => createBot(SKILLS.expert, seed + 1)),
        )
        for (const [i, spark] of sparks.entries()) {
            const free = safe.filter(({ haul }) => haul.taken[i]).length
            assert.ok(free <= 2, `${id}, section ${spark.section}: ${free} of 20 took the dare without trying`)
        }
    }
})

test('someone who knows nothing surfs First Light by chasing the trail, and not by looking at the rings', () => {
    const clean = (goals: 'sparks' | 'rings'): number =>
        Array.from({ length: 20 }, (_, seed) =>
            play('first-light', 'easy', 'guide', (sparks) => createNovice(goals === 'sparks' ? sparks : [], seed + 1)),
        ).filter(({ run }) => run.phase === 'finished' && run.falls === 0).length
    assert.ok(clean('sparks') >= 13)
    assert.ok(clean('rings') <= 6)
})
