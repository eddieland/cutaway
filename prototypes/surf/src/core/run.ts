import { advanceAlong } from './course.ts'
import type { Course, LinePoint } from './course.ts'
import { copyInto, cosSteps, dot, sinSteps, stepsFromRadians, vec } from './math.ts'
import { createMover, createStepper, RESPAWN } from './move.ts'
import type { Input, Mover } from './move.ts'
import { steppingOf } from './settings.ts'
import type { Settings } from './settings.ts'
import { createSkier } from './ski.ts'

export type RunPhase = 'ready' | 'running' | 'finished'

/** One attempt at a course: the mover, the clock, and what the course says about where the mover is. */
export interface Run {
    course: Course
    settings: Settings
    mover: Mover
    phase: RunPhase
    /** Steps taken since the run was made. */
    tick: number
    /** The clock, in real time: a step under `wholeMilliseconds` still takes a whole frame. */
    timeMs: number
    /** The line piece the player is beside. */
    lineIndex: number
    section: number
    /** Times the run fell. */
    falls: number
    /** Falls by section, for the bot's report. */
    fallsBySection: number[]
    /** The clock at the start of each section. */
    splitsMs: number[]
    topSpeed: number
    /** Set for the one step in which the player was put somewhere: the view has to follow. */
    placed: number | null
    /** What the course says happened in the last step. */
    news: 'none' | 'start' | 'checkpoint' | 'fall' | 'finish'
}

export const createRun = (course: Course, settings: Settings): Run => ({
    course,
    settings,
    mover: createMover(course.spawn),
    phase: 'ready',
    tick: 0,
    timeMs: 0,
    lineIndex: 0,
    section: 0,
    falls: 0,
    fallsBySection: course.sections.map(() => 0),
    splitsMs: [],
    topSpeed: 0,
    placed: stepsFromRadians(course.spawnHeading),
    news: 'none',
})

const placeAtStart = (run: Run): void => {
    Object.assign(run.mover, createMover(run.course.spawn))
    run.phase = 'ready'
    run.timeMs = 0
    run.lineIndex = 0
    run.section = 0
    run.splitsMs = []
    run.placed = stepsFromRadians(run.course.spawnHeading)
}

/** Put the player at the top of a section, moving along the line at the speed the course was laid out for. */
const placeAtSection = (run: Run, index: number): void => {
    const section = run.course.sections[index]
    if (section === undefined || index === 0) {
        placeAtStart(run)
        return
    }
    const yaw = stepsFromRadians(section.heading)
    Object.assign(run.mover, createMover(section.spawn))
    copyInto(run.mover.velocity, vec(-sinSteps(yaw) * section.speed, 0, -cosSteps(yaw) * section.speed))
    run.lineIndex = run.course.line.findIndex((point) => point.section === index)
    run.placed = yaw
}

const pastEnd = (last: LinePoint, mover: Mover): boolean => {
    const yaw = stepsFromRadians(last.heading)
    const { x, z } = mover.position
    return -(x - last.at.x) * sinSteps(yaw) - (z - last.at.z) * cosSteps(yaw) > 0
}

export const createRunner = (course: Course, settings: Settings): ((run: Run, input: Input) => void) => {
    const step =
        settings.ski !== null && course.terrain !== null
            ? createSkier(course.terrain, settings, settings.ski)
            : createStepper(course, settings)
    const { wallMs } = steppingOf(settings)
    const last = course.line.at(-1)

    const fall = (run: Run): void => {
        run.falls += 1
        run.fallsBySection[run.section] = (run.fallsBySection[run.section] ?? 0) + 1
        placeAtSection(run, settings.difficulty.checkpoints ? run.section : 0)
        run.news = 'fall'
    }

    return (run, input) => {
        run.placed = null
        run.news = 'none'
        const { mover } = run
        step(mover, input)
        run.tick += 1
        if (run.phase === 'finished') {
            return
        }
        if ((input.keys & RESPAWN) !== 0) {
            fall(run)
            return
        }
        if (run.phase === 'running') {
            run.timeMs += wallMs
        } else if (mover.position.z < course.startZone * -1) {
            run.phase = 'running'
            run.news = 'start'
        }
        const v = mover.velocity
        run.topSpeed = Math.max(run.topSpeed, Math.sqrt(dot(v, v)))
        run.lineIndex = advanceAlong(course.line, mover.position, run.lineIndex)
        const beside = course.line[run.lineIndex]
        if (beside === undefined || last === undefined) {
            return
        }
        const yaw = stepsFromRadians(beside.heading)
        const astray =
            (mover.position.x - beside.at.x) * cosSteps(yaw) - (mover.position.z - beside.at.z) * sinSteps(yaw)
        if (Math.abs(astray) > course.corridor) {
            fall(run)
            return
        }
        if (mover.position.y < Math.min(beside.floor, course.line[run.lineIndex + 1]?.floor ?? beside.floor)) {
            fall(run)
            return
        }
        if (beside.section > run.section) {
            run.section = beside.section
            run.splitsMs.push(run.timeMs)
            run.news = 'checkpoint'
        }
        if (run.lineIndex >= course.line.length - 2 && pastEnd(last, mover)) {
            run.phase = 'finished'
            run.splitsMs.push(run.timeMs)
            run.news = 'finish'
        }
    }
}

/** A finished run, small enough to keep: the settings, and every step's input as [steps, yaw, keys] in a row. */
export interface Recording {
    course: string
    settings: Settings
    timeMs: number
    splitsMs: number[]
    inputs: number[]
}

export const record = (inputs: number[], input: Input): void => {
    const at = inputs.length - 3
    if (inputs[at + 1] === input.yaw && inputs[at + 2] === input.keys) {
        inputs[at] = (inputs[at] ?? 0) + 1
    } else {
        inputs.push(1, input.yaw, input.keys)
    }
}

/** Play a recording back through the same steps. Nothing else is stored: the same inputs are the same run. */
export const replay = (
    inputs: readonly number[],
    runner: (run: Run, input: Input) => void,
    run: Run,
): (() => boolean) => {
    let at = 0
    let used = 0
    const input: Input = { yaw: 0, keys: 0 }
    return () => {
        const steps = inputs[at]
        const yaw = inputs[at + 1]
        const keys = inputs[at + 2]
        if (steps === undefined || yaw === undefined || keys === undefined) {
            return false
        }
        input.yaw = yaw
        input.keys = keys
        runner(run, input)
        used += 1
        if (used >= steps) {
            at += 3
            used = 0
        }
        return true
    }
}
