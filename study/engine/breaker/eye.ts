import { keepOut, STEP_S } from './core/rider.ts'
import { smooth } from './core/wave.ts'
import type { Ride } from './room.ts'

// Breaker main.ts 304–315, 383–424. Advance the rig on simulation ticks so presentation rate cannot change the view.
export class Eye {
    readonly at = { x: 0, y: 0, z: 0 }
    readonly up = { x: 0, y: 1, z: 0 }
    readonly aim = { x: 0, y: 0, z: 0 }
    readonly north = { x: 0, y: 1, z: 0 }
    fov = 80
    dip = 0
    move(ride: Ride) {
        const { rider: r, lean } = ride
        const { at, up, aim, north } = this
        const wet = r.contact
        const follow = STEP_S * 9
        up.x += (r.nx * wet - up.x) * follow
        up.y += (r.ny * wet + 1 - wet - up.y) * follow
        up.z += (r.nz * wet - up.z) * follow
        this.dip = r.landed > 3 ? Math.min(0.75, r.landed * 0.03) : this.dip * Math.exp(-STEP_S * 7)
        const height = (1.35 - this.dip) / Math.max(0.2, Math.hypot(up.x, up.y, up.z))
        const speed = Math.hypot(r.vx, r.vy, r.vz)
        const shake = smooth(150, -40, r.x - r.breakX) * 0.09 + smooth(60, 110, speed) * 0.02
        at.x = r.x + up.x * height - (r.vx / Math.max(1, speed)) * 0.55
        at.y = r.y + up.y * height + 0.25 + Math.sin(r.timeS * 31) * shake
        at.z = r.z + up.z * height + Math.sin(r.timeS * 42.47) * shake
        keepOut(r, at, 0.85)
        const pitch = Math.atan2(r.vy, r.vx) * 0.62 - 0.07
        const yaw = Math.atan2(r.vz, r.vx) + lean * 0.36
        aim.x = at.x + Math.cos(yaw) * Math.cos(pitch)
        aim.y = at.y + Math.sin(pitch)
        aim.z = at.z + Math.sin(yaw) * Math.cos(pitch)
        north.x = up.x * 0.42 * wet
        north.y = 1 + up.y * 0.42 * wet
        north.z = up.z * 0.42 * wet
        this.fov += (74 + 30 * smooth(30, 100, speed) - this.fov) * STEP_S * 4
    }
}
