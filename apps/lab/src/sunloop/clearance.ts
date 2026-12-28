import { clamp, ease, wave } from './bay.ts'
import { face } from './grip.ts'
import { finalRun } from './pace.ts'
import type { Swim } from './swim.ts'

// A rectangle swept by a disk. Project out along the contact normal, leaving
// the tangential component of the stroke intact. When following, carry a little
// momentum round the corner even if the target is directly behind the obstacle.
function skirt(s: Swim, x: number, z: number, a: number, b: number, r: number, yaw = 0) {
    const dx = s.x - x
    const dz = s.z - z
    if (Math.abs(dx) > a + b + r || Math.abs(dz) > a + b + r) {
        return
    }
    const c = Math.cos(yaw)
    const h = Math.sin(yaw)
    const u = c * dx - h * dz
    const v = h * dx + c * dz
    let m = u - clamp(u, -a, a)
    let n = v - clamp(v, -b, b)
    let d = Math.hypot(m, n)
    if (d >= r) {
        return
    }
    if (d > 0) {
        m /= d
        n /= d
    } else if (Math.abs(u) - a > Math.abs(v) - b) {
        m = u < 0 ? -1 : 1
        d = Math.abs(u) - a
    } else {
        n = v < 0 ? -1 : 1
        d = Math.abs(v) - b
    }
    const nx = m * c + n * h
    const nz = -m * h + n * c
    const cross = nx * (s.targetZ - z) - nz * (s.targetX - x)
    const slide = s.riding && s.range > 1.64 ? (cross < 0 ? -1 : 1) * s.clock.stepS * 1.65 : 0
    s.x += nx * (r - d) - nz * slide
    s.z += nz * (r - d) + nx * slide
}

// The beach, detached steps and casting have different frames of reference.
// The narrow notch leaves room to work the wheel without entering its rim.
function shore(s: Swim) {
    const cut = ease(-s.z, 21, 32) * (1 - ease(-s.z, 50, 60))
    const width = 24 - 4.5 * ease(-s.z, 46, 60)
    s.x = clamp(s.x, -width + 9 * cut, width - 12 * cut)
    if (s.z > 1) {
        skirt(s, -14, 18.2, 1.48, 6.1, 0.53)
        if (Math.abs(s.z - face.z) < 5.25) {
            const center = Math.abs(s.z - face.z) < 0.68 && Math.abs(s.y - face.y) < 0.48
            const limit = center ? face.x + 0.79 : -18.34
            skirt(s, limit - 2.5, face.z, 1.68, 4.35, 0.82)
        }
    }
}

function floats(s: Swim) {
    const t = s.clock.timeS
    const lower = s.y - s.shipY - s.swell * wave(s.shipX, s.shipZ, t)
    // A swimmer can pass below the keel or climb above the gunwale.
    if (lower > -1.32 && lower < 1.32) {
        const width = ease(lower, -1.32, -0.76)
        skirt(s, s.shipX, s.shipZ, 3.14, 0.94 * width, 0.56 * width, -0.16)
    }
    if (s.y > s.pierY - 1.7) {
        skirt(s, s.pierX, s.pierZ + 0.28, 1.22, 0.76, 0.46)
        skirt(s, s.pierX, s.pierZ - 0.69, 0.32, 0, 0.49)
    }
    const bell = s.y - s.bellY - s.swell * wave(s.bellX, s.bellZ, t)
    if (bell > -0.89 && bell < 2.1) {
        skirt(s, s.bellX, s.bellZ, 0, 0, 1.11 * ease(bell, -0.89, -0.36))
    }
    const reel = s.y - s.kiteY - s.swell * wave(s.kiteX, s.kiteZ, t)
    if (reel > -0.83 && reel < 1.52) {
        skirt(s, s.kiteX, s.kiteZ, 0, 0, 0.82 * ease(reel, -0.83, -0.39))
    }
}

// Called after the stroke, the guide, holds and current, on every fixed tick.
// Resolve a second time where a float can push someone against the shore.
export function clearWater(s: Swim) {
    if (s.time >= finalRun.framing) {
        return
    }
    for (let i = 0; i < 2; i++) {
        floats(s)
        shore(s)
    }
    s.y = Math.max(s.y, s.floor(s.x, s.z) + 0.52)
}
