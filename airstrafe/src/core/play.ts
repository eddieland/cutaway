import { createBot, SKILLS } from './bot.ts'
import type { SkillId } from './bot.ts'
import { buildCourse } from './course.ts'
import type { Course } from './course.ts'
import { FIRST_LIGHT, LONG_WATER } from './courses.ts'
import type { Input } from './move.ts'
import { createRun, createRunner, record } from './run.ts'
import type { Run } from './run.ts'
import type { Settings } from './settings.ts'
import { steppingOf } from './settings.ts'
import { createSkiBot } from './ski-bot.ts'
import { buildHills } from './ski.ts'

export type CourseId = 'first-light' | 'long-water' | 'open-hills'

export const makeCourse = (id: CourseId, settings: Settings): Course => {
    if (id === 'open-hills') {
        return buildHills()
    }
    return buildCourse(id === 'first-light' ? FIRST_LIGHT : LONG_WATER, settings.difficulty)
}

export const makeBot = (settings: Settings, skill: SkillId, seed: number): ((run: Run) => Input) =>
    settings.ski === null ? createBot(SKILLS[skill], seed) : createSkiBot(SKILLS[skill], seed)

/** Let the bot play a whole run, headless. Its inputs go into `inputs` when given. */
export const playBot = (
    id: CourseId,
    settings: Settings,
    skill: SkillId,
    seed: number,
    { limitS = 240, inputs }: { limitS?: number; inputs?: number[] } = {},
): Run => {
    const course = makeCourse(id, settings)
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const bot = makeBot(settings, skill, seed)
    const most = (limitS * 1000) / steppingOf(settings).wallMs
    while (run.phase !== 'finished' && run.tick < most) {
        const input = bot(run)
        if (inputs !== undefined) {
            record(inputs, input)
        }
        step(run, input)
    }
    return run
}
