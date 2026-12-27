import { cast, tower } from './forge.ts'
import type { Casting, Recipe } from './forge.ts'
import { boot, grounds } from './steps.ts'
import type { Ground } from './steps.ts'

const bronze = 'Bells'
const work = 'Work & weather'
const fight = 'Warnings'
const result = 'Orders & outcomes'
const footsteps = 'Footsteps'

function voice(group: string, label: string, seconds: number, recipe: Recipe) {
    return { group, label, render: () => cast(seconds, recipe) }
}
function bell(label: string, hz: number, life: number, cracked = false, far = false, stop = false) {
    return voice(bronze, label, stop ? 0.56 : life * 7, (s) => {
        s.bell(0, hz, 0.164, life, cracked)
        if (stop) {
            s.damp(0.37)
            s.rub(0.36, 650, 400, 0.036, 0.17)
        }
        if (far) {
            s.distant()
        }
    })
}
function harness(s: Casting) {
    s.bell(0, 663, 0.086, 0.084)
    s.bell(0.048, 861, 0.072, 0.077)
    s.bell(0.152, 690, 0.078, 0.067)
    s.knock(0.26, false, 0.15)
}
function wing(s: Casting, at: number, hz: number) {
    s.rub(at, 2650, 1840, 0.29, 0.153, 0.16)
    s.ring(at, hz, 0.144, 0.25, hz * 1.42, 0.022)
}
function thump(s: Casting, hz: number, gain: number) {
    s.ring(0, hz, gain, 0.235, 63)
    s.ring(0.005, hz * 2.7, gain * 0.65, 0.121, 142)
    s.rub(0, 1200, 980, gain * 1.25, 0.154)
}
function glass(s: Casting, hz: number) {
    s.ring(0, hz, 0.12, 0.31)
    s.ring(0.225, hz * 1.5, 0.09, 0.39)
}
const designs = {
    cast: bell('Tower · near', tower, 1),
    far: bell('Tower · far', tower, 1, false, true),
    small: bell('Small · near', tower * 3, 0.24),
    smallFar: bell('Small · far', tower * 3, 0.24, false, true),
    cracked: bell('Cracked · near', tower * 1.5, 0.35, true),
    crackFar: bell('Cracked · far', tower * 1.5, 0.35, true, true),
    hand: bell('Hand on rim', tower, 1, false, false, true),
    harness: voice(bronze, 'Harness · traffic', 0.68, harness),
    train: voice(bronze, 'Harness · distant', 0.8, (s) => {
        harness(s)
        s.distant()
    }),
    wood: voice(work, 'Wood', 0.24, (s) => s.knock(0, false, 0.22)),
    stone: voice(work, 'Stone', 0.42, (s) => s.knock(0, true, 0.18)),
    split: voice(work, 'Last cut', 0.49, (s) => {
        s.knock(0, false, 0.21)
        s.rub(0.047, 790, 570, 0.3, 0.32)
        s.knock(0.109, false, 0.143)
    }),
    rope: voice(work, 'Rope under load', 1.2, (s) => {
        for (let i = 0; i < 22; i++) {
            const t = i * 0.028 + i * i * 0.0008
            s.rub(t, 580 + i * 16, 145, 0.126, 0.093)
            s.ring(t, 266 + i * 5, 0.08, 0.13, 384)
        }
        s.rub(0, 1250, 810, 0.103, 1.14, 0.29)
    }),
    water: voice(work, 'Water on stone', 3.2, (s) => {
        s.rub(0, 620, 450, 0.18, 3.2, 0.22)
        s.rub(0.27, 3110, 1700, 0.088, 2.4, 0.41)
        for (let i = 0; i < 68; i++) {
            const hz = 340 + s.random() ** 2 * 1770
            s.ring(s.random() * 2.4, hz, 0.016 + s.random() * 0.028, 0.14, hz * 2.2, 0.009)
        }
    }),
    wind: voice(work, 'Wind through reeds', 6.8, (s) => {
        s.rub(0, 390, 177, 0.19, 6.8, 0.41)
        s.rub(0.5, 960, 360, 0.081, 5.7, 0.18)
        s.rub(1.21, 659, 23, 0.046, 5.1, 0.38)
        s.rub(2.36, 1780, 720, 0.092, 4.2, 0.29)
    }),
    cloth: voice(work, 'Cloth in a gust', 0.69, (s) => {
        s.rub(0, 1600, 1240, 0.19, 0.44, 0.39)
        s.rub(0.137, 400, 310, 0.196, 0.18)
        s.rub(0.23, 3400, 1730, 0.116, 0.43, 0.24)
    }),
    horn: voice(work, 'Ferry call', 2.6, (s) => {
        for (let i = 1; i <= 6; i++) {
            s.ring(0, 146.7 * i, 0.47 / i, 2.5, 149 * i, 0.36)
            s.ring(0.32, tower * i, 0.26 / i, 2.12, tower * i, 0.18)
        }
    }),
    high: voice(work, 'Soft ring · high', 0.64, (s) => glass(s, 1173)),
    low: voice(work, 'Soft ring · low', 0.64, (s) => glass(s, 587)),
    drop: voice(work, 'Drop in glass', 0.39, (s) => {
        s.ring(0, 669, 0.127, 0.115, 1490, 0.007)
        s.ring(0.027, 1320, 0.09, 0.34)
    }),
    ripe: voice(work, 'Catch two now', 0.44, (s) => {
        s.ring(0, 1480, 0.11, 0.24)
        s.ring(0.122, 2210, 0.077, 0.31)
    }),
    full: voice(work, 'Flask full', 0.91, (s) => {
        s.bell(0, 440, 0.115, 0.083)
        s.bell(0.178, 880, 0.103, 0.1)
    }),
    rook: voice(fight, 'Rook · first peck next', 0.4, (s) => {
        wing(s, 0, 1220)
        wing(s, 0.104, 1440)
    }),
    second: voice(fight, 'Rook · second peck next', 0.3, (s) => wing(s, 0, 1690)),
    rise: voice(fight, 'Ram · two ticks', 0.43, (s) => {
        s.rub(0, 650, 340, 0.35, 0.42, 0.29)
        s.knock(0.18, false, 0.14)
    }),
    hoof: voice(fight, 'Ram · stomp next', 0.46, (s) => {
        s.rub(0, 760, 200, 0.31, 0.42, 0.38)
        for (let i = 1; i <= 4; i++) {
            s.ring(0, 281 * i, 0.45 / i, 0.46, 649 * i, 0.085)
        }
    }),
    nip: voice(fight, 'Latch · nip next', 0.37, (s) => {
        s.knock(0, true, 0.176)
        s.ring(0, 2090, 0.108, 0.19)
        s.ring(0.081, 2550, 0.143, 0.21)
    }),
    crush: voice(fight, 'Latch · crush next', 0.44, (s) => {
        for (let i = 0; i < 3; i++) {
            s.rub(i * 0.073, 1230 - 250 * i, 390, 0.39, 0.155)
            s.ring(i * 0.073, 890 - 174 * i, 0.19, 0.23, 380)
        }
    }),
    blade: voice(fight, 'Blade raised', 0.4, (s) => {
        s.rub(0, 2500, 1140, 0.3, 0.35, 0.23)
        s.ring(0, 936, 0.15, 0.38, 1240)
    }),
    bow: voice(fight, 'Bow drawn', 0.4, (s) => {
        s.rub(0, 1210, 170, 0.17, 0.33, 0.29)
        s.ring(0, 486, 0.24, 0.4, 790, 0.046)
    }),
    spark: voice(fight, 'Rod charged', 0.41, (s) => {
        for (let i = 0; i < 7; i++) {
            s.ring(i * 0.041, 1100 + i * 121, 0.13, 0.123)
        }
    }),
    rail: voice(fight, 'mudPie shoots', 0.34, (s) => {
        s.rub(0, 4200, 2050, 0.19, 0.19)
        s.ring(0, 505, 0.178, 0.32, 260)
    }),
    ready: voice(fight, 'Answer in reach', 0.19, (s) => s.buckle(0)),
    charge: voice(fight, 'Flare ready', 0.31, (s) => s.ring(0, 1540, 0.163, 0.309, 3250, 0.037)),
    bread: voice(fight, 'Hurt · roll available', 0.27, (s) => {
        s.ring(0, 380, 0.17, 0.158)
        s.ring(0.11, 380, 0.17, 0.158)
    }),
    edge: voice(fight, 'Back at rail', 0.21, (s) => s.ring(0, 701, 0.128, 0.19, 301)),
    seat: voice(result, 'Order set', 0.069, (s) => s.ring(0, 508, 0.091, 0.063)),
    pulse: voice(result, 'Yard tick', 0.11, (s) => {
        s.ring(0, 485, 0.079, 0.1)
        s.rub(0, 1310, 800, 0.095, 0.07)
    }),
    answer: voice(result, 'Answer · first', 1.13, (s) => s.bell(0, 880, 0.193, 0.16)),
    empty: voice(result, 'Answer · spent on air', 0.23, (s) => {
        s.bell(0, 611, 0.129, 0.113, true)
        s.damp(0.061)
    }),
    hit: voice(result, 'You hit', 0.25, (s) => thump(s, 324, 0.195)),
    hurt: voice(result, 'You take a hit', 0.26, (s) => thump(s, 206, 0.253)),
    heavy: voice(result, 'Heavy blow', 0.4, (s) => {
        thump(s, 167, 0.29)
        s.rub(0.028, 501, 235, 0.24, 0.34)
    }),
    miss: voice(result, 'Miss · air', 0.31, (s) => s.rub(0, 1880, 1140, 0.23, 0.3, 0.27)),
    parry: voice(result, 'Parry', 0.37, (s) => {
        s.ring(0, 1712, 0.133, 0.36)
        s.rub(0, 4100, 2700, 0.218, 0.128)
    }),
    clang: voice(result, 'Armor stops it', 0.26, (s) => {
        s.knock(0, true, 0.144)
        s.ring(0, 816, 0.163, 0.25)
    }),
    eat: voice(result, 'Roll eaten', 0.25, (s) => {
        s.rub(0, 1660, 1110, 0.28, 0.142)
        s.rub(0.075, 2250, 1720, 0.15, 0.17)
    }),
    flare: voice(result, 'Flare released', 0.38, (s) => {
        s.ring(0, 2260, 0.115, 0.34, 790)
        s.rub(0, 4800, 2400, 0.179, 0.37)
    }),
    fall: voice(result, 'You fall', 1.21, (s) => {
        s.bell(0, 248, 0.158, 0.136, true)
        s.ring(0.054, 465, 0.21, 1.04, 56, 0.09)
        s.knock(0.374, false, 0.22)
    }),
    lost: voice(result, 'Brass lost', 0.84, (s) => {
        s.bell(0, 461, 0.116, 0.067, true)
        s.bell(0.142, 330, 0.128, 0.093, true)
    }),
    dry: voice(result, 'Out of shots', 0.31, (s) => {
        s.buckle(0)
        s.buckle(0.108)
    }),
    win: voice(result, 'You win', 2.15, (s) => {
        s.bell(0, 440, 0.13, 0.24)
        s.bell(0.19, 660, 0.135, 0.27)
        s.ring(0.19, 880, 0.076, 1.7)
    }),
}

export type Step = `${Ground}-${'full' | 'light'}`
export type Cue = keyof typeof designs | Step
export function step(ground: Ground, loaded: boolean): Step {
    return `${ground}-${loaded ? 'full' : 'light'}`
}
const boots: Partial<Record<Step, ReturnType<typeof voice>>> = {}
for (const ground of grounds) {
    for (const full of [false, true]) {
        const id = step(ground, full)
        const name = ground.charAt(0).toUpperCase() + ground.slice(1)
        boots[id] = voice(footsteps, `${name} · ${full ? 'full' : 'light'}`, 0.43, (s) => boot(s, ground, full))
    }
}
export const voices = { ...designs, ...boots }
export const cues = Object.keys(voices).filter((id): id is Cue => Object.hasOwn(voices, id))
export function instrument(id: Cue) {
    const v = voices[id]
    if (!v) {
        throw new Error(id)
    }
    return v
}
const cache: Partial<Record<Cue, Float32Array<ArrayBuffer>>> = {}
export function signal(id: Cue) {
    cache[id] ??= instrument(id).render()
    return cache[id]
}
