import { CylinderGeometry, TorusGeometry, Vector3 } from 'three'
import type { Material, Scene } from 'three'

import { ease, tau } from './bay.ts'
import { face } from './grip.ts'
import { blade, marine } from './holiday.ts'
import { strain, tide } from './pace.ts'
import { add, cream, hash, Paint } from './paint.ts'
import type { Swim } from './swim.ts'

const oxide = 0x784832
const pitch = 0x152224
const bronze = 0xb08046
const iron = 0x34514f
const steel = 0xcde2cd

// Local +Z faces the pier. Leave the far end of the frayed painter loose.
export function cove(p: Paint) {
    p.rod(cream, -1.56, -0.4, 0, -2.03, -1.8, -0.68, 0.022)
    p.rod(cream, -2.03, -1.8, -0.68, -3.51, -2.95, -2.15, 0.022)
    for (let i = 0; i < 4; i++) {
        p.rod(i === 1 ? marine : cream, -3.51, -2.95, -2.15, -3.87, -3.04 + i * 0.037, -2.28 - i * 0.058, 0.009)
    }
    for (const sign of [-1, 1]) {
        for (let j = 0; j < 5; j++) {
            const i = j + 9 * sign
            p.rock(
                j % 2 === 1 ? 0x827359 : 0x8c926e,
                -6.82 + hash(i),
                -4.04 + hash(i + 1) * 1.2,
                -4 + sign * (1.96 + j * 0.43),
                1.1,
                1.53 + 0.3 * hash(i - 2),
                1.02,
            )
        }
    }
    p.rock(0x91785e, -6.94, -1.97, -4, 1.48, 0.46, 2.74)
    p.rock(0x456456, -6.98, -3.6, -4, 0.79, 1.9, 2.65)
}
function disc(p: Paint, c: number, r: number, z: number, thickness: number) {
    p.shape(new CylinderGeometry(r, r, thickness, 40).rotateX(Math.PI / 2), c, 0, 0, z - thickness / 2)
}
function scuff(p: Paint, x: number, y: number, z: number, len: number, a: number, c: number, w = 0.006) {
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    p.tri(c, x - dy * w, y + dx * w, z, x + dy * w, y - dx * w, z, x + dx * len, y + dy * len, z)
}
function plate() {
    const p = new Paint()
    p.box(iron, 0, 0, -0.32, 2.27, 2.36, 0.36)
    disc(p, oxide, 1.02, -0.07, 0.15)
    disc(p, pitch, 0.876, -0.06, 0.034)
    disc(p, iron, 0.832, 0, 0.098)
    for (let i = 0; i < 18; i++) {
        const a = (i * tau) / 18
        const x = Math.cos(a) * 0.946
        const y = Math.sin(a) * 0.946
        p.rock(i % 3 ? bronze : iron, x, y, -0.052, 0.046, 0.046, 0.044)
        scuff(p, x, y, -0.068, 0.13 * hash(i + 8), -1.59, pitch, 0.023)
    }
    // Heavy hinges, curved hard stops and an interruption in the buffed track.
    for (const side of [-1, 1]) {
        p.box(oxide, -0.81, side * 0.32, 0.015, 0.32, 0.09, 0.085)
        p.rod(bronze, -0.88, side * 0.32 - 0.106, 0.049, -0.88, side * 0.32 + 0.106, 0.049, 0.058)
        p.box(oxide, 0.814, side * 0.21, 0.024, 0.155, 0.074, 0.072)
        for (let j = -10; j <= 10; j++) {
            const a = j * 0.064
            p.box(
                j % 5 === 0 ? bronze : steel,
                side * 0.346 * Math.cos(a),
                side * 0.346 * Math.sin(a),
                0.002,
                0.028,
                0.026,
                0.004,
                a,
            )
        }
    }
    for (let i = 0; i < 68; i++) {
        const a = hash(i + 11) * tau
        const r = i < 46 ? 0.29 + hash(i) * 0.128 : 0.72 + hash(i) * 0.08
        scuff(
            p,
            r * Math.cos(a),
            r * Math.sin(a),
            0.006,
            0.06 + hash(i) * 0.13,
            a + 1.3 + hash(i * 8) * 1.05,
            i % 4 ? steel : pitch,
        )
    }
    // One more group was started and abandoned.
    for (let i = 0; i < 13; i++) {
        const x = -0.31 + i * 0.044 + Math.floor(i / 5) * 0.036
        if (i % 5 === 4) {
            scuff(p, x - 0.23, -0.499, 0.008, 0.246, -0.42, cream, 0.013)
        } else {
            scuff(p, x, -0.612 + 0.017 * hash(i), 0.008, i === 12 ? 0.056 : 0.127, 1.33 + hash(i) * 0.28, steel, 0.011)
        }
    }
    // Iron bent trying to pry the seam, one blue-striped blade in the sand.
    p.rod(oxide, 0.711, -0.44, 0.037, 0.741, -0.727, 0.21, 0.029)
    p.rod(bronze, 0.741, -0.727, 0.21, 1.02, -1.12, 0.48, 0.026)
    blade(p, -0.82, -1.116, 0.39)
    p.rod(0xbc7847, -0.59, -1.116, 0.39, 0.17, -0.983, 0.21, 0.039)
    for (let i = 0; i < 5; i++) {
        p.tri(
            0xffcf83,
            0.14,
            -0.993,
            0.18 + i * 0.015,
            0.22 + hash(i) * 0.13,
            -0.905 - i * 0.017,
            0.2,
            0.14,
            -0.95,
            0.21,
        )
    }
    p.rod(oxide, 0, 0, 0, 0, 0, face.hub, 0.075)
    return p.geometry()
}
function wheel() {
    const p = new Paint()
    p.shape(new TorusGeometry(0.27, 0.028, 7, 40), bronze, 0, 0, 0)
    for (let i = 0; i < 5; i++) {
        const a = 1.57 + (i * tau) / 5
        p.rod(oxide, 0, 0, 0, Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0, 0.018)
    }
    for (const side of [-1, 1]) {
        for (let i = -4; i <= 4; i++) {
            const a = i * 0.107
            p.rod(
                steel,
                side * 0.27 * Math.cos(a),
                side * 0.27 * Math.sin(a),
                0,
                side * 0.27 * Math.cos(a + 0.11),
                side * 0.27 * Math.sin(a + 0.11),
                0,
                0.031,
            )
        }
    }
    p.rock(bronze, 0, 0, 0, 0.067, 0.067, 0.04)
    p.box(cream, 0, 0.278, 0.016, 0.029, 0.046, 0.037)
    return p.geometry()
}
function scratch() {
    const p = new Paint()
    scuff(p, 0.335, -0.109, 0.011, 0.271, -1.09, cream, 0.011)
    scuff(p, 0.329, -0.128, 0.012, 0.155, -1.14, steel)
    return p.geometry()
}
function grit() {
    const p = new Paint()
    for (let i = 0; i < 54; i++) {
        const x = (hash(i) - 0.5) * 0.73
        const y = 0.35 * hash(i + 19)
        const r = 0.006 + hash(i - 1) * 0.01
        p.tri(i % 3 ? bronze : cream, x, y, 0, x + r, y + r, 0.017, x - r, y + r * 1.2, -0.005)
    }
    return p.geometry()
}
function air() {
    const p = new Paint()
    for (let i = 0; i < 5; i++) {
        const x = Math.cos(i * 2.4) * 0.04
        const y = -0.056 * i
        const r = i === 0 ? 0.032 : 0.014
        p.rock(0x67c3bb, x, y, 0, r, r * 0.87, r)
        p.rock(cream, x - r * 0.41, y + r * 0.39, r * 0.69, r * 0.32, r * 0.3, r * 0.28)
    }
    return p.geometry()
}
function strand() {
    const p = new Paint()
    for (let i = 0; i < 29; i++) {
        const t = i / 28
        const x = Math.sin(t * 5.32) * 0.046 + Math.sin(t * 12) * 0.017
        const r = 0.0007 + 0.003 * Math.sin(t * 3) ** 2
        p.vertex(x - r, 0.38 * t, t * 0.092, 0xe62817)
        p.vertex(x + r, 0.38 * t, t * 0.092, 0xcf2513)
        const j = i * 2
        if (i > 0) {
            p.indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
        }
    }
    return p.geometry()
}

export function hatch(scene: Scene, material: Material) {
    const slab = add(scene, 'ballast', plate(), material)
    const rim = add(slab, 'handwheel', wheel(), material)
    rim.position.z = face.hub
    const nick = add(slab, 'fresh-cut', scratch(), material)
    const sand = add(slab, 'rust', grit(), material)
    const pearls = add(slab, 'trapped-air', air(), material)
    const thread = add(scene, 'thread', strand(), material)
    const ray = new Vector3()
    return {
        ray,
        update(s: Swim) {
            const hand = s.hand
            const drop = ease(s.time, tide.lip, tide.lip + strain.fallS)
            slab.visible = drop < 1 && s.depth > 0.32 && Math.hypot(s.x - face.x, s.z - face.z) < 6.6
            slab.position.set(face.x + drop * 1.64, face.y - 3.8 * drop ** 2, face.z - 0.34 * drop)
            slab.rotation.set(0, Math.PI / 2 + 3.06 * ease(drop, 0, 0.68), drop * 0.75)
            rim.rotation.z = hand.angle
            nick.visible = hand.scar
            const age = hand.age - strain.catchS
            sand.visible = age > 0 && age < 2.25
            if (sand.visible) {
                sand.position.set(hand.tries % 2 === 1 ? 0.45 : -0.45, 0.48 - age * age * 0.44, 0.091 + 0.093 * age)
                sand.scale.set(0.52 + 0.18 * (hand.tries % 4), 1, 1)
            }
            const up = age - 0.55
            pearls.visible = hand.tries >= 2 && up > 0 && up < 2.07
            if (pearls.visible) {
                pearls.position.set(0.19 + 0.049 * Math.sin(up * 6), 0.67 + up * up * 0.54, 0.076 + up * 0.14)
                pearls.scale.setScalar(ease(up, 0, 0.22) * (0.74 + (hand.tries % 3) * 0.31))
            }
            const u = hand.cut
            thread.visible = hand.hurt && u < strain.driftS
            if (thread.visible) {
                thread.position.set(face.x + 0.44 + hand.across, face.y - 0.28 + 0.075 * u, face.z - 0.205 + hand.drift)
                thread.rotation.set(0, Math.PI / 2, -0.31 * Math.sin(u * 1.72))
                thread.scale.set(1 - ease(u, 2, strain.driftS), ease(u, 0, 1.05), 1)
            }
        },
    }
}
