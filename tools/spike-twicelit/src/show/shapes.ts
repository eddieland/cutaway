/** The plain shapes: what each thing of the list looks like until it has a picture. Flat, few, and lit from above. */
import { Pen } from './pen.ts'
import type { Paint, Pose } from './pen.ts'
import type { SpriteName } from './sprites.ts'

export interface Look {
    readonly anim: string
    readonly frame: number
    /** Seconds, for what sways by itself. */
    readonly s: number
}

type Shape = (pen: Pen, look: Look) => void

const STEP = [
    [-4, 3],
    [-1, 1],
    [3, -4],
    [1, -1],
] as const

function hero(pen: Pen, { anim, frame }: Look): void {
    const [a, b] = anim === 'run' ? (STEP[frame % 4] ?? [0, 0]) : anim === 'fall' ? [-3, 3] : [-2, 2]
    const lift = anim === 'run' ? frame % 2 : 0
    const up = anim === 'rise' ? 2 : 0
    // Legs, body with a darker back, a fringe of drips, eyes, wick.
    pen.box('iron', a - 1.5, -4, 3, 4 - (a > b ? lift : 0) - up)
    pen.box('iron', b - 1.5, -4, 3, 4 - (b > a ? lift : 0) - up)
    pen.poly('bone', [-6, -4 - lift, -6, -14, -4, -18, 4, -18, 6, -14, 6, -4 - lift])
    pen.poly('wax', [-3, -4 - lift, -4, -12, -2, -18, 4, -18, 6, -14, 6, -4 - lift])
    pen.box('wax', -6, -5 - lift, 3, 2).box('bone', 1, -5 - lift, 2, 2)
    if (anim === 'hurt') {
        pen.dot('pitch', 1, -12, 2, 1).dot('pitch', 5, -12, 2, 1)
    } else {
        pen.dot('pitch', 1, -12, 1, 3).dot('pitch', 4, -12, 1, 3)
    }
    pen.box('pitch', 0, -20, 1, 2)
    if (anim === 'strike') {
        const reach = [2, 12, 8][frame % 3] ?? 8
        const rise = [-16, -10, -5][frame % 3] ?? -8
        pen.poly('kiln3', [4, -9, 4, -7, 4 + reach, rise + 2, 4 + reach, rise])
        pen.round('pitch', 4 + reach, rise + 1, 2.4, 2.4)
    }
}

function cobble(pen: Pen, { anim, frame }: Look): void {
    const [a, b] = STEP[frame % 4] ?? [0, 0]
    if (anim === 'rush') {
        pen.round('stone', 0, -8, 8, 8).round('bone', -1, -10, 5, 4).box('iron', 1, -5, 5, 2).box('iron', -6, -8, 4, 2)
        return
    }
    const low = anim === 'warn' ? 2 : anim === 'rest' ? 1 : 0
    pen.box('iron', a * 0.7 - 5, -3, 4, 3).box('iron', b * 0.7 + 1, -3, 4, 3)
    pen.poly('stone', [-9, -3, -9, -9 + low, -6, -14 + low, 4, -15 + low, 8, -11 + low, 9, -3])
    pen.poly('bone', [-6, -11 + low, -4, -14 + low, 4, -15 + low, 7, -11 + low])
    pen.box('pitch', 1, -10 + low, 7, anim === 'rest' ? 2 : 5)
    pen.dot(
        'harm1',
        anim === 'warn' ? 6 : 5,
        -8 + low,
        anim === 'warn' ? 4 : 2,
        anim === 'rest' ? 1 : anim === 'warn' ? 4 : 3,
    )
}

function flitch(pen: Pen, { anim, frame }: Look): void {
    const flap = anim === 'fly' ? ([-7, -1, 5, 0][frame % 4] ?? 0) : anim === 'warn' ? -11 : 0
    if (anim === 'dive') {
        pen.poly('stone', [-14, -9, -2, -6, 2, 0, -8, 1]).poly('bone', [-13, -3, 0, -4, 6, 2, -3, 3])
    } else {
        pen.poly('stone', [-1, -3, -7, flap - 4, -13, flap, -5, 2]).poly('bone', [1, -3, 6, flap - 4, 13, flap, 5, 2])
    }
    pen.poly('bone', [-3, -5, 3, -6, 6, -1, 2, 4, -3, 3]).box('pitch', 1, -4, 4, 4)
    pen.dot('harm1', 3, -2, anim === 'fly' ? 2 : 3, 2)
}

function spoutling(pen: Pen, { anim, frame }: Look): void {
    const full = anim === 'warn' ? 3 : anim === 'spit' ? -2 : frame % 2
    const top = anim === 'spit' ? -23 : -18
    pen.poly('kiln1', [-10, 0, -7, -3, 7, -3, 10, 0])
    pen.poly('kiln2', [-6 - full, -2, -8 - full, -9, -4, top + 3, 4, top + 3, 8 + full, -9, 6 + full, -2])
    pen.poly('kiln3', [0, -2, 1, -9, 0, top + 3, 4, top + 3, 8 + full, -9, 6 + full, -2])
    pen.box('kiln4', -6, top, 12, 3).box(anim === 'sit' ? 'pitch' : 'harm1', -4, top, 8, 1)
    pen.box('pitch', 1, -10, 6, 4).dot('harm1', 4, -8, 2, 2)
}

function douser(pen: Pen, { anim, frame }: Look): void {
    const low = anim === 'crouch' ? 9 : anim === 'stun' ? 6 : 0
    const step = anim === 'pace' ? (frame % 2) * 2 : 0
    const hang = anim === 'air' ? 4 : 0
    pen.box('pitch', -13, -5 + hang, 9, 5 - step).box('pitch', 4, -5 + hang, 9, 5 - (2 - step))
    pen.round('iron', 0, -45 + low, 6, 6).round('ink', 0, -45 + low, 3, 3)
    pen.poly('iron', [-20, -4, -13, -26 + low, -6, -40 + low, 6, -40 + low, 13, -26 + low, 20, -4])
    pen.poly('stone', [4, -4, 5, -26 + low, 2, -40 + low, 6, -40 + low, 13, -26 + low, 20, -4])
    pen.poly('bone', [13, -4, 10, -26 + low, 11, -28 + low, 13, -26 + low, 17, -4])
    pen.box('pitch', -21, -8, 42, 4).box('iron', -21, -8, 42, 1)
    pen.box('ink', -7, -26 + low, 18, anim === 'stun' ? 3 : 7)
    pen.dot('harm1', 5, -23 + low, anim === 'rush' || anim === 'crouch' ? 8 : 5, anim === 'stun' ? 1 : 5)
    if (anim !== 'stun') {
        pen.dot('harm0', 6, -23 + low, 2, 2)
    }
}

function lamp(pen: Pen): void {
    pen.box('iron', -22, -6, 44, 6).box('stone', -22, -6, 44, 1).box('pitch', -16, -12, 32, 6)
    pen.poly('sill1', [-14, -12, -14, -44, 14, -44, 14, -12]).poly('sill2', [-10, -12, -10, -44, -5, -44, -5, -12])
    for (const x of [-15, -1, 13]) {
        pen.box('iron', x, -46, 2, 34)
    }
    pen.poly('iron', [-18, -45, -8, -56, 8, -56, 18, -45]).poly('stone', [2, -45, 2, -56, 8, -56, 18, -45])
    pen.box('iron', -2, -62, 4, 6)
}

export const SHAPES: Readonly<Record<SpriteName, Shape>> = {
    hero,
    cobble,
    flitch,
    spoutling,
    douser,
    lamp,
    drop: (pen) => {
        pen.round('harm2', 0, 0, 5, 5).round('harm1', 0, 0, 4, 4).dot('harm0', 1, -1, 2, 2)
    },
    sconce: (pen) => {
        pen.box('iron', -6, -2, 12, 2).box('iron', -1, -14, 3, 13).box('stone', 1, -14, 1, 12)
        pen.box('iron', -6, -16, 13, 2)
            .box('stone', -6, -16, 13, 1)
            .box('wax', -2, -21, 5, 5)
            .box('bone', -2, -21, 1, 5)
    },
    bead: (pen, { s }) => {
        const bob = Math.round(Math.sin(s * 3) * 1.5)
        pen.round('light3', 0, -6 + bob, 5, 6)
            .round('light2', 0, -7 + bob, 4, 4)
            .dot('light0', -1, -9 + bob, 2, 2)
    },
    power: (pen, { s }) => {
        const sway = Math.sin(s * 5)
        pen.box('iron', -10, -3, 20, 3).box('stone', -7, -7, 14, 4).box('bone', -7, -7, 14, 1)
        pen.poly('light3', [-6, -8, -5, -15, sway * 2, -27, 5, -15, 6, -8])
        pen.poly('light2', [-4, -8, -3, -14, sway * 1.5, -22, 3, -14, 4, -8]).round('light0', 0, -11, 2, 3)
    },
    lever: (pen, { frame }) => {
        const way = frame === 0 ? -5 : 5
        pen.poly('stone', [-1, -3, way - 1, -13, way + 1, -13, 2, -3]).round('light3', way, -13, 2.4, 2.4)
        pen.box('iron', -6, -4, 12, 4).box('stone', -6, -4, 12, 1)
    },
}

export function drawShape(paint: Paint, name: SpriteName, look: Look, pose: Pose): void {
    SHAPES[name](new Pen(paint, pose), look)
}
