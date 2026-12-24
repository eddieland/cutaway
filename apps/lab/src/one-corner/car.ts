/**
 * The car: two axles, weight that moves, and tires that can only give so much. Everything the coach says rests on
 * this file, because the player, the better driver and every "what if" are stepped by the same `stepCar`.
 *
 *   - Braking moves weight to the front tires, so the nose dives and the car turns better with some brake left.
 *   - The weight arrives on a spring: let the brake go all at once and the nose bounces up, and the front lets go.
 *   - Each axle has one budget for speeding up, slowing down and turning together (the friction circle).
 */
import { gripAt, readAt, weightAt } from './corner.ts'
import type { Corner } from './corner.ts'

export const STEP_S = 1 / 240

const MASS = 860
const INERTIA = 1050
const TO_FRONT_M = 1.38
const TO_REAR_M = 1.22
export const WHEELBASE_M = TO_FRONT_M + TO_REAR_M
/** Height of the center of mass: what makes weight move at all. */
const TALL_M = 0.46
const GRIP = 1.22
/** How much grip an axle loses, per part, when it carries more than its share. */
const LOAD_FADE = 0.14
const REAR_GRIP = 1.05
/** The slip angle at which a tire gives the most, in radians. */
export const BEST_SLIP = 0.115
const SHAPE = 1.45
const STIFF_FRONT = Math.tan(Math.PI / (2 * SHAPE)) / BEST_SLIP
const STIFF_REAR = STIFF_FRONT * 1.12
/** A thumb all the way over asks for a little more slip than the best. */
export const FULL_THUMB = 1.38
const LOCK_RAD = 0.62
const HANDS = 5200
const POWER_W = 210_000
const PULL_N = 5700
/** A pedal at about 0.85 is the most the tires can use on a dry road. */
const BRAKE_N = MASS * 9.81 * GRIP * 1.2
const BRAKE_FRONT = 0.69
const AIR = 0.62
const DOWNFORCE = 0.55
const THUMB_PER_S = 7
const PEDAL_PER_S = 9
/** The springs: how fast weight follows the pedals, and how much it overshoots. */
const SPRING = 11
const DAMPING = 0.42

export interface Car {
    s: number
    n: number
    x: number
    y: number
    heading: number
    speed: number
    /** Sideways speed at the center of mass, to the left. */
    side: number
    yawRate: number
    /** Thumbs after the car's own reflexes: -1 right .. 1 left, and -1 full brake .. 1 full gas. */
    steer: number
    pedal: number
    /** Forward pull the springs have answered to so far, m/s2, and how fast that is changing. */
    dive: number
    diveRate: number
    /** Sideways pull, m/s2, for the body's lean and the sound. */
    lean: number
    wheelAngle: number
    /** Share of the tires' budget in use, 0 to 1, over the whole car. */
    used: number
    /** How far past its best each axle is: 1 is the peak, above it the tire slides. */
    pushFront: number
    pushRear: number
    /** Weight per kilogram, for the crest. */
    weight: number
    timeS: number
}

export function createCar(): Car {
    return {
        s: 0,
        n: 0,
        x: 0,
        y: 0,
        heading: 0,
        speed: 0,
        side: 0,
        yawRate: 0,
        steer: 0,
        pedal: 0,
        dive: 0,
        diveRate: 0,
        lean: 0,
        wheelAngle: 0,
        used: 0,
        pushFront: 0,
        pushRear: 0,
        weight: 9.81,
        timeS: 0,
    }
}

export function placeCar(car: Car, corner: Corner): void {
    Object.assign(car, createCar())
    car.n = corner.spec.startN
    car.y = corner.spec.startN
    car.speed = corner.spec.startSpeed
    car.pedal = 1
}

/** Asked for `ask` budgets along the road, what a tire gives there, and what is left for turning. */
const split = { along: 0, turning: 0 }
function shareBudget(ask: number): void {
    if (ask <= 1) {
        split.along = ask
        split.turning = Math.sqrt(1 - 0.9324 * ask * ask)
        return
    }
    // Past the limit the wheel locks or spins: a little less pull, and hardly any turning.
    const over = Math.min(1, (ask - 1) / 0.35)
    split.along = 1 - 0.16 * over
    split.turning = 0.26
}

function limit(value: number, most: number): number {
    return Math.max(-most, Math.min(most, value))
}

export function stepCar(car: Car, corner: Corner, thumb: number, pedal: number): void {
    const dt = STEP_S
    car.steer += limit(limit(thumb, 1) - car.steer, THUMB_PER_S * dt)
    car.pedal += limit(limit(pedal, 1) - car.pedal, PEDAL_PER_S * dt)

    const { speed } = car
    const v = Math.max(4, speed)
    const weight = weightAt(corner, car.s, speed)
    car.weight = weight
    const grip = GRIP * gripAt(corner, car.s, car.n)
    const total = MASS * weight + DOWNFORCE * speed * speed
    const shifted = (MASS * car.dive * TALL_M) / WHEELBASE_M
    const even = (MASS * 9.81) / WHEELBASE_M
    const loadFront = Math.max(150, (total * TO_REAR_M) / WHEELBASE_M - shifted)
    const loadRear = Math.max(150, (total * TO_FRONT_M) / WHEELBASE_M + shifted)
    const gripFront = grip * (1 - LOAD_FADE * (loadFront / (even * TO_REAR_M) - 1))
    const gripRear = grip * REAR_GRIP * (1 - LOAD_FADE * (loadRear / (even * TO_FRONT_M) - 1))
    const mostFront = gripFront * loadFront
    const mostRear = gripRear * loadRear

    // Along the road.
    const brake = Math.max(0, -car.pedal) * BRAKE_N
    const gas = Math.max(0, car.pedal) * Math.min(PULL_N, POWER_W / v)
    const askFront = (brake * BRAKE_FRONT) / mostFront
    const askRear = (brake * (1 - BRAKE_FRONT) + gas) / mostRear
    shareBudget(askFront)
    const alongFront = -split.along * mostFront
    const turnFront = split.turning
    shareBudget(askRear)
    const alongRear = split.along * mostRear * (gas > 0 ? 1 : -1)
    const turnRear = split.turning

    // Across it. The front wheels follow where the car is really going and the thumb adds to that: enough angle for the
    // bend plus some slip. So a thumb asks for grip and not for an angle, and letting go straightens a slide.
    const going = Math.atan2(car.side, v)
    const bendAngle = (WHEELBASE_M * 1.2 * weight) / Math.max(120, v * v)
    car.wheelAngle = limit(going + car.steer * (BEST_SLIP * FULL_THUMB + bendAngle), LOCK_RAD)
    const slipFront = car.wheelAngle - Math.atan2(car.side + TO_FRONT_M * car.yawRate, v)
    const slipRear = -Math.atan2(car.side - TO_REAR_M * car.yawRate, v)
    const acrossFront = mostFront * turnFront * Math.sin(SHAPE * Math.atan(STIFF_FRONT * slipFront))
    const acrossRear = mostRear * turnRear * Math.sin(SHAPE * Math.atan(STIFF_REAR * slipRear))

    const grade = readAt(corner.grade, car.s)
    const bank = readAt(corner.bank, car.s)
    const off = Math.max(0, Math.min(1, (Math.abs(car.n) - 6) / 1.2))
    const cos = Math.cos(car.wheelAngle)
    const sin = Math.sin(car.wheelAngle)
    const forward =
        (alongRear + alongFront * cos - acrossFront * sin - AIR * speed * speed) / MASS -
        9.81 * grade -
        off * (1.5 + speed * 0.06)
    const across = (acrossRear + acrossFront * cos + alongFront * sin) / MASS - 9.81 * bank
    // The last term is the driver's quick hands: turning faster than the path bends is held back a little.
    const spin =
        (TO_FRONT_M * (acrossFront * cos + alongFront * sin) -
            TO_REAR_M * acrossRear -
            HANDS * (car.yawRate - across / v)) /
        INERTIA

    car.speed = Math.max(2.5, speed + (forward + car.side * car.yawRate) * dt)
    car.side += (across - speed * car.yawRate) * dt
    car.yawRate += spin * dt
    car.heading += car.yawRate * dt
    const c = Math.cos(car.heading)
    const d = Math.sin(car.heading)
    car.x += (car.speed * c - car.side * d) * dt
    car.y += (car.speed * d + car.side * c) * dt

    car.diveRate += (SPRING * SPRING * (forward + 9.81 * grade - car.dive) - 2 * DAMPING * SPRING * car.diveRate) * dt
    car.dive += car.diveRate * dt
    car.lean += (across + 9.81 * bank - car.lean) * Math.min(1, 14 * dt)

    car.used = Math.min(
        1,
        (Math.hypot(alongFront, acrossFront) + Math.hypot(alongRear, acrossRear)) / (mostFront + mostRear),
    )
    car.pushFront = Math.max(Math.abs(slipFront) / BEST_SLIP, askFront)
    car.pushRear = Math.max((Math.abs(slipRear) / BEST_SLIP) * 1.12, askRear)
    car.timeS += dt
    findPlace(car, corner)
}

/**
 * How much pedal the tires can use right now, while they also hold the car in its bend: more gas and the back begins to
 * slide, more brake and the front goes straight on. The same budgets as in `stepCar`, asked the other way round.
 */
export function pedalLimits(car: Car, corner: Corner, out: { gas: number; brake: number }): void {
    const v = Math.max(4, car.speed)
    const total = MASS * car.weight + DOWNFORCE * car.speed * car.speed
    const shifted = (MASS * car.dive * TALL_M) / WHEELBASE_M
    const even = (MASS * 9.81) / WHEELBASE_M
    const loadFront = Math.max(150, (total * TO_REAR_M) / WHEELBASE_M - shifted)
    const loadRear = Math.max(150, (total * TO_FRONT_M) / WHEELBASE_M + shifted)
    const grip = GRIP * gripAt(corner, car.s, car.n)
    const mostFront = grip * (1 - LOAD_FADE * (loadFront / (even * TO_REAR_M) - 1)) * loadFront
    const mostRear = grip * REAR_GRIP * (1 - LOAD_FADE * (loadRear / (even * TO_FRONT_M) - 1)) * loadRear
    const across = Math.abs(car.lean) * MASS
    const front = Math.min(1, (across * TO_REAR_M) / WHEELBASE_M / mostFront)
    const rear = Math.min(1, (across * TO_FRONT_M) / WHEELBASE_M / mostRear)
    out.gas = (Math.sqrt((1 - rear * rear) / 0.9324) * mostRear) / Math.min(PULL_N, POWER_W / v)
    out.brake = (Math.sqrt((1 - front * front) / 0.9324) * mostFront) / (BRAKE_N * BRAKE_FRONT)
    out.gas = Math.min(1, out.gas, mostRear / Math.min(PULL_N, POWER_W / v))
    out.brake = Math.min(1, out.brake, mostFront / (BRAKE_N * BRAKE_FRONT))
}

/** Follow the car along the road: one correction a step is plenty at four steps a meter. */
function findPlace(car: Car, corner: Corner): void {
    const heading = readAt(corner.heading, car.s)
    const dx = car.x - readAt(corner.x, car.s)
    const dy = car.y - readAt(corner.y, car.s)
    const c = Math.cos(heading)
    const d = Math.sin(heading)
    const bend = readAt(corner.bend, car.s)
    const n = dy * c - dx * d
    car.s = Math.max(0, car.s + (dx * c + dy * d) / Math.max(0.35, 1 - n * bend))
    car.n = n
}

/** The angle between where the road goes and where the car goes. */
export function driftFromRoad(car: Car, corner: Corner): number {
    const angle = car.heading + Math.atan2(car.side, Math.max(4, car.speed)) - readAt(corner.heading, car.s)
    return Math.atan2(Math.sin(angle), Math.cos(angle))
}

/** The thumb that would bend the car's path this much right now, with the weight where it is. */
export function thumbForPull(car: Car, corner: Corner, pull: number): number {
    const total = MASS * weightAt(corner, car.s, car.speed) + DOWNFORCE * car.speed * car.speed
    const most =
        GRIP *
        gripAt(corner, car.s, car.n) *
        ((total * TO_REAR_M) / WHEELBASE_M - (MASS * car.dive * TALL_M) / WHEELBASE_M)
    const wanted = limit(((pull + 9.81 * readAt(corner.bank, car.s)) * MASS * TO_REAR_M) / WHEELBASE_M / most, 0.985)
    const slip = Math.tan(Math.asin(wanted) / SHAPE) / STIFF_FRONT
    const v = Math.max(4, car.speed)
    const bendAngle = (WHEELBASE_M * 1.2 * weightAt(corner, car.s, car.speed)) / Math.max(120, v * v)
    return limit((slip + (TO_FRONT_M * car.yawRate) / v) / (BEST_SLIP * FULL_THUMB + bendAngle), 1)
}
