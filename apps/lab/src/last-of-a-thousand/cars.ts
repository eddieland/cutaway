import type { Scene } from 'three'

import { east, grade, heading, height, north } from './course.ts'
import { Effects } from './effects.ts'
import { Batch, BODY, FLAME, LIGHT, Paint } from './paint.ts'
import type { Point } from './paint.ts'
import { freeTravelS } from './race.ts'
import type { Car, Race } from './race.ts'

const INK = 0x141122
const RUBBER = 0x211c30
const CREAM = 0xfff3da
const colors = [
    0xffc131, 0x41e2e7, 0xfff2de, 0xf93668, 0x5f85ff, 0xff612f, 0x76fca8, 0xebeaff, 0xdf55d5, 0x5481ff, 0xffbe24,
    0x42d7b5, 0xfd3c43,
]

function far(fin: boolean): Paint {
    const roof = fin ? 1.205 : 1.295
    const art = new Paint()
    art.quad(0xbdb2cd, [-1, 0.25, 2.12], [1, 0.25, 2.12], [1, 0.824, 2.12], [-1, 0.824, 2.12], BODY)
    art.quad(0xffedd9, [-1, 0.824, 2.12], [1, 0.824, 2.12], [1, 0.824, -2], [-1, 0.824, -2], BODY)
    art.quad(0x362344, [-0.82, 0.82, 1.42], [0.82, 0.82, 1.42], [0.67, roof, 0.44], [-0.67, roof, 0.44])
    art.quad(0xfff3cd, [-0.67, roof, 0.44], [0.67, roof, 0.44], [0.67, roof, -0.5], [-0.67, roof, -0.5], BODY)
    for (const d of [-1, 1]) {
        art.quad(0xac8fa2, [d, 0.1, 2.12], [d, 0.824, 2.12], [d, 0.824, -2], [d, 0.1, -2], BODY)
        art.quad(
            0x23192e,
            [0.82 * d, 0.82, 1.42],
            [0.67 * d, roof, 0.44],
            [0.67 * d, roof, -0.5],
            [0.82 * d, 0.82, -1.1],
        )
    }
    art.quad(INK, [-1, 0, 2.13], [1, 0, 2.13], [1, 0.5, 2.13], [-1, 0.5, 2.13])
    for (const x of [-0.65, 0.65]) {
        art.quad(
            0xf3112c,
            [x - 0.32, 0.55, 2.18],
            [x + 0.32, 0.55, 2.18],
            [x + 0.32, 0.86, 2.18],
            [x - 0.32, 0.86, 2.18],
            LIGHT,
        )
    }
    if (fin) {
        art.quad(INK, [-1.04, 1.03, 2.1], [1.04, 1.03, 2.1], [1.04, 1.1, 2.1], [-1.04, 1.1, 2.1])
    }
    return art
}

function wheel(a: Paint, side: number, z: number, steps: number): void {
    const rim = (x: number, r: number, i: number): Point => [
        side * x,
        0.355 + r * Math.cos((i * Math.PI * 2) / steps),
        z + r * Math.sin((i * Math.PI * 2) / steps),
    ]
    for (let j = 0; j < steps; j++) {
        a.quad(
            j < 3 || j > 11 ? 0x342c3b : INK,
            rim(0.705, 0.35, j),
            rim(1.018, 0.35, j),
            rim(1.018, 0.35, j + 1),
            rim(0.705, 0.35, j + 1),
        )
        a.quad(0x100e1a, rim(1.02, 0.35, j), rim(1.02, 0.25, j), rim(1.02, 0.25, j + 1), rim(1.02, 0.35, j + 1))
        a.quad(0xc88a6d, rim(1.02, 0.25, j), rim(1.02, 0.225, j), rim(1.02, 0.225, j + 1), rim(1.02, 0.25, j + 1))
        a.tri(j % 2 ? 0x453d4c : RUBBER, rim(1.02, 0.225, j), rim(1.02, 0, 0), rim(1.02, 0.225, j + 1))
    }
}
const digitPoint = (u: number, v: number): Point => [u + (v - 0.57) * 0.19, v, 2.182]

function number(a: Paint): void {
    function bar(x: number, y: number, w: number, h: number): void {
        a.quad(CREAM, digitPoint(x, y), digitPoint(x + w, y), digitPoint(x + w, y + h), digitPoint(x, y + h))
    }
    bar(-0.172, 0.529, 0.028, 0.115)
    bar(-0.19, 0.615, 0.027, 0.022)
    for (const x of [-0.121, -0.017, 0.087]) {
        bar(x, 0.529, 0.084, 0.022)
        bar(x, 0.622, 0.084, 0.022)
        bar(x, 0.549, 0.027, 0.078)
        bar(x + 0.057, 0.549, 0.027, 0.078)
    }
}

function coupe(hero: boolean, fin: boolean, detailed = true): Paint {
    const a = new Paint()
    // Successive cross sections, nose to tail. The change of width gives the hips their flare.
    const roof = fin ? 1.205 : 1.295
    type Section = [number, number, number, number, number, number]
    const profile: Section[] = [
        [-2.16, 0.89, 0.46, 0.52, 0.69, 0.53],
        [-1.78, 1, 0.64, 0.72, 0.71, 0.69],
        [-0.94, 1, 0.73, 0.81, 0.78, 0.78],
        [-0.27, 0.948, 0.735, 0.83, 0.68, roof],
        [0.49, 0.966, 0.726, 0.85, 0.68, roof + 0.013],
        [1.4, 1.036, 0.74, 0.88, 0.632, 0.93],
        [1.94, 1.014, 0.73, 0.843, 0.68, 0.84],
        [2.12, 0.93, 0.68, 0.77, 0.715, 0.77],
    ]
    a.box(0, 0.275, 0, 1.78, 0.31, 4.24, INK, RUBBER)
    for (const side of [-1, 1]) {
        for (let i = 1; i < profile.length; i++) {
            const back = profile[i]
            const front = profile[i - 1]
            if (!front || !back) {
                continue
            }
            const section = ([z, w, b, h, c, t]: Section): Point[] => [
                [side * (w - 0.065), 0.27, z],
                [side * w, b, z],
                [side * (w - 0.086), h, z],
                [side * c, h - 0.014, z],
                [side * (c - 0.056), t, z],
                [0, t + 0.012, z],
            ]
            const u = section(back)
            const v = section(front)
            const panel = (j: number, col: number, kind = BODY): void => {
                const p = u[j]
                const q = v[j]
                const r = v[j + 1]
                const s = u[j + 1]
                if (p && q && r && s) {
                    a.quad(col, p, q, r, s, kind)
                }
            }
            panel(0, side === 1 ? 0xccb3b7 : 0x864e82)
            panel(1, side === 1 ? 0xffebce : 0xdcadb6)
            panel(2, 0xffffed)
            if (i === 3 || i === 4 || i === 5) {
                panel(3, side === 1 ? 0x503b54 : 0x211a34, 0)
            } else {
                panel(3, 0xefced7)
            }
            if (i === 5 || i === 3) {
                panel(4, i === 5 ? 0x30233e : 0x855267, 0)
            } else {
                panel(4, 0xfff1db)
            }
        }
        a.box(0.947 * side, 0.22, 0, 0.12, 0.099, 3.84, 0x341c32, 0xc7887a, BODY)
        a.box(1.031 * side, 0.814, -0.6, 0.194, 0.08, 0.18, INK, 0xffdc9e)
        for (const z of [-1.355, 1.41]) {
            if (detailed) {
                wheel(a, side, z, hero ? 14 : 8)
            } else {
                const x = side * 1.01
                a.quad(INK, [x, 0.04, z - 0.29], [x, 0.04, z + 0.29], [x, 0.62, z + 0.29], [x, 0.62, z - 0.29])
            }
        }
        if (!detailed) {
            const l = 0.34 * side
            const r = 0.93 * side
            a.quad(0xff1736, [l, 0.53, 2.18], [r, 0.53, 2.18], [r, 0.68, 2.18], [l, 0.68, 2.18], LIGHT)
            continue
        }
        // Recessed tail, light blades and hot filaments.
        a.box(0.62 * side, 0.571, 2.14, 0.634, 0.177, 0.05, INK)
        for (const y of [0.557, 0.62]) {
            const bar = (x: number, h: number): Point => [side * x, y + h, 2.192]
            a.quad(0xff122d, bar(0.357, 0), bar(0.86, 0), bar(0.894, 0.042), bar(0.395, 0.042), LIGHT)
            a.quad(0xff8a64, bar(0.398, 0.024), bar(0.856, 0.024), bar(0.87, 0.035), bar(0.403, 0.035), LIGHT)
        }
        a.box(0.974 * side, 0.484, 1.94, 0.092, 0.42, 0.246, 0xb35168, 0xffbe97, BODY)
        a.box(0.76 * side, 0.427, 2.119, 0.425, 0.089, 0.13, 0x953d63, 0xee7171, BODY)
        a.box(0.785 * side, 0.296, 2.08, 0.454, 0.104, 0.24, INK)
        if (fin) {
            a.box(0.48 * side, 0.908, 1.812, 0.035, 0.334, 0.204, INK)
            a.box(1.037 * side, 1.076, 1.935, 0.034, 0.158, 0.47, INK, 0xffdaac)
        }
        if (hero) {
            a.box(side * 0.32, 0.279, 2.136, 0.255, 0.097, 0.143, 0x948394, 0xffc278)
            a.box(side * 0.32, 0.279, 2.212, 0.215, 0.069, 0.014, 0x0b0816)
            a.box(side * 0.91, 0.736, 1.11, 0.043, 0.027, 1.125, 0xffd997)
            for (let i = 0; i < 4; i++) {
                const x = 0.495 + 0.053 * i
                a.quad(
                    0x60516a,
                    [side * x, 0.228, 2.19],
                    [side * (x + 0.017), 0.228, 2.19],
                    [side * (x + 0.017), 0.346, 2.19],
                    [side * x, 0.346, 2.19],
                )
            }
        }
    }
    a.box(0, 0.543, 2.087, 1.87, 0.33, 0.14, 0xab6588, 0xeea3ac, BODY)
    a.box(0, 0.566, 2.15, 1.845, 0.205, 0.033, INK)
    a.box(0, 0.44, 2.165, 1.76, 0.056, 0.028, 0xe99d9b, 0xffc485, BODY)
    a.box(0, 0.725, 2.122, 1.907, 0.09, 0.105, 0xbe677a, 0xffb4a9, BODY)
    a.box(0, 0.154, 2.1, 1.705, 0.076, 0.26, INK, 0x443545)
    a.box(0, 0.367, -2.132, 1.82, 0.226, 0.08, 0xbf8a95, 0xffd69d, BODY)
    if (fin) {
        a.box(0, 1.064, 1.94, 2.09, 0.052, 0.348, INK, 0x47334a)
        a.box(0, 1.095, 2.103, 2.065, 0.025, 0.041, 0xfb743c, 0xffc276, BODY)
    }
    if (fin && !hero) {
        a.quad(
            INK,
            [-0.2, roof + 0.022, -0.25],
            [0.2, roof + 0.022, -0.25],
            [0.2, roof + 0.04, 0.48],
            [-0.2, roof + 0.04, 0.48],
        )
        a.quad(INK, [-0.2, 0.96, 1.4], [0.2, 0.96, 1.4], [0.2, 0.86, 1.94], [-0.2, 0.86, 1.94])
    }
    if (hero) {
        for (const side of [-1, 1]) {
            a.box(side * 0.824, 0.173, 1.52, 0.316, 0.321, 0.35, 0x0d0b16)
            for (let i = 0; i < 3; i++) {
                const z = 1.5 + i * 0.126
                const y = 0.88 - (z - 1.4) * 0.068
                a.quad(
                    0x702535,
                    [side * 0.714, y, z],
                    [side * 0.917, y, z],
                    [side * 0.893, y - 0.003, z + 0.044],
                    [side * 0.71, y - 0.003, z + 0.044],
                )
            }
        }
        number(a)
        for (let i = 0; i < 7; i++) {
            const x = (i - 3) * 0.143
            a.box(x, 0.147, 2.17, 0.018, 0.125, 0.18, RUBBER, 0x775160)
        }
        for (let i = 0; i < 6; i++) {
            const z = 0.55 + i * 0.151
            const y = roof + 0.045 - (z - 0.5) * 0.31
            const w = 0.61 - (0.05 * i) / 6
            a.quad(
                i === 0 ? 0x98616a : 0x70556a,
                [-w, y, z],
                [w, y, z],
                [w, y - 0.019, z + 0.095],
                [-w, y - 0.019, z + 0.095],
            )
            a.box(0, y - 0.032, z + 0.095, 2 * w, 0.028, 0.024, INK)
        }
        for (const [x, w] of [
            [-0.52, 0.176],
            [-0.301, 0.046],
        ] as const) {
            a.quad(
                CREAM,
                [x, roof + 0.022, -0.25],
                [x + w, roof + 0.022, -0.25],
                [x + w, roof + 0.036, 0.487],
                [x, roof + 0.036, 0.487],
            )
            a.quad(CREAM, [x, 0.96, 1.4], [x + w, 0.96, 1.4], [x + w, 0.86, 1.94], [x, 0.86, 1.94])
            a.quad(CREAM, [x, 1.091, 1.77], [x + w, 1.091, 1.77], [x + w, 1.091, 2.1], [x, 1.091, 2.1])
            a.box(x + w / 2, 1.065, 2.117, w, 0.058, 0.013, CREAM)
        }
    }
    return a
}

function plume(): Paint {
    const art = new Paint()
    for (const side of [-1, 1]) {
        const x = side * 0.32
        art.tri(0x54ecff, [x - 0.159, 0.29, 2.232], [x + 0.159, 0.29, 2.232], [x, 0.235, 3.18], FLAME)
        art.tri(0xeafffe, [x - 0.084, 0.32, 2.234], [x + 0.084, 0.32, 2.234], [x, 0.288, 2.93], FLAME)
    }
    return art
}

export class Garage {
    private readonly effects: Effects
    private readonly hero: Batch
    private readonly tail: Batch
    private readonly sport: Batch
    private readonly touring: Batch
    private readonly midWing: Batch
    private readonly middle: Batch
    private readonly distant: Batch
    private readonly distantWing: Batch
    private readonly shade: Batch

    constructor(scene: Scene) {
        this.effects = new Effects(scene)
        this.hero = new Batch(scene, 'polecat', coupe(true, true), 1)
        this.tail = new Batch(scene, 'jets', plume(), 1)
        this.sport = new Batch(scene, 'wing', coupe(false, true), 80)
        this.touring = new Batch(scene, 'coupe', coupe(false, false), 80)
        this.midWing = new Batch(scene, 'mid-wing', coupe(false, true, false), 80)
        this.middle = new Batch(scene, 'midfield', coupe(false, false, false), 80)
        this.distant = new Batch(scene, 'pack', far(false), 999)
        this.distantWing = new Batch(scene, 'pack-wing', far(true), 333)
        const a = new Paint()
        a.quad(0x120b25, [-0.95, 0.012, -1], [1, 0.012, -1], [-0.99, 0.012, 6.15], [-3.13, 0.012, 5.78])
        a.quad(0x0c061c, [-1, 0.026, -1.87], [1, 0.026, -1.87], [1, 0.026, 2.31], [-1, 0.026, 2.31])
        this.shade = new Batch(scene, 'long-shadows', a, 400, 0.57)
    }

    private model(id: number, ds: number): Batch {
        if (id === 0) {
            return this.hero
        }
        if (ds > 56) {
            return id % 3 ? this.distant : this.distantWing
        }
        if (ds > 16) {
            return id % 3 ? this.middle : this.midWing
        }
        return id % 3 ? this.touring : this.sport
    }

    private place(car: Car, ds: number, race: Race, lead: number): void {
        const { id } = car
        const p = race.player
        const free = freeTravelS(p, car, lead)
        const s = car.s + car.speed * free + p.speed * (lead - free)
        const x = car.x + car.side * free + p.side * (lead - free)
        const a = heading(s)
        const hill = grade(s)
        const slope = hill * Math.cos(car.yaw)
        const yaw = a + car.yaw
        const px = east(s) + x * Math.cos(a)
        const pz = north(s) + x * Math.sin(a)
        const py = height(s) + 0.028
        const color = id === 0 ? 0xff6225 : (colors[(id * 7) % colors.length] ?? CREAM)
        const art = this.model(id, ds)
        const roll = (id === 0 ? -car.yaw * 0.1 : 0) - hill * Math.sin(car.yaw)
        art.put(px, py, pz, yaw, slope, color, 1, car.braking ? 1 : 0, roll)
        if (ds < 330) {
            this.effects.car(car, ds, race, px, py, pz, yaw, slope)
        }
        if (ds < 220) {
            this.shade.put(px, py, pz, yaw, slope, 0xffffff, 1, 0, -hill * Math.sin(car.yaw))
        }
        if (id === 0 && race.boost > 0) {
            const power = Math.min(1, race.boost * 4) * (0.89 + 0.1 * Math.sin(race.timeS * 127))
            this.tail.put(px, py, pz, yaw, slope, 0xffffff, 1, power)
        }
    }

    draw(race: Race, lead: number): void {
        this.place(race.player, 0, race, lead)
        for (const rival of race.cars) {
            const ds = rival.s - race.player.s
            if (ds > 740) {
                break
            }
            if (ds < -9 || (ds < -3.9 && Math.abs(rival.x - race.player.x) < 1.8)) {
                continue
            }
            this.place(rival, ds, race, lead)
        }
        this.hero.draw()
        this.sport.draw()
        this.touring.draw()
        this.midWing.draw()
        this.middle.draw()
        this.distant.draw()
        this.distantWing.draw()
        this.shade.draw()
        this.tail.draw()
        this.effects.draw()
    }
}
