import type { PerspectiveCamera, Mesh } from 'three'

import { tide } from './pace.ts'
import { cream, gold, Paint, red } from './paint.ts'
import { ease, tau } from './swim.ts'
import type { Swim } from './swim.ts'

// Sections from the elbow to the fingertips of a 1.75 m swimmer. The thumb
// is on the inside, and the fingers curl progressively towards the palm.
const skin = 0xf39963
export function arm(side: number) {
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
    return p.geometry()
}

export function reach(hand: Mesh, cam: PerspectiveCamera, s: Swim, side: number, motion: number) {
    const ext = Math.cos(s.stroke * 0.5) * side
    const recovery = Math.sin(s.stroke * 0.5) * side
    const power = motion * s.effort
    const rest = Math.sin(s.breath + side) * 0.018
    const pulling = ease(s.time, tide.gather, tide.below)
    const drop = ease(s.time, tide.below + 2, tide.dark - 3)
    const height = Math.tan((cam.fov * Math.PI) / 360)
    const portrait = Math.min(1, cam.aspect)
    const distance = 0.34 + 0.14 * power * ext + 0.08 * pulling
    const outside = 0.246 - (0.073 * power + 0.054 * pulling) * ext + 0.03 * recovery * power
    const sink = 0.33 + rest + power * recovery * 0.117 - 0.09 * pulling + drop
    hand.position.set(
        side * (outside * portrait + (s.holding && side < 0 ? 0.029 : 0.118) * (1 - portrait)),
        (s.holding && side < 0 ? 0.106 - sink : -sink) * height,
        -distance,
    )
    hand.rotation.set(
        -0.07 - 0.34 * recovery * power + 0.22 * pulling,
        side * (0.19 + rest),
        side * (-0.28 + power * 0.44 * ext),
    )
}
