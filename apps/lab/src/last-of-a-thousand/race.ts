import { createRng } from '@cutaway/core'

import { bend } from './course.ts'

/** Both cars and their rank live on the same strip, in meters. Positive x and yaw turn right. */
export interface Car {
    id: number
    s: number
    x: number
    yaw: number
    speed: number
    braking: boolean
}

interface Rival extends Car {
    skill: number
    pace: number
    line: number
    phase: number
    side: number
    spinAt: number
    spin: number
}

const HZ = 60
const WIDTH_M = 2.04
const LENGTH_M = 4.4
const LIMIT_M = 9.5

function clamp(x: number, limit = 1): number {
    return Math.min(limit, Math.max(-limit, x))
}

function grid(seed: number): Rival[] {
    const rng = createRng(seed)
    const cars: Rival[] = []
    // Two clear rows first, then a wake on the center line. The first choice is which way to peel off.
    const slots = [-5.7, -1.9, 1.9, 5.7]
    const start = [-3.1, 3.1, -5.4, 5.4, 0, -5.3, 5.3]
    let rowM = 10
    while (cars.length < 999) {
        const row = cars.length
        const count = row < 4 ? 2 : row === 4 ? 3 : rng.chance(0.21) ? 4 : rng.chance(0.37) ? 2 : 3
        const first = rng.int(4)
        for (let j = 0; j < count && cars.length < 999; j++) {
            const id = cars.length + 1
            const skill = id / 999
            const line = start[id - 1] ?? slots[(first + j) % 4] ?? 0
            // Eight-car groups up front share almost the same pace, leaving short runs of clean air.
            const squad = Math.round(id / 8) / 125
            const pace = 30 + 22 * squad + 3 * squad ** 8 + rng.range(-2, 2) * (1 - skill) ** 3
            cars.push({
                id,
                skill,
                line,
                pace,
                phase: rng.range(0, 100),
                spinAt: rng.chance(0.8 * (1 - skill) ** 3) ? rng.range(1, 14) : Infinity,
                spin: 0,
                side: 0,
                s: rowM + j * (id < 5 ? 3 : 1.1) + rng.range(-0.45, 0.45),
                x: id < 8 ? line : line + rng.range(-0.23, 0.23),
                speed: pace,
                yaw: 0,
                braking: Math.abs(bend(rowM + 42)) > 0.003,
            })
        }
        rowM += rng.range(9, 11) - 2 * (cars.length / 999)
    }
    return cars
}

/**
 * Six staggered cohorts read the road at 10 Hz. From a distance just aim for a line and follow the
 * next car. Close up, give the back markers bad judgment, late corrections and the occasional spin.
 */
function think(cars: Rival[], i: number, c: Rival, timeS: number, near: boolean, p: Car): void {
    const nerves = 1 - c.skill
    const turn = clamp(bend(c.s + 18 + nerves * 42) * 190)
    const sharp = Math.max(0, Math.abs(turn) - 0.34)
    const nervous = nerves * nerves
    const sway = near && c.id > 7 ? Math.sin(timeS * 2.9 + c.phase) + 0.6 * Math.sin(timeS * 5 + c.phase * 2) : 0
    // At the front the cars tuck in shoulder to shoulder and cut into each apex together.
    const line = c.line * (1 - 0.29 * c.skill) + turn * (0.64 + c.skill * 2.1)
    let aim = line + nervous * sway * 1.55
    // If the approaching driver has already picked a side, give them part of a lane.
    if (near && c.s > p.s - 3 && c.s < p.s + 20 && p.speed > c.speed + 13) {
        const dx = c.x - p.x
        if (Math.abs(dx) > 1 && Math.abs(dx) < 2.2) {
            aim = c.x + Math.sign(dx) * (2.25 - Math.abs(dx))
        }
    }
    let wanted = c.pace - sharp * (9 + 10 * nerves)
    if (timeS >= c.spinAt) {
        if (near && c.id > 7) {
            c.spin = 1
        }
        c.spinAt = timeS + 11 + (c.phase % 6)
    }
    if (c.spin > 0) {
        wanted *= 0.38
    }
    for (let j = i + 1; j < cars.length; j++) {
        const ahead = cars[j]
        if (!ahead || ahead.s - c.s > 13) {
            break
        }
        if (Math.abs(c.x - ahead.x) < WIDTH_M) {
            const room = ahead.s - c.s - 5.6 - nervous * 2
            wanted = Math.min(wanted, ahead.speed + room * 1.8)
        }
    }
    c.braking = wanted < c.speed - 0.75 || sharp > 0.34 || c.spin > 0
    c.speed = Math.max(12, c.speed + Math.max(-2, Math.min(0.94, wanted - c.speed)))
    c.side += 0.5 * (clamp((aim - c.x) * 2.2, 4.4) - c.side)
    if (c.spin === 0) {
        c.yaw = c.side / c.speed
    }
}

// Approximate spinning bodies by exchanging their width and length at a quarter turn.
function rotationM(c: Rival): number {
    return c.spin > 0 ? Math.abs(Math.sin(c.yaw)) * (LENGTH_M - WIDTH_M) * 0.5 : 0
}

function separate(a: Rival, b: Rival): void {
    const dx = a.x - b.x
    const extra = rotationM(a) + rotationM(b)
    const overlap = WIDTH_M + extra - Math.abs(dx)
    const length = LENGTH_M - extra
    if (overlap <= 0 || b.s - a.s >= length) {
        return
    }
    if (length - (b.s - a.s) < overlap) {
        a.speed = Math.min(a.speed, b.speed)
        a.s = b.s - length
    } else {
        const push = (dx < 0 ? -1 : 1) * overlap * 0.5
        a.x += push
        b.x -= push
        a.side += push * 3
        b.side -= push * 3
    }
}

export class Race {
    readonly player: Car = { id: 0, s: 0, x: 0, yaw: 0, speed: 40, braking: false }
    /** In increasing order along the road, so gaps and place are cheap to find. */
    readonly cars: Rival[]
    place = 1000
    timeS = 0
    draft = 0
    boost = 0
    slip = 0
    hit = 0
    #tick = 0
    #side = 0
    #target = 0

    constructor(seed: number) {
        this.cars = grid(seed)
    }

    /** Auto throttle and a little steering assist. Uncorrected, a fast car still runs wide. */
    #handle(steer: number, brake: number): void {
        const p = this.player
        const turn = bend(p.s)
        const grass = Math.max(0, clamp((Math.abs(p.x) - 7.2) * 1.3))
        const load = turn * p.speed ** 2
        const drift = load * 0.115
        const pull = steer * Math.min(11.2, 4.5 + 0.13 * p.speed)
        const recovery = Math.max(0, clamp((Math.abs(p.x) - 6) * 0.8)) * Math.sign(p.x) * 3.6
        this.#side += (pull - drift - recovery - this.#side) * (0.108 - grass * 0.05)
        p.x = clamp(p.x + this.#side / HZ, LIMIT_M)
        const skid = Math.max(0, (Math.abs(load) - 19) / 21) + 0.07 * Math.abs(pull - this.#side)
        this.slip += (Math.min(1, skid) - this.slip) * 0.19
        p.yaw += (pull * 0.017 + this.#side * 0.005 - p.yaw) * 0.16
        p.braking = brake > 0.1
        const inside = clamp(turn * p.x * 28)
        const top = 76 + 8 * inside + 18 * this.boost - 52 * grass
        const power = clamp((top - p.speed) * 0.1) * (8 + 22 * this.boost + 18 * grass)
        p.speed = Math.max(12, p.speed + (power - 28 * brake - 3 * this.slip) / HZ)
        // The inside is physically shorter by turn * x, steering across the road costs a little distance.
        p.s += Math.sqrt(Math.max(0, p.speed ** 2 - this.#side ** 2)) / (HZ * (1 - turn * p.x))
    }

    #contact(c: Rival, dx: number, ds: number, overlap: number, length: number): void {
        const p = this.player
        const side = dx > 0 ? 1 : -1
        if (ds > 0 && length - ds < overlap && overlap > 0.56 + 0.31 * this.boost) {
            const closing = Math.max(0, p.speed - c.speed)
            p.s = c.s - length
            p.speed -= closing * 0.52
            c.speed += closing * 0.46
            this.#side += side * Math.min(5.8, closing * 0.43)
            c.side -= side * Math.min(8, closing * 0.65)
            this.hit = Math.max(this.hit, Math.min(1, closing * 0.07))
            this.boost = 0
            this.draft = 0
        } else if (ds < 0 && length + ds < overlap) {
            c.s = p.s - length
            c.speed = p.speed
            c.side -= side * 3
        } else {
            const shove = Math.max(overlap * 10, (c.side - this.#side) * side)
            c.x -= side * overlap * 0.6
            p.x = clamp(p.x + side * overlap * 0.4, LIMIT_M)
            c.side -= side * shove * 0.5
            this.#side += side * shove * 0.85
            p.speed = Math.max(12, p.speed - shove * 0.09)
            this.hit = Math.max(this.hit, Math.min(0.7, shove * 0.1))
        }
    }

    #traffic(): void {
        const { cars, player: p } = this
        for (let i = cars.length - 1; i >= 0; i--) {
            const c = cars[i]
            if (!c) {
                continue
            }
            const gap = c.s - p.s
            const near = gap > -35 && gap < 240
            if ((this.#tick + c.id) % 6 === 0) {
                think(cars, i, c, this.timeS, near, p)
            }
            c.s += c.speed / HZ
            c.x = clamp(c.x + c.side / HZ, 8.2)
            if (c.spin > 0) {
                c.spin = Math.max(0, c.spin - 0.72 / HZ)
                c.yaw = (c.id % 2 ? 1 : -1) * c.spin * 2 * Math.PI
            }
            if (near) {
                for (let j = i + 1; j < cars.length; j++) {
                    const ahead = cars[j]
                    if (!ahead || ahead.s - c.s >= LENGTH_M) {
                        break
                    }
                    separate(c, ahead)
                }
            }
        }
    }

    // Follow one particular car, so pulling out of its wake pays off even in dense traffic.
    #wake(): void {
        const { player: p, cars } = this
        let tow = 0
        let held = false
        for (let i = Math.max(0, cars.length - this.place - 8); i < cars.length; i++) {
            const c = cars[i]
            if (!c || c.s - p.s > 34) {
                break
            }
            const ds = c.s - p.s
            const dx = p.x - c.x
            const extra = rotationM(c)
            const overlap = WIDTH_M + extra - Math.abs(dx)
            if (Math.abs(ds) < LENGTH_M - extra && overlap > 0) {
                this.#contact(c, dx, ds, overlap, LENGTH_M - extra)
            } else if (ds > 0 && Math.abs(dx) < 1.32) {
                tow ||= c.id
                held ||= this.#target === c.id
            }
        }
        const clear = this.hit < 0.25 && !p.braking && Math.abs(p.x) < 7.2
        if (!held && this.draft > 0.34 && clear && Math.abs(this.#side) > 1.9) {
            this.boost = Math.max(this.boost, 0.44 + 0.56 * this.draft)
            p.speed += Math.max(0, Math.min(88 - p.speed, 13 * this.boost))
            this.draft = 0
        } else if (tow && clear) {
            if (!held) {
                this.#target = tow
            }
            this.draft = Math.min(1, this.draft + 1.85 / HZ)
        } else {
            this.draft = Math.max(0, this.draft - 2 / HZ)
        }
    }

    /** Insertion sort is linear in the size of the field plus actual passes this tick. */
    #rank(): void {
        const { cars } = this
        let place = 1
        for (let i = 0; i < cars.length; i++) {
            const car = cars[i]
            if (!car) {
                continue
            }
            if (car.s >= this.player.s) {
                place++
            }
            let j = i
            while (j > 0) {
                const prev = cars[j - 1]
                if (!prev || prev.s <= car.s) {
                    break
                }
                cars[j] = prev
                j--
            }
            cars[j] = car
        }
        this.place = place
    }

    /** One 60 Hz tick. Steering in [-1,1], braking in [0,1]. */
    step(steer: number, brake: number): void {
        if (this.timeS >= 180) {
            return
        }
        this.#tick++
        this.timeS = this.#tick / HZ
        this.hit = Math.max(0, this.hit - 4 / HZ)
        this.boost = Math.max(0, this.boost - 0.7 / HZ)
        this.#handle(clamp(steer), Math.max(0, clamp(brake)))
        this.#traffic()
        this.#wake()
        this.#rank()
    }
}
