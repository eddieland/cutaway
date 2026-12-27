import type { Vector3 } from 'three'
import { Color } from 'three'

import { clamp01, lerp, smoothstep } from '../core/rng.ts'
import type { Dress } from '../looks/looks.ts'
import { nth, v3 } from './frame.ts'
import type { MeshBuffer } from './mesh-buffer.ts'
import { blend, holdOne, holdTwo, sheet, tone, tube } from './mesh-buffer.ts'
import { edgesOf } from './paint.ts'
import type { Kit } from './parts.ts'
import { curve, segments } from './parts.ts'
import type { Hold } from './skinning.ts'

/**
 * What a person has that an animal does not: hair, a hat, and clothes. The body under it is the `folk` plan. Cloth is
 * a sheet with an inside, so that a hem has an edge and nobody sees through it.
 */

const TAU = Math.PI * 2

/** One way out from the middle of the head. `turn` is around from the front, `up` above level, in radians. */
type Way = [turn: number, up: number]

export function addDress(kit: Kit, dress: Dress): void {
    addHair(kit, dress)
    addHat(kit, dress)
    addClothes(kit, dress)
}

/** A layer over the skull from the crown down to an edge. `edge` is how far down it comes at each turn. */
function cap(
    kit: Kit,
    out: MeshBuffer,
    edge: (turn: number) => number,
    thick: (turn: number, down: number) => number,
    color: (turn: number, down: number) => Color,
): void {
    const { head, frame } = kit
    const hold = holdOne(frame.head)
    const rows = segments(kit, 16, 8)
    const columns = segments(kit, 64, 28)
    const points: Vector3[][] = []
    // The last row turns under, so that the edge is round.
    for (let i = 0; i <= rows + 1; i++) {
        points.push([])
        const down = Math.min(1, i / rows)
        for (let j = 0; j < columns; j++) {
            const turn = -(j / columns) * TAU
            const { at, normal } = head.anchor(turn, lerp(Math.PI / 2, edge(turn), down))
            points[i].push(at.addScaledVector(normal, i > rows ? -0.004 : thick(turn, down)))
        }
    }
    sheet(out, rows + 1, columns, true, (row, j) => {
        const i = rows + 1 - row
        const turn = -(j / columns) * TAU
        const down = Math.min(1, i / rows)
        return { at: points[i][(columns - j) % columns], color: color(-turn, down), hold }
    })
}

const wrapTurn = (a: number): number => a - TAU * Math.round(a / TAU)

/** The hairline: high in front, down past the ears, and low on the neck. */
function hairline(turn: number): number {
    const a = Math.abs(wrapTurn(turn))
    return lerp(lerp(0.72, 0.16, smoothstep(0.35, 1.25, a)), -0.62, smoothstep(1.35, 2.2, a))
}

const strand = (turn: number, down: number): number =>
    0.5 + 0.5 * Math.sin(wrapTurn(turn) * 15 + Math.sin(down * 5) * 1.2)
/** The grey starts at the temples and goes back from there. */
const temple = (turn: number): number => 1 - smoothstep(0.12, 0.55, Math.abs(Math.abs(wrapTurn(turn)) - 1.05))

function addHair(kit: Kit, dress: Dress): void {
    const { head, frame, skin } = kit
    const R = head.radius
    const hair = new Color(dress.hairColor)
    const grey = new Color(dress.grey)
    cap(
        kit,
        skin,
        (turn) => hairline(turn) + 0.03 * Math.sin(turn * 9),
        (turn, down) => R * (0.12 * (0.75 + 0.25 * strand(turn, down)) * (1 - 0.5 * smoothstep(0.85, 1, down)) + 0.02),
        (turn, down) =>
            blend(
                tone(hair, 0.72 + 0.5 * strand(turn, down)),
                grey,
                (0.06 + 0.7 * temple(turn)) * smoothstep(0.3, 1, down) * (0.5 + 0.5 * strand(turn * 1.7, down)),
            ),
    )
    // A lock in front of each ear, and one over the forehead that got away.
    const lock = (ways: [Way, number][], wide: number, color: Color): void => {
        const path = curve(
            ways.map(([[turn, up], out]) => {
                const { at, normal } = head.anchor(turn, up)
                return at.addScaledVector(normal, R * out)
            }),
            segments(kit, 9, 5),
        )
        const hold = holdOne(frame.head)
        tube(
            skin,
            path,
            segments(kit, 8, 5),
            (t) => {
                const a = R * wide * (0.05 + 0.95 * Math.sin(clamp01(0.12 + t * 0.85) * Math.PI) ** 0.7)
                return [a, a * 0.62]
            },
            (t, angle) => ({ color: tone(color, 0.8 + 0.3 * Math.abs(Math.sin(angle * 2)) - 0.1 * t), hold }),
        )
    }
    lock(
        [
            [[0.5, 0.78], 0.02],
            [[0.4, 0.62], 0.12],
            [[0.5, 0.46], 0.12],
            [[0.66, 0.34], 0.07],
        ],
        0.085,
        blend(hair, grey, 0.35),
    )
    for (const side of [1, -1]) {
        lock(
            [
                [[side * 0.75, 0.72], 0.1],
                [[side * 1.12, 0.3], 0.14],
                [[side * 1.34, 0.02], 0.12],
                [[side * 1.36, -0.2], 0.08],
            ],
            0.14,
            blend(hair, grey, 0.48),
        )
    }
    braid(kit, dress, hair, grey)
}

/** Over one shoulder and down the front, thick as a rope. */
function braid(kit: Kit, dress: Dress, hair: Color, grey: Color): void {
    const { head, frame, skin, b } = kit
    const R = head.radius
    const B = frame.torsoM
    const chest = b.joints[frame.chest].at
    const nape = head.anchor(2.4, -0.55).at
    const line = curve(
        [
            nape,
            v3(B * 0.82, chest.y + 0.19, -0.015),
            v3(B * 0.72, chest.y + 0.125, B * 0.78),
            v3(B * 0.58, chest.y - 0.02, B * 1.12),
            v3(B * 0.6, chest.y - 0.15, B * 1.2),
        ],
        40,
    )
    const holdOf = (t: number): Hold => holdTwo(frame.head, frame.chest, smoothstep(0.02, 0.3, t))
    const knots = 9
    for (let k = 0; k < knots * 2; k++) {
        const t0 = k / (knots * 2 + 1)
        const side = k % 2 === 0 ? 1 : -1
        const wide = R * 0.25 * (1 - t0 * 0.35)
        const from = line[Math.round(t0 * 40)]
        const to = line[Math.min(40, Math.round((t0 + 0.12) * 40))]
        const across = v3(1, 0, 0.35)
            .normalize()
            .multiplyScalar(side * wide * 0.75)
        const middle = from.clone().lerp(to, 0.5).add(across)
        const path = curve(
            [from.clone().addScaledVector(across, 0.25), middle, to.clone().addScaledVector(across, -0.35)],
            9,
        )
        // Greyer toward the end, because the end is older.
        const color = blend(tone(hair, side > 0 ? 1.15 : 0.92), grey, 0.06 + 0.4 * t0 * t0 + (k % 5 === 1 ? 0.3 : 0))
        tube(
            skin,
            path,
            segments(kit, 11, 6),
            (t) => {
                const a = wide * (0.5 + 0.5 * Math.sin(t * Math.PI))
                return [a, a * 0.8]
            },
            (t, angle) => ({
                color: tone(color, 0.72 + 0.4 * Math.sin(t * Math.PI) + 0.08 * Math.sin(angle * 5)),
                hold: holdOf(t0),
            }),
        )
    }
    const end = line[38]
    const hold = holdOne(frame.chest)
    const trim = new Color(dress.trim)
    tube(
        skin,
        [end.clone().add(v3(0, 0.014, 0)), end.clone(), end.clone().add(v3(0, -0.014, 0))],
        9,
        () => [R * 0.15, R * 0.14],
        () => ({ color: trim, hold }),
    )
    tube(
        skin,
        curve([end, end.clone().add(v3(0.006, -0.04, 0.008)), end.clone().add(v3(0.016, -0.09, 0.002))], 5),
        7,
        (t) => [R * 0.15 * (1 - t * 0.8), R * 0.11 * (1 - t * 0.8)],
        () => ({ color: blend(hair, grey, 0.72), hold }),
    )
}

/** A felt hat with a narrow brim. It has been rained on for twenty years, and it sits far enough back to see out. */
function addHat(kit: Kit, dress: Dress): void {
    const { head, frame, skin } = kit
    const R = head.radius
    const felt = new Color(dress.hatColor)
    const band = new Color(dress.scarf)
    const hold = holdOne(frame.head)
    const center = head.center.clone().add(v3(R * 0.03, R * 0.56, -R * 0.24))
    const tilt = -0.36
    const lean = 0.07
    const profile: [number, number][] = [
        [0.02, 0.74],
        [0.36, 0.75],
        [0.64, 0.82],
        [0.8, 0.72],
        [0.88, 0.42],
        [0.925, 0.31],
        [0.94, 0.29],
        [1.02, 0.03],
        [1.06, 0],
        [1.18, -0.02],
        [1.36, 0.02],
        [1.46, 0.08],
        [1.44, 0.02],
        [1.24, -0.08],
        [1, -0.07],
    ]
    const columns = segments(kit, 44, 22)
    sheet(skin, profile.length - 1, columns, true, (row, j) => {
        const [r, y] = nth(profile, profile.length - 1 - row)
        const a = (j / columns) * TAU
        // A dent in the crown, a dip in front, and a brim that somebody sat on.
        const dent =
            r < 0.9 ? 0.16 * Math.exp(-((Math.sin(a) * r) ** 2) / 0.05) * smoothstep(-0.4, 0.5, Math.cos(a)) : 0
        const bent = r > 1.1 ? (0.06 * Math.sin(a * 2 + 0.6) + 0.05 * Math.sin(a * 5)) * (r - 0.9) : 0
        const x = Math.sin(a) * r
        const z = Math.cos(a) * r
        const up = (y - dent + bent) * R + x * lean * R
        const at = v3(
            x * R,
            up * Math.cos(tilt) - z * R * Math.sin(tilt),
            up * Math.sin(tilt) + z * R * Math.cos(tilt),
        ).add(center)
        const ribbon = r > 0.93 && r < 1.05 && y > 0 && y < 0.3
        return { at, color: ribbon ? band : tone(felt, (y < 0 ? 0.68 : 0.9) + 0.1 * Math.sin(a * 3 + r * 4)), hold }
    })
}

function addClothes(kit: Kit, dress: Dress): void {
    const { frame, skin, hard, b } = kit
    const { clay } = b
    const B = frame.torsoM
    const [hips, , chest] = frame.path
    const { top, cuffY: sleeveEnd, bootY } = edgesOf(dress, frame)
    const waist = hips.y + 0.045
    const legs = b.limbs.filter((limb) => limb.kind === 'leg')
    const arms = b.limbs.filter((limb) => limb.kind === 'arm')
    // The trunk only: an arm that hangs beside it is not part of its outline.
    const trunk = clay.lumps.filter((l) => !b.limbs.some((o) => [o.upper, o.lower, o.foot].includes(l.boneA)))
    const reach = (y: number, a: number): number => {
        let r = 0.6
        for (let i = 0; i < 40; i++) {
            const d = clay.distance(Math.sin(a) * r, y, Math.cos(a) * r, trunk)
            if (d < 0.0008) {
                break
            }
            r -= Math.max(0.0008, d * 0.7)
        }
        return r
    }
    const around = (y: number, a: number, out: number): Vector3 => {
        const r = reach(y, a) + out
        return v3(Math.sin(a) * r, y, Math.cos(a) * r)
    }
    // An arm that lifts must not take the belt along.
    const holdTrunk = (at: Vector3): Hold =>
        holdTwo(frame.pelvis, frame.chest, smoothstep(hips.y, chest.y + 0.05, at.y))
    const band = (y: number, high: number, out: number, color: Color, gloss = 0): void => {
        const columns = segments(kit, 32, 18)
        const rows: [number, number][] = [
            [-1, -0.6],
            [-0.9, 0.7],
            [0, 1],
            [0.9, 0.7],
            [1, -0.6],
        ]
        sheet(skin, 4, columns, true, (i, j) => {
            const [up, o] = rows[i]
            const at = around(y + (up * high) / 2, (j / columns) * TAU, out * o)
            return { at, color: tone(color, 0.9 + 0.1 * o), hold: holdTrunk(at), gloss }
        })
    }
    // A collar, a belt, two cuffs, and the tops of two boots.
    const neckline = top + 0.012
    sheet(skin, 5, segments(kit, 28, 16), true, (i, j) => {
        const columns = segments(kit, 28, 16)
        const a = (j / columns) * TAU
        const gap = 1 - smoothstep(0.05, 0.5, Math.abs(wrapTurn(a)))
        const rows: [number, number][] = [
            [-0.004, -0.028],
            [0.012, -0.022],
            [0.016, 0.004],
            [0.01, 0.024],
            [0.001, 0.02],
            [-0.006, 0],
        ]
        const [out, up]: [number, number] = rows[i]
        const at = around(neckline + up - gap * 0.03 - Math.max(0, Math.cos(a)) * 0.012, a, out)
        return {
            at,
            color: tone(new Color(dress.shirt), 0.92 + i * 0.05),
            hold: holdTwo(frame.chest, frame.neck[0], 0.35),
        }
    })
    for (const limb of [...arms, ...legs]) {
        const isArm = limb.kind === 'arm'
        const cuffY = isArm ? sleeveEnd : bootY
        const [from, to] = cuffY > limb.knee.y ? [limb.hip, limb.knee] : [limb.knee, limb.ankle]
        const t = clamp01((from.y - cuffY) / (from.y - to.y))
        const middle = from.clone().lerp(to, t)
        const dir = to.clone().sub(from).normalize()
        const [r0, r1, r2] = limb.radii
        const r = (cuffY > limb.knee.y ? lerp(r0, r1, t) : lerp(r1, r2, t)) + (isArm ? 0.014 : 0.02)
        const half = isArm ? 0.03 : 0.02
        const color = isArm ? tone(new Color(dress.shirt), 1.12) : tone(new Color(dress.boots), 1.25)
        const bone = cuffY > limb.knee.y ? limb.upper : limb.lower
        const steps = [-1, -0.8, 0, 0.8, 1]
        tube(
            skin,
            steps.map((s) => middle.clone().addScaledVector(dir, s * half)),
            segments(kit, 14, 8),
            (u) => {
                const edge = u < 0.1 || u > 0.9 ? 0.86 : 1.04
                return [r * edge, r * edge]
            },
            () => ({ color, hold: holdOne(bone) }),
        )
    }
    // A carter's belt: wide, with a brass buckle.
    band(waist - 0.006, 0.066, 0.02, new Color(dress.boots), 0.35)
    const buckle = Array.from({ length: 13 }, (_, i) => {
        const a = (i / 12) * TAU
        const wide = 0.034 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.4
        return around(waist + 0.026 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.4, wide / B, 0.026)
    })
    const onHips = holdOne(frame.pelvis)
    tube(
        hard,
        buckle,
        6,
        () => [0.007, 0.006],
        () => ({ color: new Color(dress.trim), hold: onHips, gloss: 0.9 }),
    )
    // Two buttons on the waistcoat.
    for (const up of [0.06, 0.125]) {
        const at = around(waist + up, -0.13, 0.004)
        tube(
            hard,
            [at, at.clone().add(v3(0, 0, 0.009))],
            8,
            () => [0.012, 0.012],
            () => ({ color: new Color(dress.trim), hold: holdTrunk(at), gloss: 0.8 }),
        )
    }
    book(kit, dress, around(waist - 0.075, -1.02, 0.03), onHips)
    neckerchief(kit, dress, around, neckline)
}

/** Tied at the front, with the point at one side. */
function neckerchief(
    kit: Kit,
    dress: Dress,
    around: (y: number, a: number, out: number) => Vector3,
    neckline: number,
): void {
    const { frame, skin } = kit
    const cloth = new Color(dress.scarf)
    const hold = holdTwo(frame.chest, frame.neck[0], 0.3)
    const columns = segments(kit, 28, 16)
    sheet(skin, 5, columns, true, (i, j) => {
        const a = (j / columns) * TAU
        const [out, up] = nth(
            [
                [0, -0.05],
                [0.02, -0.044],
                [0.036, -0.016],
                [0.036, 0.02],
                [0.014, 0.046],
                [-0.008, 0.03],
            ] as [number, number][],
            i,
        )
        const at = around(neckline + up - Math.max(0, Math.cos(a)) * 0.022 + 0.004 * Math.sin(a * 7), a, out)
        return { at, color: tone(cloth, 0.84 + 0.06 * i + 0.06 * Math.sin(a * 9)), hold }
    })
    const knot = around(neckline - 0.034, 0.12, 0.045)
    for (const [side, long] of [
        [1, 0.15],
        [-1, 0.125],
    ] as const) {
        const end = around(neckline - long, 0.12 + side * 0.3, 0.035)
        tube(
            skin,
            curve(
                [
                    knot,
                    knot
                        .clone()
                        .lerp(end, 0.5)
                        .add(v3(0, 0, 0.012)),
                    end,
                ],
                6,
            ),
            7,
            (t) => [0.014 + 0.032 * Math.sin(clamp01(t + 0.08) * 2.3), 0.012],
            (t) => ({ color: tone(cloth, 0.9 + 0.2 * t), hold }),
        )
    }
    tube(
        skin,
        [knot.clone().add(v3(-0.016, 0, 0)), knot, knot.clone().add(v3(0.016, 0, 0))],
        8,
        () => [0.03, 0.026],
        () => ({ color: tone(cloth, 1.12), hold }),
    )
}

/** It hangs from the belt on a strap, because a pocket that size does not exist. */
function book(kit: Kit, dress: Dress, at: Vector3, hold: Hold): void {
    const { skin } = kit
    const out = v3(at.x, 0, at.z).normalize()
    const along = v3(out.z, 0, -out.x)
    const slab = (wide: number, high: number, thick: number, color: Color): void => {
        const path = [-1, -0.96, 0.96, 1].map((s) => at.clone().addScaledVector(out, s * thick))
        tube(
            skin,
            path,
            4,
            (t) => (t < 0.02 || t > 0.98 ? [wide * 0.94, high * 0.94] : [wide, high]),
            () => ({ color, hold }),
            along
                .clone()
                .add(v3(0, 1, 0))
                .normalize(),
        )
    }
    slab(0.062, 0.062, 0.017, new Color('#f0e2c0'))
    slab(0.066, 0.066, 0.011, new Color(dress.trim).lerp(new Color(dress.boots), 0.35))
    tube(
        skin,
        [
            at.clone().add(v3(0, 0.03, 0)),
            at
                .clone()
                .addScaledVector(out, -0.008)
                .add(v3(0, 0.085, 0)),
        ],
        6,
        () => [0.012, 0.005],
        () => ({ color: new Color(dress.boots), hold }),
        out,
    )
}
