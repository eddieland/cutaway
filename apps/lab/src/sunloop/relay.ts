import { course, pace, tide } from './pace.ts'
import type { Swim } from './swim.ts'

export const legs = [
    'Swim through the gold rings',
    'Dive through the school',
    'Glide through a ring without kicking',
    'Surface by the striped sail',
    'Dive to the stripe on the sand',
    'Swim against the line',
    'Touch the bottom ring',
    'Follow the marker down',
    'Bring the ring back to the red buoy',
    'Drift up with the bubbles',
    'Float still inside the ring',
    'Keep your ring in the sun',
    'Catch the stern',
    'Bring the loose rings home',
    'Dive past the edge of the sand',
    'Swim back to Pippin Bay',
    'Keep the sail in sight',
] as const
const arrivals = [
    '',
    '',
    '',
    'A fine lookout!',
    'Found it!',
    'Line tight!',
    'Up for air!',
    'Got it!',
    'Home!',
    'Nice glide!',
    'Perfect balance!',
    'Sunny side up!',
    'All aboard!',
    '',
    'A clear view!',
    '',
    '',
]
const beats = Object.values(tide).slice(0, legs.length - 1)
export function legAt(t: number) {
    let i = 0
    for (const b of beats) {
        if (t < b) {
            break
        }
        i++
    }
    return i
}

export function target(s: Swim, x: number, y: number, z: number) {
    s.targetX = x
    s.targetY = y
    s.targetZ = z
}
export function instruction(s: Swim) {
    if (s.done) {
        return arrivals[s.leg] ?? ''
    }
    if (s.leg === 13 && s.carry) {
        return 'Take it to the red buoy'
    }
    if (s.leg === 5 && s.range < 4) {
        return 'Keep kicking to pull it taut'
    }
    if (s.leg === 9 && s.depth < 0.2 && s.progress === 0) {
        return 'Dip under the bubbles, then rise'
    }
    if (s.leg === 10 && s.range < 2.4) {
        return 'Let go and float'
    }
    if (s.leg === 16 && s.time >= tide.gather) {
        return ''
    }
    return legs[s.leg] ?? ''
}

// Each leg can be missed. The line, not a score threshold, moves the relay on.
export function relay(s: Swim) {
    const t = s.time
    const i = legAt(t)
    if (i !== s.leg) {
        s.leg = i
        s.done = false
        s.progress = 0
        s.carry = false
        s.startX = s.x
        s.startZ = s.z
    }
    switch (i) {
        case 1: {
            s.targetX += Math.sin(t * 0.62) * 2.3
            s.targetY = -1.98
            break
        }
        case 2: {
            s.targetZ -= 4
            break
        }
        case 3: {
            target(s, s.shipX + 1, 0, s.shipZ + 2)
            break
        }
        case 4: {
            target(s, -1, -3.3, 2 - Math.sin(t) * 0.55)
            break
        }
        case 5: {
            target(s, 5 - 5 * Math.min(1, (t - tide.anchor) / 6), -1, -2)
            break
        }
        case 6: {
            target(s, 3, -3.95, -3)
            break
        }
        case 7: {
            target(s, s.bellX, s.bellY, s.bellZ)
            break
        }
        case 8: {
            target(s, s.bellX, 0, s.bellZ)
            break
        }
        case 9: {
            target(s, s.startX + Math.min(6, (t - tide.backwash) * 0.6), -1.7, s.startZ - 2)
            break
        }
        case 10: {
            target(s, s.startX, 0, s.startZ)
            break
        }
        case 11: {
            target(s, s.startX + Math.sin((t - tide.shade) * 0.34) * 6, 0, s.startZ - 4)
            break
        }
        case 12: {
            target(s, s.shipX + 2.3, 0, s.shipZ + 1)
            break
        }
        case 13: {
            if (s.carry) {
                target(s, s.bellX, 0, s.bellZ)
            } else {
                target(s, s.bellX + 4 * Math.sin(t * 0.4), -0.32, s.bellZ - 4 - (((t - tide.undertow) * 0.8) % 8))
            }
            break
        }
        case 14: {
            target(s, s.startX, -5.7, -26)
            break
        }
        case 15: {
            target(s, 0, 0, 15)
            break
        }
        case 16: {
            target(s, s.shipX, s.shipY, s.shipZ)
            break
        }
        default: {
            break
        }
    }
}
export function collect(s: Swim) {
    if (s.done || s.leg > 14) {
        return
    }
    const distance = Math.hypot(s.range, s.targetY - s.y)
    const inside = distance < pace.ringRadiusM
    let ok = inside
    let hold = 0
    switch (s.leg) {
        case 2: {
            ok = inside && s.idle > 0.23
            break
        }
        case 5: {
            ok = distance < 3 && s.effort > 0.52
            hold = course.counterS
            break
        }
        case 6: {
            ok = inside && s.depth > 3
            break
        }
        case 7: {
            ok = inside && s.depth > 1.6
            break
        }
        case 9: {
            if (s.depth > 1 && s.range < 4) {
                s.carry = true
            }
            ok = s.carry && !s.diving && s.idle > 0.25
            hold = course.coastS
            break
        }
        case 10: {
            ok = s.range < 2.4 && s.depth < 0.05 && s.idle > 0.45
            hold = course.restS
            break
        }
        case 11: {
            ok = s.range < 2.8 && s.depth < 0.3
            hold = course.lightS
            break
        }
        case 12: {
            ok = distance < 3
            hold = course.chaseS
            break
        }
        case 13: {
            if (inside && !s.carry) {
                s.carry = true
                return
            }
            break
        }
        case 14: {
            ok = s.z < -22 && s.depth > 4.6
            break
        }
        default: {
            break
        }
    }
    if (hold > 0) {
        s.progress = Math.min(1, Math.max(0, s.progress + ((ok ? 1 : -0.33) * s.clock.stepS) / hold))
        ok = s.progress >= 1
    }
    if (ok && s.time - s.lastRing > 0.65) {
        s.rings++
        s.chime = s.clock.timeS
        s.lastRing = s.time
        s.carry = false
        s.done = s.leg >= 3 && s.leg !== 13
    }
}
