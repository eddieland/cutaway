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
    side: number
}

interface Rival extends Car {
    skill: number
    pace: number
    line: number
    phase: number
    aim: number
    spinStart: number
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
                aim: 0,
                spinStart: 0,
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
    const weight = Math.min(1, Math.max(0, (240 - (c.s - p.s)) / 80))
    let aim = line + nervous * sway * 1.55 * weight
    // If the approaching driver has already picked a side, give them part of a lane.
    if (near && c.s > p.s - 3 && c.s < p.s + 27 && p.speed > c.speed + 13) {
        const dx = c.x - p.x
        if (Math.abs(dx) > 0.9 && Math.abs(dx) < 2.5) {
            aim = c.x + Math.sign(dx) * (2.76 - Math.abs(dx))
        }
    }
    let wanted = c.pace - sharp * (9 + 10 * nerves)
    if (timeS >= c.spinAt) {
        if (near && c.id > 7) {
            c.spinStart = c.yaw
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
    c.aim = clamp((aim - c.x) * 2.2, 4.4)
}

// Approximate spinning bodies by exchanging their width and length at a quarter turn.
function rotationM(c: Rival): number {
    return c.spin > 0 ? Math.abs(Math.sin(c.yaw)) * (LENGTH_M - WIDTH_M) * 0.5 : 0
}

function separate(a: Rival, b: Rival): boolean {
    const dx = a.x - b.x
    const extra = rotationM(a) + rotationM(b)
    const overlap = WIDTH_M + extra - Math.abs(dx)
    const length = LENGTH_M - extra
    if (overlap < 0.001 || b.s - a.s >= length - 0.001) {
        return false
    }
    if (length - (b.s - a.s) < overlap) {
        a.speed = Math.min(a.speed, b.speed)
        a.s = b.s - length
    } else {
        const push = (dx < 0 ? -1 : 1) * Math.min(0.075, overlap * 0.5)
        a.x += push
        b.x -= push
        a.side += push * 3
        b.side -= push * 3
    }
    return true
}

// Project both angled bodies onto the road axes for the contacts the player can feel.
// Between rivals the less expensive quarter-turn approximation is sufficient.
function spanM(p: Car, c: Car, across: boolean): number {
    const aligned = Math.abs(Math.cos(c.yaw)) + Math.cos(p.yaw)
    const turned = Math.abs(Math.sin(c.yaw)) + Math.abs(Math.sin(p.yaw))
    const width = across ? WIDTH_M : LENGTH_M
    const depth = across ? LENGTH_M : WIDTH_M
    return (width * aligned + depth * turned) * 0.5
}

function timeToEdge(distance: number, closing: number, extent: number): number {
    if (Math.abs(distance) < extent) {
        return 0
    }
    if (distance * closing <= 0) {
        return Infinity
    }
    return (Math.abs(distance) - extent) / Math.abs(closing)
}

/** Stop relative motion at first contact between ticks. The chase camera keeps travelling. */
export function freeTravelS(p: Car, c: Car, lead: number): number {
    const ds = c.s - p.s
    const dx = c.x - p.x
    if (lead <= 0 || c === p || Math.abs(ds) > 7 || Math.abs(dx) > 6) {
        return lead
    }
    const nose = timeToEdge(ds, p.speed - c.speed, spanM(p, c, false))
    const side = timeToEdge(dx, p.side - c.side, spanM(p, c, true))
    return Math.min(lead, Math.max(nose, side))
}

function clearPlayer(car: Rival, p: Car): boolean {
    const ds = car.s - p.s
    const length = spanM(p, car, false)
    const overlap = spanM(p, car, true) - Math.abs(car.x - p.x)
    if (overlap < 0.001 || Math.abs(ds) >= length - 0.001) {
        return false
    }
    if (length - Math.abs(ds) >= overlap) {
        const direction = car.x < p.x ? -1 : 1
        car.x += direction * Math.min(overlap, 0.08)
    } else if (ds > 0) {
        p.s = car.s - length
    } else {
        car.s = p.s - length
    }
    return true
}

export class Race {
    readonly player: Car = { id: 0, s: 0, x: 0, yaw: 0, speed: 40, braking: false, side: 0 }
    /** In increasing order along the road, so gaps and place are cheap to find. */
    readonly cars: Rival[]
    place = 1000
    timeS = 0
    draft = 0
    boost = 0
    slip = 0
    hit = 0
    #tick = 0
    #surge = 0
    #impact = 0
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
        const response = steer === 0 ? 0.23 : steer * p.side < 0 ? 0.19 : 0.12
        p.side += (pull - drift - recovery - p.side) * (response - grass * 0.04)
        p.x = clamp(p.x + p.side / HZ, LIMIT_M)
        if (Math.abs(p.x) === LIMIT_M) {
            p.side = 0
        }
        const skid = Math.max(0, (Math.abs(load) - 19) / 21) + 0.07 * Math.abs(pull - p.side)
        this.slip += (Math.min(1, skid) - this.slip) * 0.19
        p.yaw += (pull * 0.017 + p.side * 0.005 - p.yaw) * 0.16
        p.braking = brake > 0.1
        const inside = clamp(turn * p.x * 28)
        const top = 76 + 8 * inside + 18 * this.boost - 52 * grass
        const power = clamp((top - p.speed) * 0.1) * (8 + 22 * this.boost + 18 * grass)
        if (brake || grass) {
            this.#surge = 0
        }
        const surge = Math.min(1.25, this.#surge)
        const impact = Math.min(3.5, this.#impact)
        this.#surge -= surge
        this.#impact -= impact
        p.speed = Math.max(12, p.speed + (power - 28 * brake - 3 * this.slip) / HZ + surge - impact)
        // The inside is physically shorter by turn * x, steering across the road costs a little distance.
        p.s += Math.sqrt(Math.max(0, p.speed ** 2 - p.side ** 2)) / (HZ * (1 - turn * p.x))
    }

    #contact(c: Rival, dx: number, ds: number, overlap: number, length: number): void {
        const p = this.player
        const side = dx > 0 ? 1 : -1
        if (ds > 0 && overlap > 0.3 && length - ds < overlap + 0.95) {
            const closing = Math.max(0, p.speed - c.speed)
            p.s = Math.min(p.s, c.s - length)
            this.#surge = 0
            this.#impact = Math.max(this.#impact, closing * 0.41)
            c.speed += Math.min(7, closing * 0.46)
            p.side = clamp(p.side + side * Math.min(3.5, closing * 0.28), 10)
            c.side = clamp(c.side - side * Math.min(4, closing * 0.41), 7)
            this.hit = Math.max(this.hit, Math.min(1, closing * 0.07))
            this.boost = 0
            this.draft = 0
        } else if (ds < 0 && length + ds < overlap) {
            c.s = Math.max(c.s - 0.14, p.s - length)
            c.speed = Math.min(c.speed, p.speed)
            c.side = clamp(c.side - side * 2, 7)
        } else {
            const shove = Math.min(8, Math.max(overlap * 10, (c.side - p.side) * side))
            const shift = Math.min(overlap, 0.2)
            c.x -= side * shift * 0.6
            p.x = clamp(p.x + side * shift * 0.4, LIMIT_M)
            c.side = clamp(c.side - side * shove * 0.5, 7)
            p.side = clamp(p.side + side * shove * 0.65, 11.2)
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
            c.side += (c.aim - c.side) * 0.115
            c.x += c.side / HZ
            if (Math.abs(c.x) > 8.5) {
                c.side -= Math.sign(c.x) * 0.55
            }
            if (c.spin > 0) {
                c.spin = Math.max(0, c.spin - 0.72 / HZ)
                const t = c.spin * c.spin * (3 - 2 * c.spin)
                c.yaw = t * (c.spinStart + (c.id % 2 ? 1 : -1) * 2 * Math.PI)
            } else {
                c.yaw += clamp(c.side / c.speed - c.yaw, 0.23) * 0.18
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
            const length = Math.abs(ds) < 5 ? spanM(p, c, false) : 0
            const overlap = length > 0 ? spanM(p, c, true) - Math.abs(dx) : 0
            if (Math.abs(ds) < length && overlap > 0) {
                this.#contact(c, dx, ds, overlap, length)
            } else if (ds > 0 && Math.abs(dx) < 1.32) {
                tow ||= c.id
                held ||= this.#target === c.id
            }
        }
        const clear = this.hit < 0.25 && !p.braking && Math.abs(p.x) < 7.2
        if (!held && this.draft > 0.34 && clear && Math.abs(p.side) > 1.9) {
            this.boost = Math.max(this.boost, 0.44 + 0.56 * this.draft)
            this.#surge = Math.max(0, Math.min(88 - p.speed, 13 * this.boost))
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

    // A correction in a tight pack can squeeze the next pair. Relax those contacts locally.
    #settle(): void {
        const { cars, player: p } = this
        let first = Math.max(0, cars.length - this.place - 10)
        while ((cars[first]?.s ?? Infinity) < p.s - 11) {
            first++
        }
        let last = first
        while ((cars[last]?.s ?? Infinity) < p.s + 85) {
            last++
        }
        for (let pass = 0; pass < 6; pass++) {
            let moved = false
            for (let i = last - 1; i >= first; i--) {
                const car = cars[i]
                if (!car) {
                    continue
                }
                for (let j = i + 1; j < last; j++) {
                    const other = cars[j]
                    if (!other || other.s - car.s >= LENGTH_M + 2) {
                        break
                    }
                    moved = separate(car, other) || moved
                }
                if (Math.abs(car.s - p.s) < 5) {
                    moved = clearPlayer(car, p) || moved
                }
            }
            if (!moved) {
                break
            }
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
        this.#settle()
        this.#rank()
    }
}
