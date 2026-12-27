import type { PerspectiveCamera, Mesh } from 'three'

import { ease, tau } from './bay.ts'
import { tide, strain } from './pace.ts'
import { cream, gold, Paint, red } from './paint.ts'
import type { Swim } from './swim.ts'

// Sections from the elbow to the fingertips of a 1.75 m swimmer. The thumb
// is on the inside, and the fingers curl progressively towards the palm.
const skin = 0xf39963
export function arm(side: number, marked = false) {
    const p = new Paint()
    function section(z: number, y: number, w: number, h: number, color: number, join = true) {
        const start = p.positions.length / 3
        for (let k = 0; k < 12; k++) {
            const a = (k * tau) / 12
            p.vertex(Math.cos(a) * w, y + Math.sin(a) * h, z, color)
            if (join) {
                const i = start + k
                const j = start + ((k + 1) % 12)
                p.indices.push(i - 12, i, j, j, j - 12, i - 12)
            }
        }
    }
    section(0.29, 0, 0.051, 0.05, skin, false)
    section(0.17, 0, 0.046, 0.04, skin)
    section(0.022, 0, 0.032, 0.025, skin)
    section(-0.018, -0.002, 0.036, 0.023, skin)
    section(-0.071, -0.006, 0.044, 0.021, skin)
    section(-0.095, -0.011, 0.041, 0.015, skin)
    section(-0.105, -0.014, 0.025, 0.009, skin)
    if (side < 0) {
        section(0.069, 0, 0.041, 0.034, red, false)
        section(0.04, 0, 0.039, 0.031, red)
        section(0.038, 0, 0.039, 0.031, cream)
        section(0.032, 0, 0.038, 0.03, cream)
        section(0.031, 0, 0.038, 0.03, red)
        section(0.023, 0, 0.033, 0.026, red)
        p.drum(gold, 0, 0.032, 0.053, 0.014, 0.015, 0.006)
    }
    for (let j = 0; j < 4; j++) {
        const x = (j - 1.5) * 0.02 * side
        const tip = x * 1.29
        const end = -0.181 + 0.007 * (j - 1) ** 2
        const mid = (end - 0.09) * 0.5
        const r = 0.0105 - j * 0.00065
        p.rod(skin, x, -0.011, -0.085, tip, -0.016, mid, r * 1.08)
        p.ball(skin, tip, -0.016, mid, r * 1.03)
        p.rod(skin, tip, -0.016, mid, tip * 1.02, -0.028, end, r)
        p.ball(skin, tip * 1.02, -0.028, end, r)
    }
    p.rod(skin, -side * 0.023, -0.004, -0.034, -side * 0.056, -0.017, -0.077, 0.017)
    p.ball(skin, -side * 0.056, -0.017, -0.077, 0.016)
    p.rod(skin, -side * 0.056, -0.017, -0.077, -side * 0.069, -0.03, -0.104, 0.013)
    p.ball(skin, -side * 0.069, -0.03, -0.104, 0.013)
    if (marked) {
        // From the palm across the crease at the base of the thumb.
        const cut = 0x982415
        p.rod(cut, 0.011, -0.026, -0.061, -0.039, -0.02, -0.048, 0.0038)
        p.rod(cut, -0.039, -0.02, -0.048, -0.052, -0.004, -0.066, 0.004)
        p.rod(cut, -0.052, -0.004, -0.066, -0.032, 0.01, -0.055, 0.0038)
        p.tri(cut, -0.034, 0.011, -0.051, -0.04, 0.006, -0.065, -0.015, 0.018, -0.042)
    }
    return p.geometry()
}

export function reach(hand: Mesh, cam: PerspectiveCamera, s: Swim, side: number, motion: number) {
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
    const outside = 0.246 - (0.073 * power + 0.054 * pulling) * ext + 0.03 * recovery * power
    const sink = 0.33 + rest + power * recovery * 0.117 - 0.09 * pulling + drop
    const grip = s.hand.grip
    const shift = s.hand.tries > 1 ? 0.1 : -0.09
    const angle = s.hand.angle + shift
    const age = s.clock.timeS - s.arrived
    const press = side > 0 && s.aboard && weak ? ease(age, 0.58, 1.35) * (1 - ease(age, strain.printS, 2.44)) : 0
    const jerk = side > 0 ? s.hand.recoil : 0
    const wobble = s.hand.straining ? motion * s.hand.tension * Math.cos(32 * s.hand.age) * 0.004 : 0
    const normal = 1 - grip - press
    hand.position.set(
        normal * side * (outside * portrait + (s.holding && side < 0 ? 0.029 : 0.118) * (1 - portrait)) +
            side * grip * 0.259 * Math.cos(angle) -
            jerk * 0.075 +
            press * 0.201,
        normal * (s.holding && side < 0 ? 0.106 - sink : -sink) * height +
            grip * (side * 0.27 * Math.sin(angle) - 0.085 + wobble) -
            jerk * 0.085 -
            press * 0.058,
        -distance * normal - grip * (0.592 + 0.026 * s.hand.tension) + jerk * 0.17 - press * 0.575,
    )
    hand.rotation.set(
        normal * (-0.07 - 0.34 * recovery * power + 0.22 * pulling) + 0.61 * grip + 0.24 * jerk + press * 0.88,
        side * ((0.19 + rest) * normal - grip * 0.08) + 0.23 * jerk,
        side * ((-0.28 + power * 0.44 * ext - (weak ? 0.36 : 0)) * normal - grip * 0.35) - jerk * 1.7,
    )
}
