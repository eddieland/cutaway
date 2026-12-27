/**
 * How long a fall takes, for the beginner bot in the player's place: `node tools/falls.ts [--runs 40]`. Without the key
 * that the game presses for a lost run, and with it. The time is from the hit, the step that takes 40 of 100 of the
 * speed, or from the last touch of a ramp where nothing was hit, to the next touch.
 */
import { createRescue } from '../src/core/lost.ts'
import { RESPAWN } from '../src/core/move.ts'
import { makeBot, makeCourse } from '../src/core/play.ts'
import type { CourseId } from '../src/core/play.ts'
import { createRun, createRunner } from '../src/core/run.ts'
import { horizontalSpeed } from '../src/core/math.ts'
import { clonePreset, steppingOf } from '../src/core/settings.ts'
import type { PresetId } from '../src/core/settings.ts'

const at = process.argv.indexOf('--runs')
const RUNS = at === -1 ? 40 : Number(process.argv[at + 1])
const ROWS: [CourseId, PresetId, number][] = [
    ['first-light', 'easy', RUNS * 3],
    ['first-light', 'source', RUNS],
    ['long-water', 'easy', RUNS],
    ['long-water', 'source', RUNS / 2],
    ['long-water', 'cs16', RUNS / 2],
]
const LIMIT_S = 180
const middle = (all: number[], share = 0.5): string => {
    all.sort((a, b) => a - b)
    return ((all[Math.floor(all.length * share)] ?? 0) / 1000).toFixed(2)
}
process.stdout.write('| Course | Preset | Lost runs | Falls | Half within | 9 in 10 within | First ramp | Half home after | Not home |\n')
process.stdout.write(`${'| --- '.repeat(9)}|\n`)
for (const [id, preset, count] of ROWS) {
    const settings = clonePreset(preset)
    const course = makeCourse(id, settings)
    const { wallMs } = steppingOf(settings)
    const step = createRunner(course, settings)
    for (const presses of [false, true]) {
        const waits: number[] = []
        const onFirst: number[] = []
        const home: number[] = []
        for (let seed = 1; seed <= count; seed += 1) {
            const run = createRun(course, settings)
            const bot = makeBot(settings, 'beginner', seed)
            const rescue = createRescue(course, settings)
            let hit: number | null = null
            let touch = 0
            let from: number | null = null
            while (run.phase !== 'finished' && run.tick * wallMs < LIMIT_S * 1000) {
                const input = { ...bot(run) }
                if (presses && rescue.presses(run, input)) {
                    input.keys |= RESPAWN
                }
                const speed = horizontalSpeed(run.mover.velocity)
                step(run, input)
                rescue.after(run)
                if (run.news === 'fall') {
                    from ??= hit ?? touch
                } else if (run.mover.onRamp) {
                    if (from !== null) {
                        ;(run.section === 0 ? onFirst : waits).push((run.tick - from) * wallMs)
                    }
                    from = null
                    hit = null
                    touch = run.tick
                } else if (speed > 200 && horizontalSpeed(run.mover.velocity) < speed * 0.6) {
                    hit ??= run.tick
                }
            }
            home.push(run.tick * wallMs)
        }
        const late = home.filter((ms) => ms >= LIMIT_S * 1000).length
        const falls = ((waits.length + onFirst.length) / count).toFixed(1)
        const cells = [id, preset, presses ? 'put back' : 'left to fall', falls, middle(waits), middle(waits, 0.9), middle(onFirst), middle(home), `${late} of ${count}`]
        process.stdout.write(`| ${cells.join(' | ')} |\n`)
    }
}
