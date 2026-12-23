import type { Course } from '../core/course.ts'
import { FORWARD, JET, JUMP, LEFT, RIGHT, SKI } from '../core/move.ts'
import type { Run } from '../core/run.ts'

export interface Hud {
    setCourse: (course: Course) => void
    update: (run: Run, keys: number, isBot: boolean, ghost: string) => void
    split: (timeMs: number, deltaMs: number | null, against: string) => void
    finish: (run: Run, isBest: boolean) => void
    clear: () => void
}

export const clockText = (ms: number): string => {
    const minutes = Math.floor(ms / 60_000)
    const seconds = ((ms % 60_000) / 1000).toFixed(2).padStart(minutes > 0 ? 5 : 1, '0')
    return minutes > 0 ? `${minutes}:${seconds}` : seconds
}

const SPLIT_SHOWN_MS = 2600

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
    let splitUntil = 0

    const hintFor = (run: Run, keys: number): string => {
        if (course === null || run.phase === 'finished') {
            return ''
        }
        if (run.phase === 'ready') {
            return course.spec.startHint
        }
        if (run.settings.ski === null && (keys & FORWARD) !== 0 && run.settings.difficulty.strafeAssist < 0.99) {
            return 'Let go of W.'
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
        clear() {
            banner.textContent = ''
            splitUntil = 0
        },
    }
}
