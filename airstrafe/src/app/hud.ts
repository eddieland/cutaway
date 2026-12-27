import type { Course } from '../core/course.ts'
import { LEAD_S, secondsLeft } from '../core/flight.ts'
import { FORWARD, JET, JUMP, LEFT, RIGHT, SKI } from '../core/move.ts'
import type { Run } from '../core/run.ts'
import type { Fall } from '../core/why.ts'
import { strafeToward } from '../input/steer.ts'
import { AT_THE_END, fallText, holdWord, LANDING_HINT, readyHint, sectionHint, startHint, TOO_HIGH_UNITS, TOO_LOW_UNITS } from './words.ts'
import type { Hand } from './words.ts'

export interface HudState {
    keys: number
    /** Who is being watched, or null when the player plays. */
    watching: string | null
    /** What there is to say about them, while they get going. */
    about: string
    /** The one thing to notice about them now, or ''. Null in a picture, where the bot says the hints. */
    note: string | null
    ghost: string
    hand: Hand
    /** It walks off the start by itself. */
    goes: boolean
    /** The run goes on in this many beats. 0 while it runs. */
    countIn: number
    /** How much of the light there is that shows where the player is going. Null where a run has none. */
    light: number | null
    /** There is something to fetch up there, so the coach leaves it alone. */
    highIsFine: boolean
}

export interface Hud {
    setCourse: (course: Course) => void
    /** Returns the keys the coach wants held right now, and is not getting. */
    update: (run: Run, now: HudState) => number
    split: (timeMs: number, deltaMs: number | null, against: string) => void
    /** Somebody else is over the line. The player's own finish has a screen of its own, in finish.ts. */
    finish: (run: Run) => void
    /** Say what made the fall. Null when it is not clear. */
    fell: (fall: Fall | null, hand: Hand, section: number) => void
    clear: () => void
}

export const clockText = (ms: number): string => {
    const minutes = Math.floor(ms / 60_000)
    const seconds = ((ms % 60_000) / 1000).toFixed(2).padStart(minutes > 0 ? 5 : 1, '0')
    return minutes > 0 ? `${minutes}:${seconds}` : seconds
}

const SPLIT_SHOWN_MS = 2600
/** Time to read one line, and to look at what it is about. */
const LANDING_TOLD_MS = 2600
/** It comes on a ramp with this much left. A run gets faster, so that is less than it seems. */
const LANDING_LEFT_S = 3.2
/** Before the end of a ramp: time to read five words and to climb. */
const AGAIN_S = 1.5
const COACH_SHOWN_MS = 700
const FALL_SHOWN_MS = 2600
const ABOUT_SHOWN_MS = 4000

/** The mistake being made right now, in words, or nothing. This is what a server map never tells a beginner. */
const coach = (run: Run, { keys, hand, light, highIsFine }: HudState): string => {
    const { mover, course, settings } = run
    if (run.phase !== 'running' || settings.ski !== null) {
        return ''
    }
    // Only a keyboard has W. For the other hands the game walks, and stops walking, by itself.
    if (hand === 'keys' && (keys & FORWARD) !== 0) {
        return 'Let go of W.'
    }
    const beside = course.line[run.lineIndex]
    if (!mover.onRamp || beside === undefined || beside.side === 0) {
        return ''
    }
    const { x, z } = mover.rampNormal
    const face = x * Math.cos(beside.heading) - z * Math.sin(beside.heading) > 0 ? 1 : -1
    const bit = face === 1 ? LEFT : RIGHT
    const hold = holdWord(hand, bit)
    if (face !== beside.side) {
        return `Blue is the far side. ${hold === '' ? 'Aim' : `${hold} here, and aim`} for orange on the next ramp.`
    }
    if ((keys & (LEFT | RIGHT)) !== bit) {
        return `${hold}.`
    }
    // At the end it is about the next ramp, and leaving this one high is right.
    const leaves = light !== null && secondsLeft(run) < LEAD_S
    const high = -run.astray * beside.side
    if (high > TOO_HIGH_UNITS * settings.difficulty.rampWidth && !highIsFine && !leaves) {
        return 'Too high. Turn a little away from the ramp.'
    }
    return high < -TOO_LOW_UNITS * settings.difficulty.rampWidth ? 'Too low. Turn a little toward the ramp.' : ''
}

/** Slope under a skier that is worth a jet, and the charge that is worth starting one with. */
const RISING_UNITS_PER_S = 60
const JET_WORTH = 30

/** The keys a course that teaches wants held now. A hand's buttons light up for the ones that are not. */
const wantedKeys = (run: Run): number => {
    const { mover, course, settings } = run
    if (run.phase === 'finished') {
        return 0
    }
    if (settings.ski === null) {
        return course.spec.startHint === '' ? 0 : strafeToward(run)
    }
    // Only for as long as the hills still have something to say.
    if ((course.sections[run.section]?.hint ?? '') === '') {
        return 0
    }
    const climbing = run.section > 0 && mover.velocity.y > RISING_UNITS_PER_S && mover.energy > JET_WORTH
    return climbing && mover.onGround ? JET : SKI
}

/** What to have a finger on when the count ends, on any course. */
const readyKey = (run: Run): number => (run.settings.ski === null ? strafeToward(run) : SKI)

/** The bot that shows how it is done, as the hints say it. */
export const THE_BOT = 'the bot'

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
    const count = part('count-in')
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
    /** The line about the light comes once, on the first ramp where there is a light and time to read. */
    let toldLight = false
    /** The ramp that was left too low. */
    let againAt: number | null = null

    const hintFor = (run: Run, state: HudState): string => {
        const { keys, hand } = state
        if (course === null || run.phase === 'finished') {
            return ''
        }
        if (run.phase === 'ready') {
            const hint = state.goes ? sectionHint(hand, course, 0) : startHint(hand, course)
            return performance.now() < adviceUntil ? advice : hint
        }
        // Only the course that teaches says more than its own hints, except that W is always a mistake.
        const now = coach(run, state)
        if (now !== '' && performance.now() >= adviceUntil - COACH_SHOWN_MS && (teaches || (keys & FORWARD) !== 0)) {
            advice = now
            adviceUntil = performance.now() + COACH_SHOWN_MS
        }
        // Not at the end of the ramp: there the key for the next one is the news.
        const hasTime = run.mover.onRamp && secondsLeft(run) > LANDING_LEFT_S
        if (!toldLight && teaches && hasTime && (state.light ?? 0) > 0.5) {
            toldLight = true
            advice = LANDING_HINT
            adviceUntil = performance.now() + LANDING_TOLD_MS
        }
        if (performance.now() < adviceUntil) {
            return advice
        }
        const high = -run.astray * (course.line[run.lineIndex]?.side ?? 0)
        if (againAt === run.section && run.mover.onRamp && high < 0 && secondsLeft(run) < AGAIN_S) {
            return AT_THE_END
        }
        // The next ramp's hint while in the air on the way to it.
        const beside = course.line[run.lineIndex + 1]
        const next = course.line.slice(run.lineIndex + 1).find((point) => point.side !== 0)
        const index = run.settings.ski === null && beside?.side === 0 ? next?.section : beside?.section
        return sectionHint(hand, course, index ?? 0)
    }

    return {
        setCourse(next) {
            course = next
            teaches = next.terrain === null && next.spec.startHint !== ''
            banner.textContent = ''
        },
        update(run, state) {
            const { keys, watching, ghost, hand, countIn } = state
            const isBot = watching !== null
            const v = run.mover.velocity
            clock.textContent = clockText(run.timeMs)
            clock.dataset['note'] = isBot ? `watching ${watching}` : ghost && `ghost: ${ghost}`
            speed.textContent = Math.hypot(v.x, v.z).toFixed(0)
            const ready = countIn > 0 ? readyKey(run) : 0
            // The hints tell a player what to press. Over somebody else's run there is a word about them, or a note.
            const theirs = state.note || (run.timeMs < ABOUT_SHOWN_MS ? state.about : '')
            hint.textContent =
                countIn > 0 ? readyHint(hand, ready) : state.note !== null ? theirs : hintFor(run, state)
            count.textContent = countIn > 0 ? String(countIn) : ''
            // Whoever only watches races nobody, and it would lie under the note.
            split.hidden = performance.now() > splitUntil || state.note !== null
            pad.hidden = isBot || hand !== 'keys'
            for (const { lamp, bit } of lamps) {
                lamp.className = (keys & bit) === 0 ? '' : 'on'
                lamp.hidden = bit === JET && run.settings.ski === null
            }
            const all = course?.length ?? 1
            const here = course?.line[run.lineIndex]?.s ?? 0
            fill.style.width = `${(run.phase === 'finished' ? 1 : here / all) * 100}%`
            energy.hidden = run.settings.ski === null
            charge.style.height = `${(run.mover.energy / (run.settings.ski?.energy ?? 1)) * 100}%`
            const wanted = isBot ? 0 : ready || wantedKeys(run)
            return (keys & wanted) === wanted ? 0 : wanted
        },
        split(timeMs, deltaMs, against) {
            splitUntil = performance.now() + SPLIT_SHOWN_MS
            const sign = deltaMs !== null && deltaMs > 0 ? '+' : ''
            split.textContent =
                deltaMs === null ? clockText(timeMs) : `${sign}${(deltaMs / 1000).toFixed(2)} on ${against}`
            split.className = `split ${deltaMs !== null && deltaMs > 0 ? 'behind' : 'ahead'}`
        },
        finish(run) {
            const falls = run.falls === 0 ? 'no falls' : `${run.falls} ${run.falls === 1 ? 'fall' : 'falls'}`
            banner.textContent = `${clockText(run.timeMs)}\n${falls}`
        },
        fell(fall, hand, section) {
            advice = fallText(hand, fall, section)
            againAt = fall?.why === 'low' || fall?.why === 'slow' ? fall.section : null
            adviceUntil = performance.now() + FALL_SHOWN_MS
        },
        clear() {
            // At once and not with the next frame: a pause can come before it.
            clock.textContent = clockText(0)
            speed.textContent = '0'
            banner.textContent = ''
            splitUntil = 0
            toldLight = false
            againAt = null
        },
    }
}
