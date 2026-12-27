import type { Attempt } from './attempts.ts'
import { clamp, delta, ease } from './bay.ts'
import { strain, tide } from './pace.ts'
import type { Swim } from './swim.ts'

// The rock face runs north-south. There is no latch state. All travel is elastic.
export const face = { x: -20, y: -3.08, z: 8, hub: 0.22 }
const loose = [0.044, 0.08, 0.115, 0.23, 0.072, 0.139, 0.096]
export class Grip {
    readonly prints = new Set<Attempt>()
    tries = 0
    scar = false
    cut = -Infinity
    age = Infinity
    drift = 0
    across = 0
    get straining() {
        return this.age < strain.haulS
    }
    get hurt() {
        return this.cut >= 0
    }
    get grip() {
        return ease(this.age, 0.32, strain.catchS) * (1 - ease(this.age, strain.slipS + 0.06, strain.haulS))
    }
    get tension() {
        return ease(this.age, strain.catchS, strain.latchS) * (1 - ease(this.age, strain.slipS, strain.slipS + 0.18))
    }
    get angle() {
        const slack = loose[this.tries - 1] ?? 0.09 + 0.045 * Math.cos(this.tries * 2.75)
        const notch = 0.7 + 0.3 * ease(this.age, strain.latchS - 0.04, strain.latchS + 0.09)
        return -this.tension * slack * notch
    }
    get recoil() {
        return ease(this.cut, 0, 0.09) * (1 - ease(this.cut, 0.1, 0.87))
    }
    close(s: Swim) {
        return (
            s.time < tide.lip &&
            s.depth > 0.65 &&
            s.x > face.x &&
            Math.hypot(s.x - face.x, s.z - face.z, s.y - face.y) < 5.25 &&
            !s.trip &&
            !s.attached
        )
    }
    facing(s: Swim) {
        const angle = Math.atan2(face.x - s.x, s.z - face.z)
        return (
            this.close(s) &&
            Math.abs(delta(s.yaw - angle)) < 0.59 &&
            Math.abs(s.pitch - Math.atan2(face.y - s.y, Math.hypot(face.x - s.x, s.z - face.z))) < 0.72
        )
    }
    take(s: Swim) {
        if (!this.close(s) || this.straining || s.catching || s.air < 0.25) {
            return false
        }
        s.release()
        s.diving = true
        this.tries++
        this.age = 0
        return true
    }
    update(s: Swim, flowX: number, flowZ: number) {
        const dt = s.clock.stepS
        if (this.hurt && s.attached === 'boat' && s.clock.timeS - s.arrived >= strain.printS) {
            this.prints.add('boat')
        }
        this.cut += dt
        if (this.cut < strain.driftS && this.hurt) {
            this.across += dt * flowX
            this.drift += dt * flowZ
        }
        if (s.time >= tide.lip || !s.diving || s.catching || s.trip || s.attached) {
            if (this.age < strain.slipS) {
                this.tries--
            }
            this.age = Infinity
        }
        if (
            s.time < tide.lip &&
            s.x < face.x + 0.88 &&
            s.x > face.x - 1.5 &&
            Math.abs(s.z - face.z) < 1.36 &&
            s.y < -1.72
        ) {
            s.x = face.x + 0.88
        }
        if (!this.straining) {
            // Hover at working depth between efforts, including on a return dive.
            if (s.diving && !s.catching && this.facing(s) && s.y < face.y && s.x < face.x + 3.7) {
                s.vy = 0
                s.y += (face.y - s.y) * dt * 6
            }
            return
        }
        const before = this.age
        this.age += dt
        if (before < strain.slipS && this.age >= strain.slipS) {
            this.scar = true
            if (this.tries === strain.tearOn) {
                this.cut = 0
            }
        }
        s.air = clamp(s.air - (dt * strain.extraAir) / strain.haulS)
        const flex = 0.035 * this.tension + 0.005 * this.tension * Math.sin(this.age * 29)
        const distance = 1.58 - 0.71 * this.grip + flex + 0.13 * this.recoil
        const k = dt * 8
        s.x += (face.x + distance - s.x) * k
        s.y += (face.y + 0.061 - flex - s.y) * k
        s.z += (face.z - s.z) * k
        s.vx = 0
        s.vy = 0
        s.vz = 0
        s.look(k * delta(-Math.PI / 2 - s.yaw), k * (-0.06 - s.pitch))
    }
}
