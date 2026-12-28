import { course, pace, tide } from './pace.ts'
import type { Swim } from './swim.ts'

export const legs = [
    'Swim through the gold rings',
    'Dive through the school',
    'Let the current carry you through',
    'Surface by the striped sail',
    'Dive to the stripe on the sand',
    'Pull the gold loop on the anchor line',
    'Dive for the ring on the sand',
    'Dive with the red buoy',
    'Carry the ring back to the buoy',
    'Drift up with the bubbles',
    'Float still inside the ring',
    'Stay inside the sunlit ring',
    'Catch the boat’s trailing rope',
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
    'Hitch a tow!',
    '',
    'Over the lip!',
    '',
    '',
]
const after = [
    '',
    '',
    '',
    'Explore · Catch a ride?',
    'Head for the anchor line',
    'Look down the line',
    'Find the red buoy',
    'Keep hold of the ring',
    'Take a breath',
    'Find a quiet patch',
    'Explore · Rest on your back?',
    'Look for the striped sail',
    'Ride the wake',
    '',
    'Rise and look for the beach',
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
        if (s.time - s.lastRing > course.cheerS) {
            return after[s.leg] ?? ''
        }
        return arrivals[s.leg] ?? ''
    }
    if (s.leg === 1 && s.picked === 1) {
        return 'Two in one breath!'
    }
    if (s.leg === 1 && s.picked === 2) {
        return 'Rise through the next ring'
    }
    if (s.leg === 6 && s.pair) {
        return 'Dive through both rings'
    }
    if (s.leg === 2 && s.range < 3.1) {
        return 'Stop kicking · Glide!'
    }
    if (s.leg === 6 && !s.carry && s.depth > 2.2) {
        return 'Reach for the gold'
    }
    if (s.leg === 6 && s.carry) {
        return 'Bring it up for air'
    }
    if (s.leg === 9 && s.carry) {
        return 'Rise and let go of Swim'
    }
    if (s.leg === 11 && !s.inLight) {
        return 'Leave the shade · Follow the gold'
    }
    if (s.leg === 13 && s.carry) {
        return 'Take it to the red buoy'
    }
    if (s.leg === 5 && s.range < 4) {
        return 'Hold Swim to pull it taut'
    }
    if (s.leg === 9 && s.depth < 0.2 && s.progress === 0) {
        return 'Dip under the bubbles, then rise'
    }
    if (s.leg === 10 && s.range < 2.4) {
        return 'Release Swim · Float still'
    }
    if (s.leg === 16 && s.time >= tide.measure + 4) {
        return ''
    }
    return legs[s.leg] ?? ''
}

// Each leg can be missed. The line, not a score threshold, moves the relay on.
export function relay(s: Swim) {
    const t = s.time
    const i = legAt(t)
    if (i !== s.leg) {
        const returning = i === 8 && s.done
        s.leg = i
        s.done = false
        s.picked = 0
        s.progress = 0
        s.carry = returning
        s.startX = s.x
        s.startZ = s.z
        if (i === 11) {
            s.shadeOrigin = s.z
        }
        if (i === 13) {
            s.launched = t
        }
    }
    switch (i) {
        case 1: {
            if (s.picked === 0 || s.picked === 1) {
                const sign = s.startZ < 0 ? 1 : -1
                s.pairX = s.startX * 0.65
                s.pairZ = s.startZ + sign * (course.duetM + 4)
                const first = s.picked === 0
                target(s, s.pairX, first ? -1.48 : -2.14, s.pairZ - (first ? sign * course.duetM : 0))
            } else if (s.picked > 2) {
                s.targetX += Math.sin(t * 0.62) * 2.3
                s.targetY = -1.76
            }
            break
        }
        case 2: {
            s.targetZ -= 4
            s.targetY = -0.32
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
            const length = 1.68 + Math.min(1, (t - tide.anchor) / course.tensionS) * 1.23
            target(s, s.bellX - length * Math.sin(s.lineAngle), -length * Math.cos(s.lineAngle), s.bellZ)
            break
        }
        case 6: {
            s.pairX = -5
            s.pairZ = -8
            if (s.pair) {
                target(s, -1.4, -1.71, -5.25)
            } else {
                target(s, s.pairX, s.carry ? 0 : s.floor(-5, -8) + 0.44, s.pairZ)
            }
            break
        }
        case 7: {
            target(s, s.bellX + 0.6, s.bellY - 0.45, s.bellZ + 0.63)
            break
        }
        case 8: {
            target(s, s.bellX, 0, s.bellZ)
            break
        }
        case 9: {
            target(s, s.startX + Math.min(7, (t - tide.backwash) * 0.58), -2.7, s.startZ - 5)
            break
        }
        case 10: {
            target(s, s.startX - 3.8, 0, s.startZ + 4.5)
            break
        }
        case 11: {
            target(s, s.startX + Math.sin((t - tide.shade) * 0.34) * 5, 0, s.startZ + 6)
            break
        }
        case 12: {
            target(s, s.shipX + 5.6, 0, s.shipZ + 1)
            break
        }
        case 13: {
            if (s.carry) {
                target(s, s.bellX, 0, s.bellZ)
            } else {
                target(s, s.bellX + 3.9 + 1.8 * Math.sin(t * 0.4), -0.32, s.bellZ - 4 - (t - s.launched) * 0.88)
            }
            break
        }
        case 14: {
            target(s, s.startX, -6.6, -24 - s.offset)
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
        case 1: {
            ok = inside && (s.picked === 2 ? s.depth < 0.08 : s.depth > 0.72)
            break
        }
        case 2: {
            ok = distance < 2.1 && s.idle > 0.17 && s.idle < course.coastS
            break
        }
        case 5: {
            ok = s.range < 3 && s.effort > 0.45 && s.time > tide.anchor + course.tensionS
            hold = course.counterS
            break
        }
        case 6: {
            if (s.pair && inside && s.depth > 0.88) {
                s.picked++
                s.chime = s.clock.timeS
                return
            }
            if (!s.pair && inside && s.depth > 2.5) {
                s.carry = true
            }
            ok = s.carry && s.depth === 0
            break
        }
        case 7: {
            ok = inside && s.depth > 2.8 && s.bellY < -2.9
            break
        }
        case 9: {
            if (s.depth > 2 && s.range < 2.8) {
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
            ok = s.range < 3.1 && s.depth < 0.3 && s.inLight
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
        s.rings += s.leg === 6 ? 2 : 1
        s.picked++
        s.chime = s.clock.timeS
        s.lastRing = s.time
        s.carry = s.leg === 7
        s.launched = s.time
        s.done = s.leg >= 3 && s.leg !== 13
    }
}
