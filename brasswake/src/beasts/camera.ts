import { well } from './well.ts'
import { sow } from './road.ts'
import { clamp } from '../mesh.ts'
import type { View } from '../renderer.ts'
import type { Road } from './field.ts'

// The gate is a cutaway while looking up the lane. Never tilt up to clear its roof.
// Fit the full range of motion, not just today's wrists, so a tell cannot pump the zoom.
export function gateCamera(view: View, road: Road) {
    const ape = road.focus?.body
    if (!ape) return
    const s = road.state
    const hero = s.hero
    const yaw = clamp(s.yaw, -0.16, 0.16)
    const pitch = clamp(s.pitch, 0.12, 0.24)
    const distance = 14
    const mid = (hero.z + ape.z) / 2
    const height = (hero.y + ape.y) / 2 + 2.56
    view.orbit(ape.x, height, mid, yaw, pitch, distance)

    // Reserve the score, lookout and two lines of orders. Use the nearer depth
    // of each extent, including the heel pivot during a fall.
    const half = view.height / 2
    const above = half - (view.height < 580 ? 62 : 118)
    const below = half - (view.height < 580 ? (road.fight ? 94 : 45) : road.fight ? 165 : 246)
    const width = view.width / 2 - 14
    const front = (hero.z - mid) * view.co
    const rise = ape.y + 7.12 - height
    // A fallen visitor follows the downhill paving all the way to the crown.
    const slope = road.down ? Math.max(0, hero.y - road.ground(hero.z + 1.85)) : 0
    const drop = height - hero.y + 0.18 + road.down * slope
    const top = front - 2.25 * view.co - 1.8 * Math.abs(view.si)
    const bottom = front + 0.65 + 1.67 * road.down
    const reach = front - 1.62 - 4.15 * Math.abs(view.si)
    const vertical = (above * (distance + top * view.cp - rise * view.sp)) / (rise * view.cp + top * view.sp)
    const ground = (below * (distance - bottom * view.cp + drop * view.sp)) / (drop * view.cp + bottom * view.sp)
    const across = (width * (distance + reach * view.cp - 2.3 * view.sp)) / (4.15 + Math.abs(view.si) * front)
    const fit = Math.min(vertical, ground, across)
    view.f = Math.max(0.24 * view.height, fit) * clamp(7.1 / s.distance, 0.78, 1)
}

// Frame the landings from below the brow, with room for the longest wingtip,
// the overhead vow, and a player lying downhill. Follow the gap, never the tell.
export function roadCamera(v: View, road: Road) {
    const a = road.audience
    if (!a) return
    const o = a.body
    const { hero, pitch, yaw, distance } = road.state
    if (a.site === well && (road.focus || (road.seen && !road.state.walking))) {
        // Frame the low axle and the paving. Even the highest phone crop
        // loses the rim. A blow can move the ground a few pixels at most.
        const shock = a.still ? 0 : a.shake
        // The marks only ask for gaps 1–3. Keep the boots above the
        // orders even if a traveller backs all the way to the last stone.
        const extra = Math.max(0, hero.z - o.z - 5)
        const h = road.fight ? 2.46 - extra * 0.43 - road.down * 0.55 : 1.78
        v.orbit(o.x + 0.023 * shock, o.y + h + 0.045 * shock, o.z + 2.4, -0.14, 0.156, 15)
        v.f = Math.min(v.width * 1.88, v.height * 1.06)
        return
    }
    if (a.site === sow && (road.focus || (road.seen && !road.state.walking))) {
        const fight = !!road.fight
        const angle = road.focus ? clamp(yaw, 0.31, 0.59) : 0.52
        const h = fight ? 1.08 : 0.47
        v.orbit(sow.x - 2.08, o.y + h, 0, angle, fight ? 0.3 : 0.24, 15)
        v.f =
            Math.min(v.width * 1.4, v.height * (fight ? 1.36 : 1.47)) *
            (road.focus ? clamp(7.5 / distance, 0.81, 1) : 1)
        return
    }
    if (!road.focus) {
        // Free walkers can stop beside a site without having used the sign or map.
        if (road.destination ? a.site.id === 'ape' : !road.seen || road.state.walking) return
        const dz = o.z - hero.z
        const dx = o.x - hero.x
        const heading = Math.atan2(dx, -dz)
        const gap = Math.hypot(dx, dz)
        v.orbit(
            hero.x + dx * 0.39,
            (hero.y + o.y) * 0.5 + 2.32,
            hero.z + dz * 0.39,
            heading - 0.13,
            0.11,
            12 + gap * 0.42,
        )
        v.f = Math.min(v.width * 1.18, v.height * 0.75)
        return
    }
    const front = (hero.z - o.z) / 2
    const tilt = clamp(pitch, 0.09, 0.21)
    const angle = clamp(yaw, -0.29, 0.26)
    const h = road.fight ? 3.02 : 2.14
    const d = 15
    v.orbit(o.x, (hero.y + o.y) * 0.5 + h, o.z + front, angle, tilt, d)
    const half = v.height / 2
    const up = half - (v.height < 580 ? 65 : 126)
    const down = half - (v.height < 580 ? (road.fight ? 98 : 42) : road.fight ? 159 : 238)
    const top = front - 2.1
    const bottom = front + 0.55 + road.down * 1.75
    const peak = 7.35 - h
    const upper = (up * (d + top * v.cp - peak * v.sp)) / (peak * v.cp + top * v.sp)
    const lower = (down * (d - bottom * v.cp + h * v.sp)) / ((h + 0.07) * v.cp + bottom * v.sp)
    const span = a.site.id === '2' ? 4.72 : 3.92
    const across = ((v.width / 2 - 12) * (d + front - 1.85)) / (span + Math.abs(v.si) * front)
    v.f = Math.min(upper, lower, across) * clamp(7.5 / distance, 0.8, 1)
}
