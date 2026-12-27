/**
 * What the help is worth to somebody who does only what it says (tools/obedient.ts), without a part of it and with it:
 * the light that shows where they are going, and the reason said after a fall. `node tools/teach.ts [--runs 100]`. The
 * bots of `npm run measure` know the line by heart and hide what a player is not told; this hand knows nothing.
 */
import type { CourseId } from '../src/core/play.ts'
import { clonePreset } from '../src/core/settings.ts'
import type { PresetId } from '../src/core/settings.ts'
import { obey } from './obedient.ts'
import type { Help } from './obedient.ts'

const at = process.argv.indexOf('--runs')
const RUNS = at === -1 ? 100 : Number(process.argv[at + 1])
// The strafe assist of Easy is 0.6. With half of it there is more to teach. The reasons are on a preset without the light.
const ROWS: [CourseId, PresetId, number | null, keyof Help, number][] = [
    ['first-light', 'easy', 0.6, 'lights', RUNS],
    ['first-light', 'easy', 0.3, 'lights', RUNS],
    ['long-water', 'easy', 0.6, 'lights', Math.ceil(RUNS / 4)],
    ['first-light', 'easy', 0.3, 'reasons', RUNS],
    ['first-light', 'cs16', null, 'reasons', RUNS],
]
process.stdout.write('| Course | Preset | Assist | Help | Clean | Finished | Falls a run |\n| --- | --- | --- | --- | --- | --- | --- |\n')
for (const [id, preset, assist, help, count] of ROWS) {
    for (const has of [false, true]) {
        const settings = clonePreset(preset)
        settings.difficulty.strafeAssist = assist ?? settings.difficulty.strafeAssist
        const runs = Array.from({ length: count }, (_, seed) => obey(id, settings, seed + 1, { [help]: has }))
        const share = (is: (run: (typeof runs)[number]) => boolean): string => `${Math.round((runs.filter(is).length / count) * 100)}%`
        const falls = runs.reduce((sum, run) => sum + run.falls, 0) / count
        const cells = [
            id,
            preset,
            settings.difficulty.strafeAssist,
            `${has ? 'with' : 'without'} the ${help}`,
            share((run) => run.phase === 'finished' && run.falls === 0),
            share((run) => run.phase === 'finished'),
            falls.toFixed(2),
        ]
        process.stdout.write(`| ${cells.join(' | ')} |\n`)
    }
}
