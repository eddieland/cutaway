import type { Course } from '../core/course.ts'
import { FORWARD, JET, JUMP, LEFT, RIGHT, SKI } from '../core/move.ts'
import type { Run } from '../core/run.ts'

export interface Hud {
    setCourse: (course: Course) => void
    update: (run: Run, keys: number, isBot: boolean, ghost: string) => void
    split: (timeMs: number, deltaMs: number | null, against: string) => void
    finish: (run: Run, isBest: boolean) => void
    /** Say what went wrong just before the fall. */
    fell: () => void
    clear: () => void
}

export const clockText = (ms: number): string => {
    const minutes = Math.floor(ms / 60_000)
    const seconds = ((ms % 60_000) / 1000).toFixed(2).padStart(minutes > 0 ? 5 : 1, '0')
    return minutes > 0 ? `${minutes}:${seconds}` : seconds
}

const SPLIT_SHOWN_MS = 2600
const COACH_SHOWN_MS = 700
const FALL_SHOWN_MS = 2600
/** Off the line by this much, at a ramp of normal width, is worth a word. */
const TOO_HIGH_UNITS = 45
const TOO_LOW_UNITS = 55

/** The mistake being made right now, in words, or nothing. This is what a server map never tells a beginner. */
const coach = (run: Run, keys: number): string => {
    const { mover, course, settings } = run
    if (run.phase !== 'running' || settings.ski !== null) {
        return ''
    }
    if ((keys & FORWARD) !== 0) {
        return 'Let go of W.'
    }
    const beside = course.line[run.lineIndex]
    if (!mover.onRamp || beside === undefined || beside.side === 0) {
        return ''
    }
    const { x, z } = mover.rampNormal
    const face = x * Math.cos(beside.heading) - z * Math.sin(beside.heading) > 0 ? 1 : -1
    const [name, bit] = face === 1 ? (['A', LEFT] as const) : (['D', RIGHT] as const)
    if (face !== beside.side) {
        return `Blue is the far side. Hold ${name} here, and aim for orange on the next ramp.`
    }
    if ((keys & (LEFT | RIGHT)) !== bit) {
        return `Hold ${name}.`
    }
    const high = -run.astray * beside.side
    if (high > TOO_HIGH_UNITS * settings.difficulty.rampWidth) {
        return 'Too high. Turn a little away from the ramp.'
    }
    return high < -TOO_LOW_UNITS * settings.difficulty.rampWidth ? 'Too low. Turn a little toward the ramp.' : ''
}

export const createHud = (root: HTMLElement): Hud => {
    const part = (name: string): HTMLElement => {
        const element = document.createElement('div')
        element.className = name
        root.append(element)
        return element
    }
    const clock = part('clock')
    const split = part('split')
    const hint = part('hint')
    const speed = part('speed')
    const pad = part('keys')
    const progress = part('progress')
    const energy = part('energy')
    const banner = part('banner')
    const fill = document.createElement('i')
    progress.append(fill)
    const charge = document.createElement('i')
    energy.append(charge)
    const caps = [
        ['A', LEFT],
        ['W', FORWARD],
        ['D', RIGHT],
        ['space', JUMP | SKI],
        ['jet', JET],
    ] as const
    const lamps = caps.map(([label, bit]) => {
        const lamp = document.createElement('b')
        lamp.textContent = label
        pad.append(lamp)
        return { lamp, bit }
    })
    let course: Course | null = null
    let teaches = false
    let splitUntil = 0
    let advice = ''
    let adviceUntil = 0

    const hintFor = (run: Run, keys: number): string => {
        if (course === null || run.phase === 'finished') {
            return ''
        }
        if (run.phase === 'ready') {
            return performance.now() < adviceUntil ? advice : course.spec.startHint
        }
        // Only the course that teaches says more than its own hints, except that W is always a mistake.
        const now = coach(run, keys)
        if (now !== '' && performance.now() >= adviceUntil - COACH_SHOWN_MS && (teaches || (keys & FORWARD) !== 0)) {
            advice = now
            adviceUntil = performance.now() + COACH_SHOWN_MS
        }
        if (performance.now() < adviceUntil) {
            return advice
        }
        // The next ramp's hint while in the air on the way to it.
        const beside = course.line[run.lineIndex + 1]
        const next = course.line.slice(run.lineIndex + 1).find((point) => point.side !== 0)
        const index = run.settings.ski === null && beside?.side === 0 ? next?.section : beside?.section
        return course.sections[index ?? 0]?.hint ?? ''
    }

    return {
        setCourse(next) {
            course = next
            teaches = next.terrain === null && next.spec.startHint !== ''
            banner.textContent = ''
        },
        update(run, keys, isBot, ghost) {
            const v = run.mover.velocity
            clock.textContent = clockText(run.timeMs)
            clock.dataset['note'] = isBot ? 'watching the bot' : ghost && `ghost: ${ghost}`
            speed.textContent = Math.hypot(v.x, v.z).toFixed(0)
            hint.textContent = hintFor(run, keys)
            split.hidden = performance.now() > splitUntil
            pad.hidden = isBot
            for (const { lamp, bit } of lamps) {
                lamp.className = (keys & bit) === 0 ? '' : 'on'
                lamp.hidden = bit === JET && run.settings.ski === null
            }
            const all = course?.length ?? 1
            const here = course?.line[run.lineIndex]?.s ?? 0
            fill.style.width = `${(run.phase === 'finished' ? 1 : here / all) * 100}%`
            energy.hidden = run.settings.ski === null
            charge.style.height = `${(run.mover.energy / (run.settings.ski?.energy ?? 1)) * 100}%`
        },
        split(timeMs, deltaMs, against) {
            splitUntil = performance.now() + SPLIT_SHOWN_MS
            const sign = deltaMs !== null && deltaMs > 0 ? '+' : ''
            split.textContent =
                deltaMs === null ? clockText(timeMs) : `${sign}${(deltaMs / 1000).toFixed(2)} on ${against}`
            split.className = `split ${deltaMs !== null && deltaMs > 0 ? 'behind' : 'ahead'}`
        },
        finish(run, isBest) {
            const falls = run.falls === 0 ? 'no falls' : `${run.falls} ${run.falls === 1 ? 'fall' : 'falls'}`
            banner.textContent = `${clockText(run.timeMs)}  ${falls}${isBest ? '  new best' : ''}  R to go again`
        },
        fell() {
            const why = performance.now() < adviceUntil + 1500 ? advice : ''
            advice = why === '' ? 'You fell. Go again.' : `You fell. ${why}`
            adviceUntil = performance.now() + FALL_SHOWN_MS
        },
        clear() {
            banner.textContent = ''
            splitUntil = 0
        },
    }
}
