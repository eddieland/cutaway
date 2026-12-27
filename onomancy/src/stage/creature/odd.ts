import type { Vector3 } from 'three'
import { Color } from 'three'

import { lerp, smoothstep } from '../core/rng.ts'
import type { OddId } from '../looks/looks.ts'
import { nth, v3 } from './frame.ts'
import { bead } from './growths.ts'
import { blend, holdOne, sheet, tone, tube } from './mesh-buffer.ts'
import type { Kit } from './parts.ts'
import { curve, segments } from './parts.ts'
import type { Hold } from './skinning.ts'

/**
 * One small thing that is on its head for no reason. Some words give one. A child has the one that its parent's breed
 * is known by, so that people can see where it comes from.
 */
export function addOdd(made: Kit): void {
    const { odd } = made.looks
    if (odd === 'none' || made.looks.dress) {
        return
    }
    // None of these has the hair of its coat.
    const kit = { ...made, skin: made.hard }
    const { frame, head, b, life } = kit
    const side = kit.rng.chance(0.5) ? 1 : -1
    const hat = HATS.has(odd)
    const R = head.radius
    const perch = frame.perch ?? topOf(kit, side * (frame.beside ?? (hat ? 0.1 : 0.46)), hat ? -0.06 : -0.12)
    const up = perch.up.clone().normalize()
    const right = v3(side, 0, 0)
        .addScaledVector(up, -side * up.x)
        .normalize()
    const ahead = right.clone().cross(up).multiplyScalar(side)
    const size = R * lerp(1, 1.18, life.baby)
    const at = (x: number, y: number, z: number): Vector3 =>
        perch.at
            .clone()
            .addScaledVector(right, x * size)
            .addScaledVector(up, (y - 0.05) * size)
            .addScaledVector(ahead, z * size)
    ODDS[odd]({ kit, at, side, size, held: holdOne(perch.bone ?? frame.head), up, ahead, b })
}

/** The skin at the top of the skull, this far to one side and to the front. */
function topOf(kit: Kit, x: number, z: number): { at: Vector3; up: Vector3; bone?: number } {
    const { frame, b } = kit
    const out = v3(x, 1, z).normalize()
    const spot = b.clay.hit(frame.skull.clone().addScaledVector(out, 2), out.clone().negate(), 4)
    return { at: spot, up: out.add(v3(0, 0.6, 0)) }
}

interface Place {
    kit: Kit
    /** Across, up, and ahead from where it sits, in head sizes. */
    at: (x: number, y: number, z: number) => Vector3
    /** With -1, `at` is a mirror. */
    side: 1 | -1
    size: number
    held: Hold
    up: Vector3
    ahead: Vector3
    b: Kit['b']
}

/** Something turned on a wheel: how wide it is at each height. */
function turned(
    { kit, at, side, held }: Place,
    rows: readonly (readonly [wide: number, up: number, color: Color])[],
    gloss: number,
    wobble = 0,
): void {
    const n = segments(kit, 22, 12)
    sheet(kit.skin, rows.length - 1, n, true, (i, j) => {
        const [wide, up, color] = nth(rows, i)
        // Always the same way round, or its outside is its inside.
        const a = (j / n) * Math.PI * 2 * side
        const r = wide * (1 + wobble * Math.cos(a * 7))
        return { at: at(Math.sin(a) * r, up, Math.cos(a) * r), color, hold: held, gloss }
    })
}

/** A length of something, from one place to the next. */
function stick(
    { kit, at, size, held }: Place,
    spots: readonly (readonly [number, number, number])[],
    thick: (t: number) => number,
    color: (t: number) => Color,
    gloss = 0.1,
): void {
    tube(
        kit.skin,
        curve(
            spots.map(([x, y, z]) => at(x, y, z)),
            segments(kit, 5 * (spots.length - 1), 2 * (spots.length - 1)),
        ),
        segments(kit, 8, 5),
        (t) => [thick(t) * size, thick(t) * size],
        (t) => ({ color: color(t), hold: held, gloss }),
    )
}

const HATS: ReadonlySet<OddId> = new Set(['cap', 'lid', 'chimney', 'bell'])
const BRASS = new Color('#d9a441')
const STEEL = new Color('#c9cdd2')

const ODDS: Record<Exclude<OddId, 'none'>, (place: Place) => void> = {
    /** It grew there. It is watered when it rains. */
    flower: (place) => {
        const { kit, at, size, held } = place
        const { paints } = kit.painter
        const green = new Color('#6f9a4a')
        stick(
            place,
            [
                [0, 0, 0],
                [0.05, 0.3, -0.02],
                [0.02, 0.62, 0.06],
            ],
            () => 0.035,
            () => green,
        )
        const petal = blend(paints.accent, new Color('#fff3e2'), 0.25)
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2
            bead(kit, at(0.02 + Math.sin(a) * 0.15, 0.64 + Math.cos(a) * 0.15, 0.08), size * 0.095, petal, held)
        }
        bead(kit, at(0.02, 0.64, 0.12), size * 0.09, new Color('#f2c14e'), held)
    },
    /** Three, in case. */
    matches: (place) => {
        const { kit, at, size, held } = place
        const { paints } = kit.painter
        for (const [x, y, z] of [
            [-0.2, 0.52, -0.06],
            [0.04, 0.72, -0.12],
            [0.28, 0.5, -0.04],
        ]) {
            stick(
                place,
                [
                    [x * 0.2, 0, 0],
                    [x, y, z],
                ],
                () => 0.036,
                () => tone(paints.belly, 0.95),
            )
            bead(kit, at(x * 1.02, y + 0.02, z), size * 0.095, blend(paints.accent, new Color('#e2482d'), 0.4), held)
        }
    },
    /** Behind its ear, where nobody has looked. */
    key: (place) => {
        const ring = Array.from({ length: 9 }, (_, i): [number, number, number] => {
            const a = (i / 8) * Math.PI * 2
            return [0.05 + Math.sin(a) * 0.14, 0.52 - Math.cos(a) * 0.14, -0.05]
        })
        stick(
            place,
            [
                [0, -0.05, 0],
                [0.04, 0.4, -0.04],
            ],
            () => 0.045,
            () => BRASS,
            0.7,
        )
        stick(
            place,
            ring,
            () => 0.042,
            () => BRASS,
            0.7,
        )
    },
    burr: ({ kit, at, size, held }) => {
        const { paints } = kit.painter
        // Of a plant, and not of its coat: a burr with the colors of the coat is a knot in it.
        const main = new Color('#8fa648')
        const tip = blend(new Color('#d9588f'), paints.accent, 0.2)
        bead(kit, at(0, 0.2, 0), size * 0.22, main, held)
        const count = segments(kit, 16, 9)
        for (let i = 0; i < count; i++) {
            const y = 1 - (1.5 * (i + 0.5)) / count
            const r = Math.sqrt(1 - y * y)
            const a = i * 2.4
            const way = [Math.sin(a) * r, y, Math.cos(a) * r] as const
            const [from, to] = [0.17, 0.42].map((k) => at(way[0] * k, 0.2 + way[1] * k, way[2] * k))
            tube(
                kit.skin,
                [from, to],
                5,
                (t) => [size * lerp(0.05, 0.028, t), size * lerp(0.05, 0.028, t)],
                (t) => ({ color: blend(main, tip, t), hold: held }),
            )
        }
    },
    /** Knitted, and a size too small. */
    cap: (place) => {
        const { kit, at, size, held } = place
        const { paints } = kit.painter
        const wool = blend(paints.accent, new Color('#f3e4c6'), 0.1)
        const cuff = tone(paints.belly, 0.98)
        turned(
            place,
            [
                [0.56, 0.02, cuff],
                [0.62, 0.08, cuff],
                [0.6, 0.2, cuff],
                [0.53, 0.22, wool],
                [0.47, 0.38, tone(wool, 1.05)],
                [0.32, 0.54, paints.mark],
                [0.14, 0.62, wool],
                [0.001, 0.64, wool],
            ],
            0,
            0.025,
        )
        bead(kit, at(0, 0.72, 0), size * 0.15, cuff, held)
    },
    /** It can smell a lamp with these. */
    combs: (place) => {
        const { paints } = place.kit.painter
        for (const s of [1, -1]) {
            const spine = [0, 0.3, 0.6, 0.9].map((t): [number, number, number] => [
                s * (0.08 + t * 0.42),
                t * 0.62,
                0.06 + t * 0.12,
            ])
            stick(
                place,
                spine,
                (t) => lerp(0.035, 0.02, t),
                () => paints.dark,
            )
            for (let i = 0; i < 5; i++) {
                const t = 0.36 + i * 0.13
                const long = 0.2 * Math.sin(Math.PI * (0.22 + i * 0.16))
                const [x, y, z] = [s * (0.08 + t * 0.42), t * 0.62, 0.06 + t * 0.12]
                stick(
                    place,
                    [
                        [x - long * 0.8, y + long * 0.7, z],
                        [x, y, z],
                        [x + long * 0.8, y + long * 0.1, z],
                    ],
                    () => 0.018,
                    () => blend(paints.accent, new Color('#fff2d8'), 0.25),
                )
            }
        }
    },
    /** There is somebody at home. */
    chimney: (place) => {
        const { kit, at, size, held } = place
        const brick = new Color('#b5593c')
        const pale = tone(brick, 1.35)
        turned(
            place,
            [
                [0.17, -0.04, brick],
                [0.16, 0.34, brick],
                [0.22, 0.35, pale],
                [0.22, 0.44, pale],
                [0.15, 0.45, pale],
                [0.13, 0.36, kit.painter.paints.dark],
                [0.001, 0.36, kit.painter.paints.dark],
            ],
            0,
        )
        const smoke = new Color('#f7f1e6')
        bead(kit, at(0, 0.56, 0), size * 0.11, smoke, held)
        bead(kit, at(0.08, 0.76, -0.03), size * 0.14, smoke, held)
        bead(kit, at(0, 0.98, -0.06), size * 0.1, smoke, held)
    },
    sprig: ({ kit, at, size, held, ahead }) => {
        const { paints } = kit.painter
        const green = blend(new Color('#6f9a4a'), paints.accent, 0.15)
        for (const [x, y, z, wide] of [
            [-0.3, 0.52, 0, 0.13],
            [0.26, 0.66, -0.05, 0.16],
        ]) {
            tube(
                kit.skin,
                curve(
                    [at(0, -0.02, 0), at(x * 0.35, y * 0.6, z), at(x, y, z), at(x * 1.7, y * 0.92, z + 0.04)],
                    segments(kit, 12, 7),
                ),
                segments(kit, 8, 6),
                (t) => [size * (0.03 + wide * Math.sin(Math.PI * smoothstep(0.25, 1.05, t))), size * 0.022],
                (t, angle) => ({
                    color: tone(green, lerp(0.8, 1.15, t) * (Math.sin(angle) < 0 ? 0.8 : 1)),
                    hold: held,
                    wind: t,
                }),
                ahead,
            )
        }
    },
    /** Off a line, and on to it. */
    sock: (place) => {
        const { paints } = place.kit.painter
        const [wool, other] = [blend(paints.accent, paints.belly, 0.15), paints.belly]
        stick(
            place,
            [
                [0, -0.04, 0],
                [0.02, 0.34, -0.02],
                [0.12, 0.62, -0.02],
                [0.4, 0.66, 0.02],
                [0.58, 0.46, 0.04],
            ],
            (t) =>
                lerp(0.2, 0.15, smoothstep(0, 0.3, t)) *
                Math.sqrt(Math.max(0.02, 1 - Math.max(0, (t - 0.84) / 0.17) ** 2)),
            (t) => (t < 0.1 || t > 0.82 ? paints.mark : Math.sin(t * 36) > 0 ? wool : other),
            0,
        )
    },
    /** With a thread in it. It was going to come back for that. */
    needle: (place) => {
        const { kit, at, size, held } = place
        const { paints } = kit.painter
        stick(
            place,
            [
                [-0.24, -0.06, 0.1],
                [0.34, 0.74, -0.16],
            ],
            () => 0.032,
            () => STEEL,
            0.9,
        )
        bead(kit, at(0.36, 0.77, -0.17), size * 0.095, paints.accent, held)
        stick(
            place,
            [
                [0.22, 0.56, -0.1],
                [0.46, 0.42, 0.04],
                [0.5, 0.12, 0.12],
                [0.66, -0.06, 0.1],
                [0.64, -0.36, 0.14],
            ],
            () => 0.022,
            () => paints.accent,
        )
    },
    /** It fits nothing in the kitchen. It fits here. */
    lid: (place) => {
        const { kit, at, size, held } = place
        const { paints } = kit.painter
        const enamel = blend(paints.accent, paints.mark, 0.1)
        turned(
            place,
            [
                [0.001, 0.1, paints.dark],
                [0.56, 0.08, paints.dark],
                [0.6, 0.12, paints.belly],
                [0.58, 0.17, paints.belly],
                [0.48, 0.28, enamel],
                [0.28, 0.38, tone(enamel, 1.1)],
                [0.001, 0.42, tone(enamel, 1.15)],
            ],
            0.55,
        )
        bead(kit, at(0, 0.5, 0), size * 0.1, paints.belly, held)
    },
    /** It holds its head very still. */
    bell: (place) => {
        const { kit, at, size, held } = place
        const { paints } = kit.painter
        const ribbon = paints.accent
        for (const s of [1, -1]) {
            bead(kit, at(s * 0.17, 0.1, 0.02), size * 0.13, ribbon, held)
        }
        turned(
            place,
            [
                [0.001, 0.24, paints.dark],
                [0.24, 0.2, paints.dark],
                [0.32, 0.17, BRASS],
                [0.23, 0.29, BRASS],
                [0.19, 0.5, tone(BRASS, 1.1)],
                [0.12, 0.6, tone(BRASS, 1.15)],
                [0.001, 0.64, tone(BRASS, 1.15)],
            ],
            0.85,
        )
        bead(kit, at(0, 0.12, 0), size * 0.08, tone(BRASS, 0.7), held)
    },
}
