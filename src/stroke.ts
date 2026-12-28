import type { PerspectiveCamera, Mesh, Vector3 } from 'three'

import { ease, tau } from './bay.ts'
import { model } from './model.ts'
import { tide, strain } from './pace.ts'
import { cream, gold, Paint, red } from './paint.ts'
import type { Swim } from './swim.ts'

export const [arm, nails] = await Promise.all([
    model(new URL('./art/arm.bin', import.meta.url)),
    model(new URL('./art/nails.bin', import.meta.url)),
])

export function band() {
    const p = new Paint()
    for (let i = 0; i <= 14; i++) {
        const t = i / 14
        const pad = 0.001 * Math.sin(t * Math.PI)
        const c = i === 1 || i === 2 || i === 11 || i === 12 ? cream : red
        const r = 0.035 + pad + t * 0.003
        for (let j = 0; j < 52; j++) {
            const a = (j * tau) / 52
            const n = i * 52 + j
            const m = i * 52 + ((j + 1) % 52)
            p.vertex(Math.cos(a) * r, Math.sin(a) * (0.028 + t * 0.004 + pad) - 0.001, 0.027 + t * 0.04, c)
            if (i > 0) {
                p.indices.push(n - 52, m - 52, n, m - 52, m, n)
            }
        }
    }
    p.ball(0x9d4a21, 0, 0.03, 0.047, 0.011, 0.002, 0.011)
    p.ball(gold, 0, 0.032, 0.047, 0.01, 0.0032, 0.01)
    p.ball(cream, -0.003, 0.035, 0.044, 0.003, 0.0007, 0.0016)
    return p.geometry()
}

export function nick() {
    const p = new Paint()
    const cut = 0x9a341f
    p.rod(cut, -0.006, -0.027, -0.052, 0.032, -0.032, -0.045, 0.0031)
    p.rod(cut, 0.032, -0.032, -0.045, 0.054, -0.016, -0.064, 0.003)
    p.rod(cut, 0.054, -0.016, -0.064, 0.049, -0.001, -0.061, 0.0032)
    p.rod(cut, 0.049, -0.001, -0.061, 0.039, 0.006, -0.047, 0.0029)
    p.tri(cut, 0.034, 0.011, -0.047, 0.044, 0.006, -0.058, 0.017, 0.017, -0.04)
    return p.geometry()
}

export function reach(
    hand: Mesh,
    cam: PerspectiveCamera,
    s: Swim,
    side: number,
    motion: number,
    palm: Vector3,
    ladder: number,
) {
    const ext = Math.cos(s.stroke * 0.5) * side
    const recovery = Math.sin(s.stroke * 0.5) * side
    const weak = side > 0 && s.hand.hurt
    const power = motion * s.effort * (weak ? 1 - strain.weaker : 1)
    const rest = Math.sin(s.breath + side) * 0.018
    const pulling = ease(s.time, tide.gather, tide.below)
    const drop = ease(s.time, tide.below + 2, tide.dark - 3)
    const height = Math.tan((cam.fov * Math.PI) / 360)
    const portrait = Math.min(1, cam.aspect)
    const distance = (weak ? 0.358 : 0.34) + 0.14 * power * ext + 0.08 * pulling
    const outside = 0.246 - (0.091 * power + 0.054 * pulling) * ext + 0.03 * recovery * power
    const sink = 0.306 + rest + power * recovery * 0.127 - 0.09 * pulling + drop
    const grip = s.hand.grip
    const shift = s.hand.tries > 1 ? 0.1 : -0.09
    const angle = s.hand.angle + shift
    const age = s.clock.timeS - s.arrived
    const press = side > 0 && s.aboard && weak ? ease(age, 0.58, 1.35) * (1 - ease(age, strain.printS, 2.44)) : 0
    const jerk = side > 0 ? s.hand.recoil : 0
    const wobble = s.hand.straining ? motion * s.hand.tension * Math.cos(32 * s.hand.age) * 0.004 : 0
    const normal = 1 - grip - press - ladder
    hand.position.set(
        normal * side * (outside * portrait + (s.holding && side < 0 ? 0.029 : 0.118) * (1 - portrait)) +
            ladder * (palm.x + side * 0.061) +
            side * grip * 0.324 * Math.cos(angle) -
            jerk * 0.075 +
            press * (palm.x + 0.01),
        normal * (s.holding && side < 0 ? 0.106 - sink : -sink) * height +
            ladder * (palm.y - 0.093) +
            grip * (side * 0.27 * Math.sin(angle) - 0.069 + wobble) -
            jerk * 0.085 -
            press * (0.064 - palm.y),
        ladder * (palm.z + 0.117) -
            distance * normal -
            grip * (0.561 + 0.038 * s.hand.tension) +
            jerk * 0.17 -
            press * (-palm.z - 0.063),
    )
    hand.rotation.set(
        normal * (-0.07 - 0.34 * recovery * power + 0.22 * pulling) +
            0.694 * ladder +
            0.45 * grip +
            0.24 * jerk +
            press * 1.25,
        side * ((0.251 + rest) * normal + grip * 0.055) + 0.23 * jerk,
        side * ((-0.28 + power * 0.44 * ext - (weak ? 0.36 : 0)) * normal - (grip + ladder) * 1.451) - jerk * 1.7,
    )
}
