import type { Rng } from '../core/rng.ts'
import { clamp01, damp, lerp, smoothstep } from '../core/rng.ts'
import type { Temperament } from '../looks/looks.ts'
import type { MoveId } from './acting.ts'
import type { Pose } from './pose.ts'
import type { Feeling } from './types.ts'

export interface Now {
    feeling: Feeling
    moving: boolean
    busy: boolean
}

const FIDGETS = [
    'shift',
    'tilt',
    'air',
    'behind',
    'tall',
    'away',
    'hops',
    'huff',
    'stretch',
    'paw',
    'lick',
    'yawn',
    'scratch',
    'shake',
    'sniff',
] as const

/** What fits a bad mood. */
const GLOOMY: ReadonlySet<MoveId> = new Set(['shift', 'behind', 'away', 'huff', 'paw'])

/** What it does when nobody asks for anything: blinks, looks about, sits down, and has small ideas. */
export class Idle {
    /** Where the eyes want to go, against its heading. */
    yaw = 0
    pitch = 0
    pupil = 0
    /** A move it would like to make, for the creature to start or to ignore. */
    wants: MoveId | null = null
    /** Whether it sits down when it has nothing to do. */
    sits = true
    /** Looks away for a moment, even from what it was told to look at. */
    glancing = false
    private readonly rng: Rng
    private readonly temper: Temperament
    private glanceIn = 0.6
    private glanceS = 0
    private blinkIn: number
    private blinkAt = 9
    private again = false
    private fidgetIn: number
    private sitting = 0
    private sitS = 0
    private sinceS = 0
    private leads = false
    private last: MoveId | null = null
    private readonly weights = new Float64Array(FIDGETS.length)

    constructor(rng: Rng, temper: Temperament) {
        this.rng = rng
        this.temper = temper
        this.blinkIn = rng.range(0.4, 3)
        this.fidgetIn = rng.range(1.2, 3.5)
    }

    stand(): void {
        this.sitS = 0
        this.sinceS = 0
    }

    lookAhead(): void {
        this.yaw = 0
        this.pitch = 0
        this.glancing = false
        this.glanceIn = 1.4
    }

    blink(): void {
        if (this.blinkAt > 0.3) {
            this.blinkAt = 0
        }
    }

    /** On the way somewhere the eyes go there first. */
    heading(toGo: number, turning: boolean): void {
        this.leads = turning
        if (turning) {
            this.yaw = toGo
            this.pitch = 0
        }
    }

    /** How far shut a blink has the eyes now. */
    lid(dtS: number): number {
        this.blinkIn -= dtS
        this.blinkAt += dtS
        if (this.blinkIn < 0) {
            this.blinkAt = 0
            // Now and then two in a row.
            this.again = !this.again && this.rng.chance(0.24)
            this.blinkIn = this.again ? 0.27 : this.rng.range(1.6, 5.2)
        }
        const t = this.blinkAt
        return smoothstep(0, 0.055, t) * (1 - smoothstep(0.085, 0.21, t))
    }

    update(dtS: number, p: Pose, now: Now): void {
        const { rng, temper } = this
        const { tired, fear, anger, joy, sad, dirt } = now.feeling
        const lively = clamp01(0.5 + temper.busy * 0.5 + joy * 0.25 - tired * 0.5 - sad * 0.3)
        this.sinceS = now.moving || now.busy ? 0 : this.sinceS + dtS

        this.look(dtS, now, lively)
        this.pupil = damp(this.pupil, 0, 0.8, dtS)

        // Weight goes from foot to foot, slowly, always.
        const slow = this.sinceS
        const calm = now.busy || now.moving ? 0 : 1
        p.shiftX += Math.sin(slow * 0.63) * 0.012 * calm
        p.roll -= Math.sin(slow * 0.63) * 0.014 * calm
        p.headR += Math.sin(slow * 0.41 + 2) * 0.045 * calm

        this.sitS -= dtS
        const wantsSeat = this.sitS > 0 && calm > 0 && fear < 0.3
        this.sitting = damp(this.sitting, wantsSeat ? 1 : 0, wantsSeat ? 3 : 6, dtS)
        p.sit += this.sitting

        if (calm === 0) {
            this.fidgetIn = Math.max(this.fidgetIn, rng.range(0.7, 1.8))
            return
        }
        this.fidgetIn -= dtS
        if (this.fidgetIn > 0) {
            return
        }
        this.fidgetIn = lerp(5.6, 1.5, lively) * rng.range(0.65, 1.4)
        const lazy = clamp01(-temper.busy) + tired
        if (this.sits && this.sitS <= 0 && this.sinceS > 5 && rng.chance(0.12 + lazy * 0.5 + sad * 0.3)) {
            this.sitS = rng.range(7, 16) * (1 + lazy * 0.6)
            return
        }
        const shy = clamp01(-temper.bold) + fear
        const bold = clamp01(temper.bold)
        const seated = this.sitS > 0
        const upset = Math.max(fear, anger, sad) > 0.4
        for (const [i, id] of FIDGETS.entries()) {
            this.weights[i] =
                id === this.last || (upset && !GLOOMY.has(id))
                    ? 0
                    : liking(id, { shy, bold, lively, lazy, dirt, seated, temper })
        }
        this.wants = FIDGETS[pickIndex(rng, this.weights)]
        this.last = this.wants
    }

    private look(dtS: number, now: Now, lively: number): void {
        const { rng, temper } = this
        this.glanceIn -= dtS
        this.glanceS -= dtS
        if (this.glanceS < 0) {
            this.glancing = false
        }
        if (this.leads || this.glanceIn > 0 || now.busy) {
            return
        }
        const shy = clamp01(-temper.bold) + now.feeling.fear
        const wide = now.moving ? 0.35 : 0.75
        if (rng.chance(0.42 + temper.bold * 0.25)) {
            this.yaw = rng.bell() * 0.12
            this.pitch = rng.bell() * 0.06
        } else {
            this.yaw = rng.bell() * wide * (1 + shy * 0.5)
            this.pitch = rng.bell() * 0.28 + shy * 0.06
        }
        this.pupil = rng.range(-0.06, 0.16)
        this.glanceIn = lerp(2.9, 0.8, lively) * rng.range(0.5, 1.5) * (1 - shy * 0.35)
        // A bold one holds your eye. A shy one cannot.
        this.glancing = rng.chance(0.16 + shy * 0.45 - clamp01(temper.bold) * 0.12)
        this.glanceS = rng.range(0.35, 0.9)
    }
}

interface Mind {
    shy: number
    bold: number
    lively: number
    lazy: number
    dirt: number
    seated: boolean
    temper: Temperament
}

function liking(id: (typeof FIDGETS)[number], m: Mind): number {
    const up = m.seated ? 0 : 1
    switch (id) {
        case 'shift': {
            return 1.2 * up
        }
        case 'tilt': {
            return 0.8 + Math.max(0, m.temper.warm) * 0.8
        }
        case 'air': {
            return 0.7
        }
        case 'behind': {
            return m.shy * 1.8 + 0.1
        }
        case 'tall': {
            return m.bold * 2 * up
        }
        case 'away': {
            return m.shy * 1.8
        }
        case 'hops': {
            return Math.max(0, m.lively - 0.55) * 3.5 * up
        }
        case 'huff': {
            return 0.2 + Math.max(0, m.temper.stubborn) * 1.4
        }
        case 'stretch': {
            return (0.25 + m.lazy * 0.5) * up
        }
        case 'paw': {
            return (0.3 + m.lively * 0.7) * up
        }
        case 'lick': {
            return 0.5
        }
        case 'yawn': {
            return m.lazy * 1.5
        }
        case 'scratch': {
            return 0.3 + m.dirt * 1.2
        }
        case 'shake': {
            return 0.15 + m.dirt * 1.6
        }
        case 'sniff': {
            return 0.5 * up
        }
    }
}

function pickIndex(rng: Rng, weights: Float64Array): number {
    let total = 0
    for (const w of weights) {
        total += w
    }
    let roll = rng.next() * total
    for (let i = 0; i < weights.length; i++) {
        roll -= weights[i]
        if (roll < 0) {
            return i
        }
    }
    return 0
}
