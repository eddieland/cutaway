import { PlaneGeometry, CylinderGeometry, TorusGeometry, Vector3 } from 'three'
import type { Material, Scene } from 'three'

import { ease, tau, wave } from './bay.ts'
import { face } from './grip.ts'
import { crag } from './hills.ts'
import { blade, marine } from './holiday.ts'
import { strain, tide } from './pace.ts'
import { add, cream, hash, Paint } from './paint.ts'
import type { Swim } from './swim.ts'

const oxide = 0x784832
const pitch = 0x152224
const bronze = 0xb08046
const iron = 0x34514f
const steel = 0xbac8b2

// The frayed painter bows up just beyond the ninth hoop. A short length
// of polished swage is exposed between two turns of dark whipping. The
// loose end still trails off into the notch, level with the wheel.
function painter() {
    const p = new Paint()
    const collar = new CylinderGeometry(0.062, 0.062, 0.184, 24).rotateZ(Math.PI / 2)
    p.shape(collar, 0xc0cdd3, 0, 0, 0)
    for (let i = 0; i < p.positions.length; i += 3) {
        const y = p.positions[i + 1] ?? 0
        const z = p.positions[i + 2] ?? 0
        const sun = 1 + 3.6 * Math.exp(-((y - 0.019) ** 2 + (z + 0.057) ** 2) * 2480)
        for (let k = i; k < i + 3; k++) {
            p.pigment[k] = (p.pigment[k] ?? 0) * sun
        }
    }
    for (const end of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
            const x = end * (0.088 + k * 0.018)
            p.rod(k === 0 ? steel : pitch, x, 0, 0, x + end * 0.019, 0, 0, 0.061 - k * 0.004)
        }
    }
    const line = (a: Vector3, b: Vector3, c: Vector3) => {
        let last = a
        for (let j = 1; j <= 32; j++) {
            const x = j / 32
            const next = a.clone().lerp(b, x).lerp(b.clone().lerp(c, x), x)
            p.rod(j % 6 === 4 ? marine : cream, last.x, last.y, last.z, next.x, next.y, next.z, 0.032)
            last = next
        }
    }
    line(new Vector3(0.14, 0, 0), new Vector3(0.67, -0.04, 0.44), new Vector3(-0.79, -0.4, 2.36))
    line(new Vector3(-0.14, 0, 0), new Vector3(-1.57, -0.38, -0.92), new Vector3(-3.18, -2.95, -0.53))
    for (let i = 0; i < 5; i++) {
        p.rod(i === 1 ? marine : cream, -3.18, -2.95, -0.53, -3.66, -3.09 + i * 0.049, -0.59 - i * 0.045, 0.011)
    }
    return p.geometry().translate(0, 3, 0)
}

export function cove() {
    const p = new Paint()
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
    crag(p, -6.94, -1.87, -4, 1.46, 0.49, 2.74, 0x91785e)
    for (let i = 0; i < 48; i++) {
        const r = 0.132 + 0.224 * hash(i + 77)
        const angle = i * 2.4
        const edge = 1.36 + hash(i + 14) * 0.44
        const z = -4 + Math.cos(angle) * edge
        const y = -3.08 + Math.sin(angle) * edge
        const x = -6.051 + hash(i + 0.52) * 0.31
        crag(p, x, y, z, 0.41, r, r * 1.36, i % 2 ? 0x83815d : 0x61744b)
    }
    // The old round casting is mortared directly into the ledge. Small
    // slips of stone overlap its rim without hiding the oar below.
    for (let i = 0; i < 66; i++) {
        const a = i * 2.4
        const r = 1.16 + 0.17 * hash(i + 20)
        const b = 0.131 + 0.11 * hash(3 * i)
        const y = -3.08 + r * Math.sin(a)
        const z = -4 + r * Math.cos(a)
        const x = -6.12 + hash(i) * 0.14
        crag(p, x, y, z, b * 1.1, b, b * 1.27, i % 3 ? 0x907656 : 0x677044)
        for (let j = 0; j < 4; j++) {
            const size = 0.018 + hash(i * 16 + j) * 0.046
            const v = z + 0.19 * (hash(i * 2.34 + j) - 0.5)
            p.rock(j % 2 ? 0x708036 : 0x294938, x + b, y + 0.069 * Math.sin(i + j), v, size, size * 1.72, size)
        }
    }
    p.rock(0x456456, -7.11, -3.6, -4, 0.71, 1.9, 2.65)
    return p.geometry()
}
function disc(p: Paint, c: number, r: number, z: number, thickness: number) {
    p.shape(new CylinderGeometry(r, r, thickness, 40).rotateX(Math.PI / 2), c, 0, 0, z - thickness / 2)
}
function scuff(p: Paint, x: number, y: number, z: number, len: number, a: number, c: number, w = 0.006) {
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    const start = p.positions.length / 3
    for (let j = 0; j <= 7; j++) {
        const k = start + j * 3
        const fraction = j / 7
        const width = w * (0.19 + 0.67 * Math.sin(Math.PI * fraction) ** 0.4)
        const shift = w * (hash(x * 131 + y * 23 + j) - 0.5) * 0.62
        const u = x + dx * len * fraction - dy * shift
        const v = y + dy * len * fraction + dx * shift
        p.vertex(u - dy * width, v + dx * width, z, c, 0.92)
        p.vertex(u, v, z + 0.0013, c, 0.82)
        p.vertex(u + dy * width, v - dx * width, z, pitch)
        if (j > 0) {
            p.indices.push(k - 3, k - 2, k, k, k - 2, k + 1, k - 2, k - 1, k + 1, k + 1, k - 1, k + 2)
        }
    }
}
function casting(p: Paint) {
    for (const [r, z, thickness, c] of [
        [1.022, -0.072, 0.019, bronze],
        [0.888, -0.053, 0.011, iron],
        [0.818, -0.002, 0.014, bronze],
        [0.749, 0.002, 0.006, oxide],
        [0.141, 0.021, 0.015, bronze],
    ] as const) {
        p.shape(new TorusGeometry(r, thickness, 12, 104), c, 0, 0, z)
    }
    disc(p, oxide, 0.146, 0.021, 0.09)
    disc(p, pitch, 0.111, 0.036, 0.05)
    disc(p, bronze, 0.095, 0.049, 0.08)
    for (let i = 0; i < 6; i++) {
        const a = (tau * i) / 6
        const x = Math.cos(a)
        const y = Math.sin(a)
        p.rod(iron, x * 0.115, y * 0.115, 0.018, x * 0.115, y * 0.115, 0.031, 0.016)
        p.rod(oxide, x * 0.138, y * 0.138, 0, x * 0.302, y * 0.302, 0, 0.021)
    }
    for (let i = 0; i < 300; i++) {
        const a = i * 2.4 + 0.67 * Math.sin(i * 1.683)
        const r = 0.892 + hash(i * 0.57) * 0.24
        const x = r * Math.cos(a)
        const y = r * Math.sin(a)
        if (Math.sin(a * 6) < 0.09 || (y < -1.01 && x < 0.15)) {
            continue
        }
        const z = r > 1.028 ? -0.139 : -0.066
        const w = 0.009 + hash(i + 2.74) ** 2 * 0.027
        p.rock(i % 2 ? 0x6a875e : 0x2f5b48, x, y, z, w * 2, w * 1.83, w * 0.73)
        if (i % 3) {
            p.rod(i % 2 ? 0xd5c6a1 : 0xa98e62, x, y, z, x, y, z + w * 1.21, w)
            p.rod(0x443523, x, y, z + w, x, y, z + w * 1.27, w * 0.58)
        }
    }
    for (let i = 0; i < 12; i++) {
        const a = 0.33 + i * 2.4
        const x = Math.cos(a)
        const y = Math.sin(a)
        const r = 0.69 + hash(i + 7.59) * 0.058
        scuff(p, x * r, y * r, 0.0021, 0.05 + hash(i) * 0.206, -1.56 + hash(i + 7) * 0.23, oxide, 0.014)
    }
    for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
            const x = -0.965 + i * 0.095
            p.rod(bronze, x, side * 0.32, 0.047, x, side * 0.32, 0.073, 0.023)
        }
        for (let i = -2; i <= 2; i++) {
            const y = side * 0.32 + i * 0.045
            p.rod(i % 2 ? iron : oxide, -0.88, y - 0.014, 0.049, -0.88, y + 0.014, 0.049, 0.06)
        }
    }
    // This face is visible only as the entire casting turns over.
    for (let i = -2; i <= 2; i++) {
        const rib = 2 * Math.sqrt(1.074 - (i * 0.405) ** 2)
        p.box(iron, i * 0.405, 0, -0.524, 0.102, rib, 0.078)
        p.box(iron, 0, i * 0.406, -0.503, rib, 0.078, 0.066)
    }
}
function plate() {
    const p = new Paint()
    disc(p, iron, 1.059, -0.139, 0.36)
    disc(p, oxide, 1.079, -0.409, 0.033)
    disc(p, oxide, 1.02, -0.07, 0.15)
    disc(p, pitch, 0.876, -0.06, 0.034)
    disc(p, iron, 0.832, 0, 0.098)
    casting(p)
    for (let i = 0; i < 18; i++) {
        const a = (i * tau) / 18
        const x = Math.cos(a) * 0.946
        const y = Math.sin(a) * 0.946
        p.rod(iron, x, y, -0.077, x, y, -0.056, 0.061)
        p.rod(i % 3 ? bronze : iron, x, y, -0.063, x, y, -0.022, 0.043)
        p.rod(oxide, x, y, -0.022, x, y, -0.017, 0.021)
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
                0.019,
                0.025,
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
    p.shape(new TorusGeometry(0.27, 0.028, 22, 144), bronze, 0, 0, 0)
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
    disc(p, oxide, 0.076, 0.029, 0.068)
    disc(p, bronze, 0.067, 0.038, 0.043)
    disc(p, iron, 0.052, 0.045, 0.019)
    p.rod(bronze, 0, 0, 0.04, 0, 0, 0.069, 0.035)
    p.rod(pitch, 0, 0, 0.067, 0, 0, 0.071, 0.016)
    for (let i = 0; i < 8; i++) {
        const a = (tau * i) / 8
        p.ball(steel, Math.cos(a) * 0.061, Math.sin(a) * 0.061, 0.039, 0.006)
    }
    for (const sign of [-1, 1]) {
        for (const end of [-1, 1]) {
            const a = sign * 0.54
            const b = sign * 0.59
            p.rod(
                oxide,
                end * 0.27 * Math.cos(a),
                0.27 * Math.sin(a),
                0,
                end * 0.27 * Math.cos(b),
                0.27 * Math.sin(b),
                0,
                0.035,
            )
        }
    }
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
    for (let i = 0; i < 82; i++) {
        const x = (hash(i) - 0.5) * 0.73
        const y = 0.35 * hash(i + 19)
        const r = 0.006 + hash(i - 1) * 0.01
        p.rock(i % 3 ? bronze : cream, x, y, 0, r * 0.69, r * 0.62, r * 0.536)
    }
    return p.geometry()
}
function air() {
    const p = new Paint()
    for (let i = 0; i < 5; i++) {
        const x = Math.cos(i * 2.4) * 0.04
        const y = -0.056 * i
        const r = i === 0 ? 0.032 : 0.014
        p.ball(0x67c3bb, x, y, 0, r, r * 0.87, r)
        p.ball(cream, x - r * 0.41, y + r * 0.39, r * 0.69, r * 0.32, r * 0.3, r * 0.28)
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

export function hatch(scene: Scene, material: Material, patina: Material, glimmer: Material) {
    const line = add(scene, 'painter', painter(), material)
    line.position.set(-14.77, -3, 9.64)
    const flare = add(line, 'reflection', new PlaneGeometry(0.82, 0.49), glimmer)
    flare.position.set(0, 3.046, -0.063)
    flare.rotation.y = 2.78
    flare.renderOrder = 4
    const slab = add(scene, 'ballast', plate(), patina)
    const rim = add(slab, 'handwheel', wheel(), patina)
    rim.position.z = face.hub
    const nick = add(slab, 'fresh-cut', scratch(), material)
    const sand = add(slab, 'rust', grit(), material)
    const pearls = add(slab, 'trapped-air', air(), material)
    const thread = add(scene, 'thread', strand(), material)
    const ray = new Vector3()
    return {
        ray,
        line,
        flare,
        update(s: Swim) {
            const hand = s.hand
            const drop = ease(s.time, tide.lip, tide.lip + strain.fallS)
            const distance = Math.hypot(s.x - face.x, s.z - face.z)
            line.visible = drop < 1 && distance < 20
            flare.visible = s.depth < 0.1 && distance < 13 && drop === 0
            if (line.visible) {
                const bob = wave(line.position.x, line.position.z, s.clock.timeS) * s.swell
                line.scale.y = 1 + (bob + 0.017) / 3
                line.position.y = -3 - 5 * drop
            }
            slab.visible = drop < 1 && s.depth > 0.18 && distance < 9.25
            slab.position.set(
                face.x + Math.sin(drop * Math.PI) * 0.59,
                face.y - 4.88 * drop ** 3.39,
                face.z - 2.64 * drop,
            )
            slab.rotation.set(0, Math.PI / 2 + 3.06 * ease(drop, 0, 0.437), drop * 0.57)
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
