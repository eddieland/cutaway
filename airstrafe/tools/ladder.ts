/** The ladder in numbers: npm run ladder -- [--course id] [--preset id] [--runs n]. */
import { parseArgs } from 'node:util'

import { makeCourse } from '../src/core/play.ts'
import type { CourseId } from '../src/core/play.ts'
import { clonePreset } from '../src/core/settings.ts'
import type { PresetId } from '../src/core/settings.ts'
import { attempt } from '../src/ladder/board.ts'
import { PEOPLE } from '../src/ladder/people.ts'

const ALL: [CourseId, PresetId][] = [
    ['first-light', 'easy'],
    ['first-light', 'source'],
    ['first-light', 'cs16'],
    ['long-water', 'easy'],
    ['long-water', 'source'],
    ['long-water', 'cs16'],
    ['open-hills', 'ski'],
]
const { values } = parseArgs({
    options: { course: { type: 'string' }, preset: { type: 'string' }, runs: { type: 'string', default: '40' } },
})
const runs = Number(values.runs)
/** The first day, and after more practice than anybody has time for. */
const WHEN = [0, 1e9]

process.stdout.write('| Course | Preset | Who | Clean, first day | Median s | Clean, at the ceiling | Median s |\n')
process.stdout.write('| --- | --- | --- | --- | --- | --- | --- |\n')
for (const [courseId, preset] of ALL) {
    if ((values.course ?? courseId) !== courseId || (values.preset ?? preset) !== preset) {
        continue
    }
    const settings = clonePreset(preset)
    const course = makeCourse(courseId, settings)
    for (const person of PEOPLE.filter(({ id }) => id !== 'alien')) {
        const cells = WHEN.flatMap((practiced) => {
            // Another world each time: the luck of one is not the ladder.
            const made = Array.from({ length: runs }, (_, i) =>
                attempt({ person, seed: i * 7919 + 1, course, settings }, practiced, 0, []),
            )
            const times = made
                .filter(({ phase }) => phase === 'finished')
                .map(({ timeMs }) => timeMs)
                .toSorted((a, b) => a - b)
            const clean = made.filter(({ phase, falls }) => phase === 'finished' && falls === 0).length
            // The median of all runs: with half of them given up, there is none.
            const median = times[Math.floor(runs / 2)]
            const share = `${((clean / runs) * 100).toFixed(0)}%`
            return [share, median === undefined ? 'gives up' : (median / 1000).toFixed(1)]
        })
        process.stdout.write(`| ${[courseId, preset, person.name, ...cells].join(' | ')} |\n`)
    }
}
