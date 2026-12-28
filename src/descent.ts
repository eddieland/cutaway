import { delta, ease } from './bay.ts'
import { finalRun, tide } from './pace.ts'
import type { Swim } from './swim.ts'

// By the end the loose objects share the swimmer's current. The smaller
// ones are still close enough to recognize as they pass through the light.
export function carryAlong(s: Swim) {
    const t = s.time
    const a = ease(t, finalRun.release, finalRun.framing)
    if (a === 0) {
        return
    }
    const sink = s.sink
    const x = s.x
    const z = s.z
    const sweep = ease(t, tide.gather, tide.below)
    const boat = s.choice === 'boat'
    const pen = s.choice === 'pen'
    s.shipX += (x + (boat ? -1.9 + 5 * sink : 3.6) - s.shipX) * a
    s.shipZ += (z - (boat ? 9.45 : 8.8) - s.shipZ) * a
    s.shipY += (-11 * ease(t, finalRun.release, finalRun.sailBelow) - s.shipY) * a
    s.penX += (x + (pen ? 0 : 5.4) - s.penX) * a
    s.penZ += (z + (pen ? 0 : 1) - s.penZ) * a
    s.penY += ((pen ? s.y + 0.49 - 0.93 * Math.sin(4.7 * sink) : -4 * sink) - s.penY) * a
    s.pierX += (x + (s.choice === 'pier' ? 0 : -6) - s.pierX) * a
    s.pierZ += (z - (s.choice === 'pier' ? 3.68 : 1) - s.pierZ) * a
    if (s.choice === 'pier') {
        s.pierY += (s.y + 0.34 + 7.8 * sink - s.pierY) * a
    }
    if (s.choice === 'bell') {
        const dip = 3.2 - 10 * sweep + 13 * ease(t, tide.below, tide.dark)
        s.bellX += (x + 1.2 * Math.cos(t * 0.29) - s.bellX) * a
        s.bellY += (s.y - dip - s.bellY) * a
        s.bellZ += (z - 4.3 - 2.1 * sink - s.bellZ) * a
    }
    if (s.choice === 'kite') {
        s.kiteX += (x - 1.46 - s.kiteX) * a
        s.kiteY += (s.y - 1.1 - s.kiteY) * a
        s.kiteZ += (z - 3.7 - s.kiteZ) * a
    }
}

// Manual look overrides framing, including inside the last fold.
export function glance(s: Swim) {
    const t = s.time
    const fold =
        ease(t, finalRun.pull, tide.measure + finalRun.diveInS + 3) *
        (1 - ease(t, tide.measure + finalRun.diveInS + 5, tide.measure + finalRun.releaseS))
    const under = ease(t, tide.gather, tide.below)
    let pitch = -0.11 - 1.21 * fold + 1.65 * under
    let yaw = Math.atan2(s.shipX - s.x, s.z - s.shipZ)
    const drift = ease(t, finalRun.release, finalRun.framing - 3)
    const lookUp = ease(t, tide.gather + finalRun.lookUpS, tide.below + 2)
    if (t >= finalRun.release) {
        switch (s.choice) {
            case 'pen': {
                pitch = -1.42 + 2.96 * ease(t, tide.gather + 4, tide.below + 6)
                yaw = 0
                break
            }
            case 'pier': {
                yaw = Math.atan2(s.pierX - s.x, s.z - s.pierZ)
                pitch = Math.atan2(s.pierY - s.y, Math.max(2.5, Math.hypot(s.pierX - s.x, s.pierZ - s.z)))
                break
            }
            case 'bell': {
                yaw = Math.atan2(s.bellX - s.x, s.z - s.bellZ)
                pitch = Math.atan2(s.bellY + 0.54 - s.y, Math.max(3.3, Math.hypot(s.bellX - s.x, s.bellZ - s.z)))
                break
            }
            case 'kite': {
                yaw = 0
                pitch = 0.33 + 0.27 * under
                break
            }
            case 'boat': {
                pitch = Math.atan2(s.shipY + 1.35 - s.y, Math.max(4.8, Math.hypot(s.shipX - s.x, s.shipZ - s.z)))
                break
            }
            case 'dive': {
                pitch = -0.56 + 2.12 * under
                yaw = 0
                break
            }
            case 'float': {
                pitch = -0.04 + 1.6 * ease(t, tide.gather - 3, tide.below - 5)
                break
            }
        }
        pitch += (1.54 - pitch) * (s.choice === 'pen' ? ease(t, tide.below + 3, tide.below + 6) : lookUp)
        if (drift < 1) {
            yaw = s.finalYaw + delta(yaw - s.finalYaw) * drift
        }
    }
    const dt = s.clock.stepS
    s.look(delta(yaw - s.yaw) * dt * (t < finalRun.release ? 0.49 : 0.9), (pitch - s.pitch) * dt * 0.48)
}
