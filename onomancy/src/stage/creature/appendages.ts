import type { Vector3 } from 'three'
import { Color } from 'three'

import { clamp01, lerp, smoothstep } from '../core/rng.ts'
import type { EarId } from '../looks/looks.ts'
import { SIDES, v3, nth } from './frame.ts'
import { blend, holdOne, holdTwo, sheet, tone, tube } from './mesh-buffer.ts'
import type { Kit } from './parts.ts'
import { curve, holdAt, segments } from './parts.ts'
import type { Hold } from './skinning.ts'
import { tuft } from './tufts.ts'

/** Ears, horns, tails, and what is on the ends of the toes. */

interface EarShape {
    /** In skull radii. */
    long: number
    wide: number
    /** Where on the skull: around from the front, and up. */
    turn: number
    up: number
    /** Which way it goes, for the left ear: out, up, forward. Then where it bends to by the tip. */
    to: [number, number, number]
    tip: [number, number, number]
    /** Half width along its length, 0 to 1. */
    outline: (t: number) => number
    cup: number
    /** How much its opening faces forward and not outward. */
    ahead: number
}

const rounded = (t: number): number => Math.sqrt(Math.max(0, 1 - (t * 1.18 - 0.18 - 0.32) ** 2 / 0.4624))

const EARS: Record<Exclude<EarId, 'none'>, EarShape> = {
    round: {
        long: 0.62,
        wide: 0.36,
        turn: 1.2,
        up: 0.82,
        to: [0.62, 0.8, 0],
        tip: [0.35, 1, 0.12],
        outline: rounded,
        cup: 0.42,
        ahead: 0.85,
    },
    long: {
        long: 1.35,
        wide: 0.24,
        turn: 0.95,
        up: 1.12,
        to: [0.3, 1, -0.12],
        tip: [0.65, 0.7, -0.3],
        outline: (t) => Math.sin(Math.PI * clamp01(0.14 + t * 0.86) ** 0.85) ** 0.75,
        cup: 0.6,
        ahead: 0.8,
    },
    droop: {
        long: 1.05,
        wide: 0.33,
        turn: 1.4,
        up: 0.72,
        to: [0.95, 0.22, 0.05],
        tip: [0.05, -1.2, 0.22],
        outline: (t) => 0.52 + 0.48 * Math.sin(Math.PI * clamp01(t * 0.72 + 0.02)) - 0.9 * smoothstep(0.82, 1.02, t),
        cup: 0.12,
        ahead: 0.3,
    },
    tuft: {
        long: 0.72,
        wide: 0.32,
        turn: 1,
        up: 0.92,
        to: [0.5, 0.95, 0.05],
        tip: [0.4, 1, 0],
        outline: (t) => (1 - t) ** 0.7 * (0.82 + 0.4 * t),
        cup: 0.5,
        ahead: 0.75,
    },
    fin: {
        long: 0.72,
        wide: 0.42,
        turn: 1.5,
        up: 0.32,
        to: [1, 0.3, -0.35],
        tip: [0.9, 0.35, -0.8],
        outline: (t) => 0.3 + 0.7 * smoothstep(0, 0.7, t),
        cup: 0.16,
        ahead: 0.75,
    },
    leaf: {
        long: 0.98,
        wide: 0.3,
        turn: 1.35,
        up: 0.6,
        to: [1, 0.35, -0.12],
        tip: [1, -0.15, -0.2],
        outline: (t) => Math.sin(Math.PI * clamp01(0.1 + t * 0.9) ** 0.72) ** 0.9,
        cup: 0.4,
        ahead: 0.85,
    },
}

export function addEars(kit: Kit): number[][] {
    const { looks, head, b, frame, rng, painter, skin, tufts, life } = kit
    if (looks.ears === 'none') {
        return []
    }
    const type = looks.ears
    const shape = EARS[type]
    const { paints } = painter
    const R = head.radius
    const joints: number[][] = []
    const small = frame.figure.face.ears * (1 - life.baby * 0.18) * rng.range(0.86, 1.18)
    const notched = rng.chance(0.4) ? rng.pick(SIDES) : 0
    const bent = rng.chance(0.42) ? rng.pick(SIDES) : 0
    const splay = rng.range(-0.12, 0.16)
    for (const side of SIDES) {
        const { at, normal } = head.anchor(side * shape.turn, shape.up)
        const long = shape.long * R * small * (side === bent ? 0.97 : 1)
        const wide = shape.wide * R * small
        const mirror = (d: [number, number, number]): Vector3 => v3(d[0] * side, d[1], d[2]).normalize()
        const to = mirror(shape.to)
            .add(v3(side * splay, 0, 0))
            .lerp(normal, 0.12)
            .normalize()
        const tip = mirror(shape.tip)
        // The second one to stand up never quite does.
        if (side === bent && type !== 'droop') {
            tip.add(v3(side * 0.75, -0.95, 0.35)).normalize()
        }
        const base = at.clone().addScaledVector(normal, -0.07 * R)
        const steps = segments(kit, 12, 7)
        const spine: Vector3[] = [base]
        for (let i = 1; i <= steps; i++) {
            const t = i / steps
            const dir = to
                .clone()
                .lerp(tip, smoothstep(0.1, 1, t))
                .normalize()
            spine.push(spine[i - 1].clone().addScaledVector(dir, long / steps))
        }
        const tag = side > 0 ? 'left' : 'right'
        const j1 = b.joint(`ear-${tag}-1`, frame.head, base)
        const j2 = b.joint(`ear-${tag}-2`, j1, spine[Math.round(steps * 0.48)])
        joints.push([j1, j2])
        const face = v3(side * (1 - shape.ahead), 0.05, shape.ahead).normalize()
        const outside = painter.at(at, normal, holdAt(kit, at).region, new Color())
        const dipped = looks.pattern === 'socks' || looks.pattern === 'mask' || looks.seed % 3 === 0
        const rim = blend(outside, paints.dark, 0.12)
        const inside =
            type === 'leaf' ? blend(paints.accent, paints.belly, 0.25) : blend(paints.flesh, paints.belly, 0.28)
        const columns = segments(kit, 7, 5)
        const furry = looks.coat === 'plush' || looks.coat === 'shaggy' || looks.coat === 'downy'
        const nick = rng.range(0.45, 0.68)
        const nickSide = rng.pick(SIDES)
        sheet(skin, steps, columns * 2, true, (i, j) => {
            const t = i / steps
            const front = j <= columns
            const s = front ? (j / columns) * 2 - 1 : 1 - ((j - columns) / columns) * 2
            const dir = spine[Math.min(steps, i + 1)]
                .clone()
                .sub(spine[Math.max(0, i - 1)])
                .normalize()
            const across = dir.clone().cross(face).normalize()
            const open = across.clone().cross(dir).normalize()
            let half = wide * Math.max(0.03, shape.outline(t))
            if (side === notched && s * nickSide > 0.55) {
                half *= 1 - 0.55 * Math.max(0, 1 - Math.abs(t - nick) / 0.13)
            }
            if (type === 'fin') {
                half *= 0.86 + 0.2 * Math.abs(Math.sin(s * 6.5)) * smoothstep(0.4, 1, t)
            }
            const bowl = shape.cup * half * (1 - s * s)
            const thick = R * (0.035 + 0.05 * (1 - t)) * (1 - s ** 4) + R * 0.012
            const p = spine[i]
                .clone()
                .addScaledVector(across, s * half)
                .addScaledVector(open, -bowl + (front ? 0 : -thick))
            let color = front ? blend(rim, inside, smoothstep(1, 0.62, Math.abs(s)) * smoothstep(1, 0.8, t)) : rim
            if (type === 'fin') {
                color = blend(paints.accent, outside, 0.25 + 0.5 * smoothstep(0.65, 0.95, Math.abs(Math.sin(s * 6.5))))
            } else if (type === 'leaf') {
                color = blend(color, paints.mark, Math.abs(s) < 0.12 ? 0.4 : 0)
            }
            if (dipped && type !== 'fin') {
                color = blend(color, paints.mark, smoothstep(0.6, 0.78, t + s * 0.05) * 0.85)
            }
            if (front) {
                color = tone(color, lerp(0.62, 1, smoothstep(0.02, 0.4, t + Math.abs(s) * 0.2)))
            }
            const hold = holdTwo(j1, j2, smoothstep(0.25, 0.75, t))
            return { at: p, color, hold, gloss: furry && !front ? 0.55 * smoothstep(1, 0.8, t) : 0 }
        })
        if (type === 'tuft') {
            for (let k = 0; k < 5; k++) {
                const n = v3((k - 2) * 0.22, 0.1, 1).normalize()
                const dark = blend(paints.mark, paints.dark, 0.3)
                tuft(tufts, spine[steps - 1], n, tip, R * rng.range(0.2, 0.42), R * 0.045, dark, dark, holdOne(j2), {
                    lift: 0.1,
                    droop: 0.25,
                })
            }
        }
        if (furry && type !== 'fin') {
            // Wisps growing out of the ear.
            const count = segments(kit, 6, 3)
            for (let k = 0; k < count; k++) {
                const t = 0.05 + 0.28 * rng.next()
                const p = spine[Math.round(t * steps)].clone().addScaledVector(face, -shape.cup * wide * 0.4)
                p.x += rng.range(-0.5, 0.5) * wide
                const wisp = blend(paints.belly, outside, 0.2)
                tuft(tufts, p, face, to, R * rng.range(0.16, 0.3), R * 0.04, tone(wisp, 0.8), wisp, holdOne(j1), {
                    lift: 0.45,
                    droop: 0.1,
                })
            }
        }
    }
    return joints
}

export function addHorns(kit: Kit): void {
    const { looks, head, painter, hard, rng, life, frame } = kit
    const grown = smoothstep(0.02, 0.6, life.age)
    if (looks.horns === 'none') {
        return
    }
    const R = head.radius * kit.frame.figure.face.horns
    const hold = holdOne(frame.head)
    const { paints } = painter
    const pale = looks.seed % 4 !== 1
    const root = pale ? blend(paints.horn, paints.dark, 0.45) : tone(paints.dark, 1.5)
    const tipColor = pale ? blend(paints.horn, paints.belly, 0.4) : blend(paints.dark, paints.accent, 0.35)
    const brittle = rng.chance(0.22)
    const weak = rng.pick(SIDES)
    const broken = life.old > 0.35 || brittle ? weak : 0
    const size = lerp(0.35, 1, grown) * rng.range(0.88, 1.15)
    const horn = (points: Vector3[], thick: number, rings: number, cut: number, taper = 0.85): void => {
        const steps = segments(kit, 18, 8)
        const path = curve(points, steps).slice(0, Math.max(3, Math.round(steps * cut)) + 1)
        tube(
            hard,
            path,
            segments(kit, 9, 6),
            (t) => {
                const a = thick * (1 - (t * cut) ** 1.4 * taper)
                return [a, a]
            },
            (t, angle) => {
                const ring = rings > 0 ? 0.5 + 0.5 * Math.sin(t * cut * rings * Math.PI * 2) : 1
                const color = blend(root, tipColor, smoothstep(0.1, 0.95, t * cut))
                const end = cut < 1 && t > 0.99
                return {
                    color: end
                        ? blend(paints.horn, paints.belly, 0.6)
                        : tone(color, 0.78 + 0.26 * ring - 0.06 * Math.sin(angle * 3)),
                    hold,
                    gloss: 0.4 + 0.3 * t,
                }
            },
            v3(0, 0, 1),
            (t) => (rings > 0 ? 0.13 * Math.sin(t * cut * rings * Math.PI * 2) * (1 - t * 0.7) : 0),
        )
    }
    if (looks.horns === 'single') {
        const { at, normal } = head.anchor(0, looks.eyes.count === 1 || looks.eyes.count === 3 ? 1.25 : 0.86)
        const dir = normal
            .clone()
            .lerp(v3(0, 0.75, 0.65), 0.5)
            .normalize()
        const long = R * 0.95 * size
        const lean = rng.range(-0.12, 0.12)
        horn(
            [
                at.clone().addScaledVector(dir, -0.08 * R),
                at
                    .clone()
                    .addScaledVector(dir, long * 0.5)
                    .add(v3(lean * long * 0.4, 0, 0)),
                at
                    .clone()
                    .addScaledVector(dir, long)
                    .add(v3(lean * long, long * 0.22, 0)),
            ],
            R * 0.17,
            5,
            broken && life.old > 0.35 ? 0.72 : 1,
        )
        return
    }
    for (const side of SIDES) {
        const cut = side === broken ? rng.range(0.55, 0.75) : 1
        const m = (x: number, y: number, z: number): Vector3 => v3(x * side, y, z).multiplyScalar(R * size)
        if (looks.horns === 'nubs') {
            const { at, normal } = head.anchor(side * 0.42, 1)
            const dir = normal
                .clone()
                .lerp(v3(side * 0.2, 1, 0.1), 0.6)
                .normalize()
            const long = R * 0.34 * size * (side > 0 ? 1 : rng.range(0.75, 1.1))
            const top = at.clone().addScaledVector(dir, long)
            const path = curve([at.clone().addScaledVector(dir, -0.06 * R), at.clone().lerp(top, 0.6), top], 12)
            tube(
                hard,
                path,
                segments(kit, 10, 6),
                (t) => {
                    const stalk = 0.13 - 0.05 * smoothstep(0, 0.45, t)
                    const knob = 0.135 * Math.sqrt(Math.max(0, 1 - ((t - 0.68) / 0.335) ** 2))
                    const a = R * Math.max(t < 0.6 ? stalk : 0.01, knob)
                    return [a, a]
                },
                (t) => ({
                    color: blend(
                        blend(paints.base, paints.mark, 0.4),
                        tone(paints.accent, 0.8),
                        smoothstep(0.45, 0.6, t),
                    ),
                    hold,
                    gloss: 0.3 * t,
                }),
                v3(0, 0, 1),
            )
        } else if (looks.horns === 'curl') {
            const { at, normal } = head.anchor(side, 0.95)
            const from = at.clone().addScaledVector(normal, -0.1 * R)
            const points = [from]
            const turns = 1.18
            for (let i = 1; i <= 12; i++) {
                const t = i / 12
                const a = 1.75 - t * turns * Math.PI * 2
                const r = 0.46 * (1 - t * 0.6)
                points.push(from.clone().add(m(0.16 + t * 0.55, Math.sin(a) * r - 0.4 + 0.12, Math.cos(a) * -r - 0.08)))
            }
            horn(points, R * 0.2 * size, 9, cut === 1 ? 1 : 0.8, 0.8)
        } else if (looks.horns === 'prong') {
            const { at, normal } = head.anchor(side * 0.5, 1.02)
            const from = at.clone().addScaledVector(normal, -0.08 * R)
            const wide = rng.range(0.12, 0.4)
            horn(
                [
                    from,
                    from.clone().add(m(0.1, 0.42, -0.12)),
                    from.clone().add(m(0.16 + wide * 0.6, 0.82, -0.2)),
                    from.clone().add(m(0.1 + wide * 0.8, 1.22, 0.02)),
                ],
                R * 0.115,
                6,
                cut,
            )
            // The short fork that gives it its name.
            const fork = from.clone().add(m(0.11, 0.46, -0.1))
            horn([fork, fork.clone().add(m(0.02, 0.14, 0.18)), fork.clone().add(m(0.02, 0.32, 0.26))], R * 0.07, 0, 1)
        } else {
            const { at, normal } = head.anchor(side * 0.75, 1)
            const from = at.clone().addScaledVector(normal, -0.08 * R)
            const beam = [
                from,
                from.clone().add(m(0.34, 0.34, -0.12)),
                from.clone().add(m(0.72, 0.62, -0.08)),
                from.clone().add(m(0.78, 1.08, 0.1)),
            ]
            horn(beam, R * 0.1, 0, cut)
            const tine = (t: number, x: number, y: number, z: number): void => {
                if (t > cut - 0.1) {
                    return
                }
                const p = curve(beam, 20)[Math.round(t * 20)]
                horn([p, p.clone().add(m(x * 0.5, y * 0.4, z * 0.6)), p.clone().add(m(x, y, z))], R * 0.066, 0, 1)
            }
            tine(0.16, 0.06, 0.24, 0.34)
            tine(0.45, -0.12, 0.42, 0.12)
            tine(0.72, 0.3, 0.28, 0.02)
            if (rng.chance(0.5)) {
                tine(0.62, -0.06, 0.3, -0.28)
            }
        }
    }
}

export function addTail(kit: Kit): number[] {
    const { looks, frame, painter, b, skin, tufts, hard, rng, life } = kit
    if (looks.tail === 'none') {
        return []
    }
    const { paints } = painter
    const { rump, torsoM: B } = frame
    const from = b.clay.hit(rump.at.clone().addScaledVector(rump.dir.clone().normalize(), 1), rump.dir.clone().negate())
    const dir = rump.dir.clone().normalize()
    const back = v3(dir.x, 0, dir.z).normalize()
    const start = from.clone().addScaledVector(dir, -B * 0.12)
    const P = (ahead: number, up: number, across = 0): Vector3 =>
        start
            .clone()
            .addScaledVector(back, ahead)
            .add(v3(across, up, 0))
    const kid = 1 - life.baby * 0.4
    const wag = rng.range(-0.12, 0.12)
    const low = Math.min(0.5, start.y * 0.8)
    const plans: Record<Exclude<typeof looks.tail, 'none'>, { points: Vector3[]; thick: number; joints: number }> = {
        stub: { points: [P(0, 0), P(0.06, 0.04), P(0.15 * kid, 0.12 * kid)], thick: 0.075, joints: 2 },
        whip: {
            points: [
                P(0, 0),
                P(0.18, -0.06, wag * 0.3),
                P(0.36, -low * 0.42, wag),
                P(0.58, -low * 0.5, wag * 1.2),
                P(0.8, -low * 0.18, wag * 0.6),
            ],
            thick: 0.062,
            joints: 5,
        },
        brush: {
            points: [P(0, 0), P(0.15, 0, wag * 0.4), P(0.36, 0.04, wag), P(0.56, 0.22, wag), P(0.68, 0.46, wag * 0.6)],
            thick: 0.06,
            joints: 5,
        },
        paddle: {
            points: [P(0, 0), P(0.12, -0.05), P(0.3, -0.08, wag * 0.3), P(0.56, -0.02, wag * 0.6)],
            thick: 0.095,
            joints: 4,
        },
        club: {
            points: [P(0, 0), P(0.16, 0), P(0.34, 0.08, wag * 0.6), P(0.52, 0.24, wag)],
            thick: 0.085,
            joints: 4,
        },
        curl: {
            points: [
                P(0, 0),
                P(0.13, 0.04, wag * 0.2),
                P(0.25, 0.2, wag * 0.4),
                P(0.2, 0.38, wag * 0.6),
                P(0.06, 0.4, wag * 0.8 + 0.03),
                P(0.03, 0.28, wag + 0.06),
                P(0.13, 0.25, wag + 0.08),
            ],
            thick: 0.07,
            joints: 5,
        },
    }
    const plan = plans[looks.tail]
    const stretch = kid * (0.75 + B * 0.7)
    const points = plan.points.map((p) => start.clone().add(p.sub(start).multiplyScalar(stretch)))
    const steps = segments(kit, looks.tail === 'curl' ? 26 : 18, 9)
    const path = curve(points, steps)
    const joints: number[] = []
    let parent = frame.pelvis
    for (let i = 0; i < plan.joints; i++) {
        parent = b.joint(`tail-${i + 1}`, parent, path[Math.round((i / plan.joints) * steps)])
        joints.push(parent)
    }
    const hold = (t: number): Hold => {
        const f = clamp01(t) * plan.joints - 0.5
        const i = Math.max(0, Math.min(plan.joints - 1, Math.floor(f)))
        return holdTwo(joints[i], joints[Math.min(plan.joints - 1, i + 1)], clamp01(f - i))
    }
    const rootColor = painter.at(from, dir, holdAt(kit, from).region, new Color())
    const thick = plan.thick * (0.7 + B * 0.8)
    const furry = looks.coat === 'plush' || looks.coat === 'shaggy' || looks.coat === 'downy'
    const paddle = looks.tail === 'paddle'
    tube(
        skin,
        path,
        segments(kit, 11, 7),
        (t) => {
            const flare = 1 + 0.9 * (1 - smoothstep(0, 0.2, t))
            if (paddle) {
                const pad = smoothstep(0.25, 0.7, t) * Math.sqrt(Math.max(0.02, 1 - smoothstep(0.72, 1.02, t)))
                return [
                    thick * (flare * (1 - pad) + 2.6 * pad),
                    thick * (flare * (1 - t * 0.6) * (1 - pad) + 0.4 * pad),
                ]
            }
            const thin = looks.tail === 'club' ? 0.45 : looks.tail === 'stub' ? 0.2 : 0.72
            const a = thick * flare * (1 - thin * t) * Math.sqrt(Math.max(0.04, 1 - smoothstep(0.93, 1.02, t)))
            return [a, a]
        },
        (t, angle) => {
            const band = looks.pattern === 'stripes' && Math.sin(t * 26) > 0.25
            const end = looks.pattern !== 'plain' && looks.pattern !== 'dapple' ? smoothstep(0.68, 0.78, t) : 0
            let color = blend(rootColor, paints.mark, band ? 0.85 : end * 0.85)
            color = blend(
                color,
                paints.belly,
                0.4 * smoothstep(-0.3, -0.9, Math.sin(angle)) * smoothstep(0.15, 0.4, t) * (1 - end),
            )
            if (paddle) {
                color = tone(
                    color,
                    1 - 0.22 * Math.abs(Math.sin(t * 34 + Math.cos(angle) * 3)) * smoothstep(0.35, 0.6, t),
                )
            }
            return { color, hold: hold(t), gloss: furry && !paddle ? 0.8 : 0 }
        },
    )
    const end = nth(path, steps)
    const along = end
        .clone()
        .sub(path[steps - 2])
        .normalize()
    if (looks.tail === 'club') {
        // A burr: a knob with blunt spikes all over it, heavier than it needs to be.
        const r = thick * 1.7
        const right = along
            .clone()
            .cross(v3(0, 1, 0))
            .normalize()
        const up = right.clone().cross(along).normalize()
        const color = blend(paints.mark, paints.dark, 0.2)
        const clubHold = holdOne(parent)
        const middle = end.clone().addScaledVector(along, r * 0.55)
        const knob = [-1, -0.8, -0.35, 0.15, 0.6, 0.9, 1].map((s) => middle.clone().addScaledVector(along, s * r))
        tube(
            hard,
            knob,
            segments(kit, 12, 8),
            (t) => {
                const a = r * Math.sqrt(Math.max(0.05, 1 - (t * 2 - 1) ** 2))
                return [a, a]
            },
            (t) => ({ color: tone(color, 0.8 + 0.3 * t), hold: clubHold, gloss: 0.4 }),
        )
        for (let k = 0; k < 11; k++) {
            const z = 0.95 - (k / 10) * 1.35
            const a = k * 2.399
            const flat = Math.sqrt(Math.max(0, 1 - z * z))
            const out = along
                .clone()
                .multiplyScalar(z)
                .addScaledVector(right, flat * Math.cos(a))
                .addScaledVector(up, flat * Math.sin(a))
            const from2 = middle.clone().addScaledVector(out, r * 0.8)
            const tip = middle.clone().addScaledVector(out, r * rng.range(1.5, 1.8))
            tube(
                hard,
                [from2, from2.clone().lerp(tip, 0.55), tip],
                segments(kit, 6, 4),
                (t) => [r * 0.3 * (1 - t * 0.75), r * 0.3 * (1 - t * 0.75)],
                (t) => ({ color: blend(color, paints.horn, smoothstep(0.1, 0.8, t)), hold: clubHold, gloss: 0.5 }),
            )
        }
    }
    if (looks.tail === 'brush' || looks.tail === 'whip' || looks.tail === 'stub') {
        const brush = looks.tail === 'brush'
        const count = segments(kit, brush ? 130 : looks.tail === 'whip' ? 26 : 46, 10)
        const tipColor = looks.seed % 2 === 0 ? paints.belly : paints.accent
        for (let k = 0; k < count; k++) {
            const t = brush
                ? 0.12 + 0.9 * (k / count)
                : looks.tail === 'stub'
                  ? 0.35 + 0.65 * (k / count)
                  : 0.86 + 0.16 * (k / count)
            const row = Math.min(steps, Math.round(Math.min(1, t) * steps))
            const flow = path[Math.min(steps, row + 1)]
                .clone()
                .sub(path[Math.max(0, row - 1)])
                .normalize()
            const a = k * 2.399
            const right = flow
                .clone()
                .cross(v3(0, 1, 0.01))
                .normalize()
            const n = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(right.clone().cross(flow), Math.sin(a))
            const full = brush ? Math.sin(Math.PI * clamp01(0.1 + t * 0.78)) : 0.55
            const at = path[row].clone().addScaledVector(n, thick * 0.4)
            const main = brush
                ? blend(rootColor, tipColor, smoothstep(0.55, 0.75, t + rng.range(-0.06, 0.06)))
                : rootColor
            const c = looks.tail === 'whip' ? blend(paints.mark, paints.dark, 0.2) : main
            tuft(
                tufts,
                at,
                n,
                flow,
                (brush ? 0.24 : looks.tail === 'whip' ? 0.15 : 0.13) * (0.65 + full * 0.6) * kid,
                (brush ? 0.036 : looks.tail === 'whip' ? 0.022 : 0.034) * (0.6 + full * 0.6),
                tone(c, 0.72),
                tone(c, 1.12),
                hold(t),
                { lift: 0.15 + 0.5 * full, droop: 0.1, wind: 1.6 },
            )
        }
    }
    return joints
}

/** Nails, claws and hooves. */
export function addNails(kit: Kit): void {
    const { b, hard, painter, life, looks } = kit
    const { paints } = painter
    const dull = blend(paints.horn, paints.dark, looks.seed % 3 === 0 ? 0.75 : 0.2)
    for (const limb of b.limbs) {
        const hold = holdOne(limb.foot)
        for (const toe of limb.toes) {
            const { tip, dir, radius: r } = toe
            const right = v3(0, 1, 0).cross(dir).normalize()
            const up = dir.clone().cross(right).normalize()
            if (limb.style === 'hoof') {
                // Half of a cloven hoof: a blunt wedge, flat underneath.
                const rows = segments(kit, 6, 4)
                const cols = segments(kit, 10, 7)
                sheet(hard, rows, cols, true, (i, j) => {
                    const polar = (1 - i / rows) * Math.PI
                    const a = (j / cols) * Math.PI * 2
                    const y = Math.sin(polar) * Math.sin(a)
                    const p = tip
                        .clone()
                        .addScaledVector(dir, Math.cos(polar) * r * 1.5 * (1 - 0.35 * Math.max(0, y)) - r * 0.2)
                        .addScaledVector(right, Math.sin(polar) * Math.cos(a) * r * 1.06)
                    p.y = Math.max(0.002, tip.y + y * r * 1.06)
                    return {
                        at: p,
                        color: tone(blend(paints.dark, paints.horn, 0.25), 0.85 + 0.3 * y),
                        hold,
                        gloss: 0.5,
                    }
                })
                continue
            }
            const pad = limb.style === 'pad' || limb.style === 'hand'
            const long = r * (pad ? 0.7 : limb.style === 'bird' ? 1.5 : 1.15) * (1 + life.old * 0.25)
            const thick = r * (pad ? 0.62 : 0.4)
            const root = tip
                .clone()
                .addScaledVector(dir, r * (pad ? 0.52 : 0.62))
                .addScaledVector(up, r * 0.3)
            const end = root.clone().addScaledVector(dir, long * 0.9)
            end.y = Math.max(0.004, end.y - long * (pad ? 0.35 : 0.6))
            const bend = root
                .clone()
                .lerp(end, 0.5)
                .addScaledVector(up, long * 0.14)
            tube(
                hard,
                curve([root, bend, end], 4),
                segments(kit, 6, 4),
                (t) => {
                    const a = thick * (1 - t ** 1.6 * (pad ? 0.45 : 0.82))
                    return [a, a * (pad ? 0.6 : 0.9)]
                },
                (t) => ({ color: tone(dull, 0.8 + 0.3 * t), hold, gloss: 0.6 }),
            )
        }
    }
}
