import type { Driver } from './cast.ts'
import { BRAKE, GRIP, TOP, road } from './road.ts'

export const HZ = 30
export const EDGE = 4.5
export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n))

export function stage(driver: Driver) {
    const track = road(driver.plan, driver.offset, driver.reverse)
    return { driver, track, mark: driver.landmark * track.lengthM }
}

export type Stage = ReturnType<typeof stage>

function initial() {
    return {
        m: 0,
        v: 17,
        n: 0,
        side: 0,
        spin: 0,
        focus: 0,
        scare: 0,
        signal: false,
        lastTurn: 0,
        brake: false,
        slip: false,
    }
}
export type Frame = ReturnType<typeof initial>

function applies(bend: number, side?: number) {
    return side === undefined || Math.sign(bend) === side
}

/** Speed envelope ahead, steering feedforward plus a damped return to the line.
 * The relief driver sees the road as it is. Same engine, tires and momentum for both. */
function step(s: Stage, f: Frame, help: boolean) {
    const { track, driver, mark } = s
    const h = driver.habit
    const { m, v, n, side } = f
    const here = track.at(m)
    const bend = here.bend
    const approaching = track.at(m + (v * v) / (2 * BRAKE) - 6)
    const attentive = help || f.focus > 0
    const wrongPedal = !attentive && applies(bend || approaching.bend, h.side)
    const late = wrongPedal ? (h.late ?? 0) : 0
    const rush = wrongPedal && bend ? (h.exit ?? 0) : 0
    const target = track.at(m + 0.6 - late + rush).safe
    const early = h.early ?? (h.cut === undefined ? 0 : 9)
    const ahead = track.at(m + early).bend
    const past = track.at(m - (h.slowHands ?? 0)).bend
    let wheel = bend
    let aim = 0
    if (!attentive) {
        if (h.early !== undefined && applies(ahead, h.side) && ahead && !bend) {
            wheel = ahead
            aim = Math.sign(ahead) * 6
        }
        if (h.slowHands !== undefined && past && !bend) {
            wheel = past
            aim = Math.sign(past) * 6
        }
        if (h.cut !== undefined && applies(ahead, h.side) && Math.abs(ahead) > 0.065) {
            aim = Math.sign(ahead) * h.cut
        }
        if (h.fixation !== undefined && Math.abs(m - mark) < 16) {
            aim = h.fixation * 9
        }
        if (h.stubborn !== undefined && n * side > 0 && Math.abs(n) > 1) {
            aim = n + Math.sign(n) * 2
        }
    }
    const demand = v * v * bend
    let signal = false
    switch (h.panic) {
        case 'shade': {
            signal = Math.abs(m - mark) < 11 && v > 15
            break
        }
        case 'crest': {
            signal = m >= mark - v * 0.45 && m < mark
            break
        }
        case 'wall': {
            signal = Math.abs(m - mark) < 6
            break
        }
        case 'tires': {
            signal = Math.abs(demand) > (h.threshold ?? 0)
            break
        }
        case 'speed': {
            signal = v > (h.threshold ?? 0)
            break
        }
        case 'brake': {
            signal = v > target && v > (h.threshold ?? 0)
            break
        }
        case 'leader': {
            signal = track.at(m + 20).safe < track.at(m + 19).safe && v > 24
            break
        }
        case 'reverse': {
            signal = bend * f.lastTurn < 0
            break
        }
        case 'coast': {
            signal = !bend && track.at(m - 1).bend !== 0 && target > v
            break
        }
        case undefined: {
            break
        }
    }
    if (bend) {
        f.lastTurn = bend
    }
    if (signal && !f.signal && !help && f.scare === 0) {
        f.scare = 2.5 * HZ
    }
    f.signal = signal
    const panic = !help && f.scare > 0
    const pull = clamp(((panic ? 3 : target) - v) * HZ, -BRAKE, 9)
    const grip = Math.sqrt(GRIP ** 2 - pull ** 2)
    const ask = wheel * v * v + 13 * (aim - n) - (aim ? 2 : 5) * side
    const turn = clamp(ask, -grip, grip)
    f.slip = Math.abs(ask) > grip + 1
    f.brake = pull < -2 || panic
    f.focus = Math.max(0, f.focus - 1)
    f.spin = Math.max(0, f.spin - 1)
    f.scare = Math.max(0, f.scare - 1)
    f.v = clamp(v + (f.spin ? 0 : pull) / HZ, 2, TOP)
    f.side = side + (turn - demand) / HZ
    f.n += f.side / HZ
    f.m += (v + f.v) / (2 * HZ)
    if (Math.abs(f.n) > EDGE && !f.spin) {
        f.n = Math.sign(f.n) * EDGE
        f.side = -Math.sign(f.n) * 4
        f.v = 3
        f.spin = HZ * 1.5
        f.focus = HZ * 3
    }
}

export interface Run {
    frames: Frame[]
    seconds: number
}

/** A choice is a tick on the original recording. The prefix is identical down to the last bit. */
export function drive(s: Stage, start = -HZ, before?: Run): Run {
    const frames = before?.frames.slice(0, start) ?? []
    const f = { ...(before?.frames[start] ?? initial()) }
    while (f.m < s.track.lengthM) {
        frames.push({ ...f })
        step(s, f, frames.length - 1 >= start && frames.length - 1 < start + HZ)
    }
    const last = frames.at(-1) ?? initial()
    frames.push(f)
    return { frames, seconds: (frames.length - 1 - (f.m - s.track.lengthM) / (f.m - last.m)) / HZ }
}
