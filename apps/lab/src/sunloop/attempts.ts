import { bar, ease } from './bay.ts'
import { actions, strain, reprieve, tide, finalRun } from './pace.ts'
import { target } from './relay.ts'
import type { Swim } from './swim.ts'

export type Attempt = keyof typeof reprieve
export const stops: Record<Attempt, string> = {
    bell: 'Ring the bell',
    kite: 'Fly the kite',
    dive: 'Dive under',
    boat: 'Catch a ride',
    pier: 'Hold the pier',
    pen: 'Slip into the pen',
    float: 'Float quietly',
}
const badges: Record<Attempt, string> = {
    boat: 'Day sailor',
    pier: 'Pier regular',
    pen: 'Pool champion',
    bell: 'Bell ringer',
    kite: 'Kite flyer',
    dive: 'Deep diver',
    float: 'Back floater',
}
export function badge(s: Swim) {
    return badges[s.choice]
}

// The early dive follows the inner shelf. Only the retreating sand
// opens the run out to the deep water where the lights follow.
function diveZ(s: Swim) {
    const shelf = bar(2) + 1
    return shelf - (24 + shelf) * ease(s.time, tide.lip, tide.open) - s.offset
}
export function locate(s: Swim, stop: Attempt) {
    if (stop === 'float') {
        target(s, s.x, 0, s.z)
    }
    if (stop === 'bell') {
        target(s, s.bellX, s.bellY, s.bellZ)
    }
    if (stop === 'kite') {
        target(s, s.kiteX, s.kiteY, s.kiteZ)
    }
    if (stop === 'dive') {
        target(s, 2, -1.8, diveZ(s))
    }
    if (stop === 'pen') {
        target(s, s.penX, s.penY, s.penZ)
    }
    if (stop === 'pier') {
        target(s, s.pierX, s.pierY, s.pierZ - 1.3)
    }
    if (stop === 'boat') {
        target(s, s.shipX + 1.95, s.shipY, s.shipZ + 0.45)
    }
}
export function distanceTo(s: Swim, stop: Attempt) {
    if (stop === 'boat') {
        return Math.hypot(s.x - s.shipX - 1.95, s.z - s.shipZ - 0.45)
    }
    if (stop === 'pier') {
        return Math.hypot(s.x - s.pierX, s.z - s.pierZ + 1.3)
    }
    if (stop === 'pen') {
        return Math.hypot(s.x - s.penX, s.z - s.penZ)
    }
    if (stop === 'bell') {
        return Math.hypot(s.x - s.bellX, s.z - s.bellZ)
    }
    if (stop === 'kite') {
        return Math.hypot(s.x - s.kiteX, s.z - s.kiteZ)
    }
    if (stop === 'dive') {
        return Math.hypot(s.x - 2, s.z - diveZ(s))
    }
    return 0
}
export function nearby(s: Swim) {
    for (const [name] of entries) {
        if (name !== 'float' && distanceTo(s, name) < actions.reachM && s.depth < 1) {
            return name
        }
    }
    return null
}
function isStop(k: string): k is Attempt {
    return Object.hasOwn(stops, k)
}
export const entries = Object.keys(stops)
    .filter((k) => isStop(k))
    .map((k) => [k, stops[k]] as const)
function castOff(s: Swim) {
    if (s.aboard) {
        if (s.hand.hurt) {
            s.hand.prints.add('boat')
        }
        s.leftBoat = s.clock.timeS
        s.exitX = s.shipX + 4.2 * Math.sin(s.yaw)
        s.exitZ = s.shipZ - 2.4 * Math.cos(s.yaw)
    }
    s.attached = null
}
export function visit(s: Swim, stop: Attempt | null) {
    if (s.time >= actions.lastCall) {
        return
    }
    castOff(s)
    s.diving = false
    s.trip = stop
    s.glideUntil = -10
}
export function berth(s: Swim) {
    const stop = s.trip
    if (stop) {
        locate(s, stop)
        if (s.range < actions.reachM && (s.depth < 0.8 || s.time >= tide.measure)) {
            s.trip = null
            s.attached = stop
            if (stop === 'dive') {
                s.diving = true
            }
            if (stop === 'bell') {
                s.rang = s.clock.timeS
            }
            if (s.hand.hurt && stop !== 'dive' && stop !== 'float' && stop !== 'boat') {
                s.hand.prints.add(stop)
            }
            s.choice = stop
            s.arrived = s.clock.timeS
            if (!s.visited.has(stop)) {
                s.visited.add(stop)
                s.began[stop] = s.clock.timeS
                s.wait += Math.round(reprieve[stop] / s.clock.stepS)
            }
        }
    }
    if (s.time >= finalRun.release) {
        s.trip = null
    }
}
function avoid(s: Swim, x: number, z: number, width: number, length: number) {
    const a = (s.x - x) / width
    const b = (s.z - z) / length
    const r = Math.hypot(a, b)
    if (r >= 1) {
        return
    }
    const cross = (a * (s.targetZ - z)) / length - (b * (s.targetX - x)) / width
    const slide = s.riding && s.range > 1.64 ? (cross < 0 ? -1 : 1) * s.clock.stepS * 0.82 : 0
    const angle = Math.atan2(b, a) + slide
    s.x = x + Math.cos(angle) * width
    s.z = z + Math.sin(angle) * length
}
export function underway(s: Swim) {
    const age = s.clock.timeS - s.arrived
    const stop = s.attached
    if (stop && age > reprieve[stop] + actions.breakS && s.time < tide.measure) {
        if (stop === 'dive') {
            s.diving = false
        }
        castOff(s)
    }
    const exit = s.clock.timeS - s.leftBoat
    if (exit < actions.exitS) {
        const strength = s.clock.stepS * 6
        s.x += (s.exitX - s.x) * strength
        s.z += (s.exitZ - s.z) * strength
        if (exit < actions.exitS * 0.54) {
            s.y += (1.79 - s.y) * strength
        }
    }
    if (s.time < tide.measure && !s.attached && exit > actions.exitS * 0.5 && s.depth < 0.74) {
        avoid(s, s.shipX, s.shipZ, 3.74, 1.63)
        if (s.bellY > -0.5) {
            avoid(s, s.bellX, s.bellZ, 1.26, 1.26)
        }
        avoid(s, s.kiteX, s.kiteZ, 0.86, 0.86)
    }
    if (s.time >= finalRun.release) {
        s.attached = null
        return
    }
    if (s.attached === 'pier' || s.isLast('pier')) {
        const strength = s.clock.stepS * (s.attached ? 4 : 0.67)
        s.x += (s.pierX - s.x) * strength
        s.z += (s.pierZ - 1.4 - s.z) * strength
        if (s.time < tide.below) {
            s.y += (s.pierY + 1.57 - s.y) * strength
        }
    }
    if (s.inPen) {
        const hold = s.clock.stepS * Math.min(5, age * 1.6 + 0.6)
        s.x += (s.penX - s.x) * hold
        s.z += (s.penZ - s.z) * hold
        if (age < reprieve.pen) {
            s.air = Math.min(1, s.air + s.clock.stepS * 0.7)
        } else if (s.time < tide.below) {
            s.y += (s.penY - 1.18 + 2 * s.respite - s.y) * hold
        }
    }
    if (s.attached === 'bell' || s.isLast('bell')) {
        const hold = s.clock.stepS * 2.8
        s.x += (s.bellX - 1.1 - s.x) * hold
        s.z += (s.bellZ + 2.76 - s.z) * hold
        if (s.time < tide.below) {
            s.y += (s.bellY * (1 - s.respite) + 0.49 - s.y) * hold
        }
    }
    if (s.flying) {
        const hold = s.clock.stepS * 1.9
        s.x += (s.kiteX - s.x) * hold
        s.z += (s.kiteZ - 1.6 - s.z) * hold
        if (s.time < tide.below) {
            s.y += (s.kiteY + 0.27 - s.y) * hold
        }
    }
    if (s.probing) {
        s.z += (diveZ(s) - 2 - s.z) * s.clock.stepS * 0.57
        if (age > reprieve.dive && s.time >= tide.lip && s.time < tide.measure) {
            s.z -= s.clock.stepS * 1.73
        }
    }
    if (s.attached === 'float' && s.time < tide.measure) {
        const sweep = Math.max(0, Math.min(1, (age - reprieve.float) / 3))
        s.z -= s.clock.stepS * sweep * 1.5
        s.air = Math.min(1, s.air + 0.36 * s.clock.stepS)
    }
    const last = s.isLast('boat')
    if (s.attached === 'boat' || last) {
        const rail = s.boarding
        const strength = s.clock.stepS * (last && !s.attached ? 0.25 : 2.6 + 5 * rail)
        s.x += (s.shipX + 1.57 - rail * 0.608 - s.x) * strength
        s.z += (s.shipZ + 0.86 + rail * 1.32 - s.z) * strength
        const height = s.time >= finalRun.release ? s.shipY + 1.84 : s.shipY + 1.84 * Math.min(1, age)
        if (s.aboard && s.time < finalRun.release + 8) {
            s.y += (height * (1 - rail) + rail * 0.39 - s.y) * strength * 2
        }
    }
}
export function feedback(s: Swim) {
    if (s.trip) {
        return stops[s.trip]
    }
    if (s.time >= finalRun.release) {
        return ''
    }
    if (s.attached === 'pier' || s.isLast('pier')) {
        return s.clock.timeS - s.began.pier < reprieve.pier
            ? 'Feet on the rung · Take a rest'
            : 'The posts are still on shore'
    }
    if (s.inPen) {
        return s.clock.timeS - s.arrived < reprieve.pen ? 'Rest inside the float' : 'Look between your feet'
    }
    if (s.attached === 'bell' || s.isLast('bell')) {
        return s.clock.timeS - s.arrived < actions.replyS ? 'One clear note' : 'An answer up the line'
    }
    if (s.flying) {
        return s.clock.timeS - s.arrived < reprieve.kite ? 'A breeze to take you home' : 'Keep hold of the reel'
    }
    if (s.probing) {
        return s.clock.timeS - s.arrived < reprieve.dive ? 'A clear run along the shelf' : 'Stay between the lights'
    }
    if (s.attached === 'float') {
        return 'Rest your arms · Watch the sky'
    }
    if (s.attached === 'boat' || (s.choice === 'boat' && s.time >= tide.measure)) {
        return s.clock.timeS - s.arrived > reprieve.boat ? 'Full sail · Watch the wake' : 'A fine view from the deck!'
    }
    return ''
}

// A hold gives the swimmer time to see what is happening to the thing
// they chose. Looking around by hand always takes priority.
export function watch(s: Swim) {
    const stop = s.attached
    if (
        !stop ||
        s.clock.timeS - s.looked < actions.graceS ||
        s.turn !== 0 ||
        s.tilt !== 0 ||
        s.time >= finalRun.release
    ) {
        return
    }
    const age = s.clock.timeS - s.arrived
    const pull = Math.max(0, Math.min(1, (age - reprieve[stop] + 1) / actions.returnS))
    let yaw = s.yaw
    let tilt = -0.12
    switch (stop) {
        case 'boat': {
            if (s.hand.hurt && age < strain.boardS) {
                yaw = 0
                tilt = 0.092
                break
            }
            yaw = -1.32 - Math.min(1, age / 11) * 1.73 + pull * 1.6
            tilt = -0.35 + Math.min(1, age / 10) * 0.34 - pull * 0.31
            break
        }
        case 'kite': {
            yaw = Math.PI
            tilt = 0.65 - pull * 0.84
            break
        }
        case 'pier': {
            yaw = Math.PI
            tilt = -0.53 + pull * 0.48
            break
        }
        case 'pen': {
            yaw = 0.34
            tilt = -0.24 - 1.21 * pull
            break
        }
        case 'dive': {
            yaw = 0.56 * (1 - pull)
            tilt = -0.61 + pull * 0.64
            break
        }
        case 'bell': {
            yaw = 0.27
            tilt = 0.07 - 0.59 * pull
            break
        }
        case 'float': {
            tilt = 1.34
            break
        }
    }
    const delta = yaw - s.yaw
    const amount = s.clock.stepS * 1.3
    s.look(Math.atan2(Math.sin(delta), Math.cos(delta)) * amount, (tilt - s.pitch) * amount)
}
