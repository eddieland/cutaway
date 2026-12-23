import { createBot, SKILLS } from '../src/core/bot.ts'
import { buildCourse } from '../src/core/course.ts'
import { COURSES } from '../src/core/courses.ts'
import { createRun, createRunner } from '../src/core/run.ts'
import { clonePreset, steppingOf } from '../src/core/settings.ts'

for (const spec of COURSES)
    for (const preset of ['cs16', 'source', 'easy'] as const) {
        const settings = clonePreset(preset)
        const course = buildCourse(spec, settings.difficulty)
        const run = createRun(course, settings)
        const runner = createRunner(course, settings)
        const bot = createBot(SKILLS[(process.argv[3] ?? 'expert') as 'expert'], Number(process.argv[4] ?? 1))
        const { wallMs } = steppingOf(settings)
        const log: string[] = []
        for (let i = 0; i < 180_000 / wallMs && run.phase !== 'finished'; i++) {
            const inp = bot(run)
            runner(run, inp)
            if (process.argv[2] === `${spec.id}/${preset}` && i % 15 === 0 && i * wallMs > Number(process.argv[5] ?? 0) * 1000) {
                const m = run.mover, l = course.line[run.lineIndex + 1]!
                console.log((i * wallMs / 1000).toFixed(2), 'sec', run.section, 'k', inp.keys, 'spd', Math.hypot(m.velocity.x, m.velocity.z).toFixed(0), 'vy', m.velocity.y.toFixed(0), 'y', m.position.y.toFixed(0), 'liney', l.at.y.toFixed(0), 'lat', ((m.position.x - l.at.x) * Math.cos(l.heading) - (m.position.z - l.at.z) * Math.sin(l.heading)).toFixed(0), 'side', l.side, m.onRamp ? 'RAMP' : '', m.event, run.news)
            }
            if (run.news !== 'none') log.push(`${run.news}${run.section}@${(run.timeMs / 1000).toFixed(1)}/${Math.hypot(run.mover.velocity.x, run.mover.velocity.z).toFixed(0)}`)
        }
        console.log(spec.id, preset, run.phase, (run.timeMs / 1000).toFixed(2), 'falls', run.falls, 'top', run.topSpeed.toFixed(0), 'len', course.length.toFixed(0), log.slice(0, 24).join(' '))
    }
