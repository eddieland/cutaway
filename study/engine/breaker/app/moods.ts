/**
 * The light of each stretch: its sky, its water and its foam. The sky is one for the whole picture and goes with the
 * rider. The water has its color where it is, so the next stretch can be seen coming.
 */
import { smooth } from '../core/wave.ts'

type Color = readonly [red: number, green: number, blue: number]

/** What there is to say about a light, once for each part of it. */
export const eachPart = <T>(make: () => T) => ({
    /** The sky: overhead, halfway down, and at the horizon, away from the sun and toward it. */
    zenith: make(),
    high: make(),
    middle: make(),
    middleSun: make(),
    low: make(),
    lowSun: make(),
    /** Clouds, and how the sun lights their edges. */
    cloud: make(),
    cloudSun: make(),
    /** The color of the sun or the moon, and where it stands: along the crest, up, behind the wall. */
    sun: make(),
    sunAt: make(),
    /** Foam and spray in the shade, and what the light adds to them. */
    shade: make(),
    lit: make(),
    /** Water: where it is thick, where light comes through, and where it is thinnest. */
    deep: make(),
    jade: make(),
    glow: make(),
    /** Three numbers: foam on the face, foam at the lip, and how sharp the disc of the sun is. */
    foam: make(),
    /** Three numbers: more clouds or fewer (0 as painted), how thick the air is, how far the eyes open. */
    air: make(),
})
type Part = keyof ReturnType<typeof eachPart>
type Mood = Readonly<Record<Part, Color>>
export const createMood = () => eachPart((): [number, number, number] => [0, 0, 0])
export type Here = ReturnType<typeof createMood>
const isPart = (name: string): name is Part => name in SUNSET
/** All parts, by name. */
export const parts = (): Part[] => Object.keys(SUNSET).filter((name) => isPart(name))

const SUNSET: Mood = {
    zenith: [0.012, 0.018, 0.06],
    high: [0.035, 0.05, 0.13],
    middle: [0.1, 0.07, 0.19],
    middleSun: [0.62, 0.17, 0.16],
    low: [0.2, 0.11, 0.22],
    lowSun: [1.9, 0.72, 0.2],
    cloud: [0.03, 0.03, 0.075],
    cloudSun: [2.3, 0.62, 0.22],
    sun: [1, 0.62, 0.28],
    sunAt: [0.8, 0.17, 0.5],
    shade: [0.16, 0.25, 0.29],
    lit: [1.5, 0.78, 0.4],
    deep: [0.004, 0.05, 0.07],
    jade: [0.1, 0.6, 0.27],
    glow: [1.25, 0.74, 0.17],
    foam: [0.6, 1, 1],
    air: [0, 1, 1.05],
}

const NOON: Mood = {
    zenith: [0.02, 0.1, 0.36],
    high: [0.06, 0.22, 0.56],
    middle: [0.12, 0.36, 0.68],
    middleSun: [0.26, 0.5, 0.76],
    low: [0.26, 0.52, 0.74],
    lowSun: [0.55, 0.78, 0.9],
    cloud: [0.45, 0.56, 0.68],
    cloudSun: [1.2, 1.2, 1.15],
    sun: [0.6, 0.58, 0.5],
    sunAt: [0.75, 0.5, 0.45],
    shade: [0.26, 0.4, 0.48],
    lit: [0.8, 0.78, 0.7],
    deep: [0, 0.07, 0.17],
    jade: [0, 0.4, 0.42],
    glow: [0.3, 1, 0.62],
    foam: [0.35, 0.5, 1],
    air: [-0.05, 0.8, 0.9],
}

const GLASS: Mood = {
    zenith: [0.006, 0.012, 0.07],
    high: [0.015, 0.03, 0.16],
    middle: [0.04, 0.08, 0.3],
    middleSun: [0.12, 0.22, 0.55],
    low: [0.12, 0.2, 0.5],
    lowSun: [0.5, 0.75, 1.3],
    cloud: [0.01, 0.015, 0.06],
    cloudSun: [0.4, 0.55, 1.1],
    sun: [0.75, 0.85, 1.1],
    sunAt: [0.8, 0.14, 0.3],
    shade: [0.05, 0.1, 0.3],
    lit: [0.5, 0.65, 1.1],
    deep: [0.001, 0.008, 0.06],
    jade: [0.01, 0.1, 0.55],
    glow: [0.08, 0.42, 1.5],
    foam: [0.15, 0.35, 1],
    air: [0, 1, 1.15],
}

const STORM: Mood = {
    zenith: [0.035, 0.045, 0.05],
    high: [0.07, 0.085, 0.09],
    middle: [0.15, 0.175, 0.175],
    middleSun: [0.24, 0.27, 0.25],
    low: [0.27, 0.31, 0.3],
    lowSun: [0.46, 0.5, 0.42],
    cloud: [0.035, 0.045, 0.05],
    cloudSun: [0.3, 0.33, 0.3],
    sun: [0.12, 0.13, 0.1],
    sunAt: [0.8, 0.3, 0.5],
    shade: [0.42, 0.48, 0.48],
    lit: [0.3, 0.32, 0.28],
    deep: [0.012, 0.03, 0.03],
    jade: [0.05, 0.16, 0.12],
    glow: [0.3, 0.42, 0.26],
    foam: [1.9, 1.5, 0],
    air: [0.25, 2.1, 1.1],
}

const EMBER: Mood = {
    zenith: [0.05, 0.008, 0.03],
    high: [0.16, 0.02, 0.05],
    middle: [0.42, 0.05, 0.06],
    middleSun: [1.2, 0.2, 0.05],
    low: [0.6, 0.09, 0.07],
    lowSun: [2.5, 0.6, 0.08],
    cloud: [0.07, 0.01, 0.03],
    cloudSun: [2.4, 0.45, 0.1],
    sun: [1, 0.45, 0.15],
    sunAt: [0.9, 0.13, 0.28],
    shade: [0.3, 0.12, 0.13],
    lit: [1.7, 0.6, 0.25],
    deep: [0.03, 0.006, 0.018],
    jade: [0.32, 0.04, 0.08],
    glow: [2, 0.5, 0.1],
    foam: [0.5, 1, 1],
    air: [-0.05, 1, 1.05],
}

const MOON: Mood = {
    zenith: [0.002, 0.004, 0.012],
    high: [0.006, 0.011, 0.028],
    middle: [0.016, 0.027, 0.055],
    middleSun: [0.05, 0.08, 0.13],
    low: [0.035, 0.055, 0.09],
    lowSun: [0.22, 0.3, 0.42],
    cloud: [0.005, 0.008, 0.017],
    cloudSun: [0.35, 0.45, 0.62],
    sun: [0.75, 0.88, 1],
    sunAt: [0.6, 0.34, 0.66],
    shade: [0.1, 0.13, 0.18],
    lit: [0.75, 0.9, 1.1],
    deep: [0.003, 0.007, 0.014],
    jade: [0.02, 0.06, 0.09],
    glow: [0.45, 0.62, 0.72],
    foam: [0.2, 0.7, 1],
    air: [0, 0.9, 1.3],
}

const MORNING: Mood = {
    zenith: [0.05, 0.07, 0.2],
    high: [0.14, 0.13, 0.28],
    middle: [0.36, 0.2, 0.26],
    middleSun: [1, 0.42, 0.2],
    low: [0.5, 0.24, 0.2],
    lowSun: [2.3, 1.1, 0.36],
    cloud: [0.2, 0.12, 0.18],
    cloudSun: [2.4, 1, 0.45],
    sun: [1, 0.8, 0.5],
    sunAt: [0.85, 0.2, 0.42],
    shade: [0.16, 0.12, 0.13],
    lit: [1.7, 0.85, 0.35],
    deep: [0.05, 0.025, 0.03],
    jade: [0.5, 0.22, 0.06],
    glow: [2.3, 1.05, 0.28],
    foam: [0.3, 0.6, 1],
    air: [0, 0.75, 0.95],
}

/** From where on which light, and over how many meters it comes. */
const STRETCHES: readonly (readonly [fromM: number, overM: number, mood: Mood])[] = [
    [-1e5, 1, SUNSET],
    [400, 160, NOON],
    [1060, 130, GLASS],
    [1650, 170, STORM],
    [2190, 150, EMBER],
    [2985, 130, MOON],
    [3520, 260, MORNING],
]

/** The light at one place along the course. */
export function moodAt(x: number, out: Here, which: readonly Part[]): void {
    let i = STRETCHES.length - 1
    while (i > 0 && (STRETCHES[i]?.[0] ?? 0) > x) {
        i -= 1
    }
    const [from, over, now] = STRETCHES[i] ?? [0, 1, SUNSET]
    const before = STRETCHES[i - 1]?.[2] ?? now
    const t = smooth(from, from + over, x)
    for (const part of which) {
        for (const k of [0, 1, 2] as const) {
            out[part][k] = before[part][k] + (now[part][k] - before[part][k]) * t
        }
    }
}
