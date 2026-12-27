import type { Color, Vector3 } from 'three'

import { clamp01, lerp, smoothstep } from '../../core/rng.ts'
import { brows, fierce, lids } from '../acting.ts'
import { SIDES, kindOf, nth, v3, vary } from '../frame.ts'
import { bead } from '../growths.ts'
import { blend, holdOne, holdTwo, sheet, tone, tube } from '../mesh-buffer.ts'
import type { Kit } from '../parts.ts'
import { curve, holdAt, onSkin, segments } from '../parts.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { ARCH_REST, NO_SKIRT, WALK, over } from '../plan.ts'
import type { Pose } from '../pose.ts'
import { arc, hold, rise, swing } from '../pose.ts'
import type { Hold } from '../skinning.ts'

/** In a coil, with its head on its own back end. */
function heaped(p: Pose, on: number, side: number): void {
    p.arch -= on * 0.8
    p.side += on * side * 4.9
    p.spin += on * side * 1.75
    p.neckP += on * 0.95
    p.headY += on * side * 2.45
    p.headP += on * 0.12
    p.headR += on * side * 0.32
}

const MOVES: Plan['moves'] = {
    /** Around and around, until it is a small heap with a hat on. */
    nap: {
        lengthS: 4,
        beat: 0.5,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const lie = rise(0.16, 0.62, u)
            const slow = Math.sin(t * 1.7)
            heaped(p, lie, side)
            p.puff += lie * slow * 0.7
            lids(p, rise(0.1, 0.4, u) * 1.2, rise(0.3, 0.5, u) * 0.9)
            p.smile += lie * 0.5
            p.jaw += lie * Math.max(0, slow) * 0.14
            p.earDroop += lie * 0.6
            p.flare -= lie * 0.5
            m.voice(0.2, 'sigh', 0.4)
            m.voice(0.66, 'snore', 0.5)
            m.voice(0.95, 'snore', 0.5)
        },
    },
    /** One eye over the top of the heap. Then it unwinds, and the back end is the last to hear. */
    wake: {
        lengthS: 3,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side } = m
            const heap = 1 - rise(0.2, 0.62, u)
            const long = hold(0.62, 0.74, 0.82, 0.94, u)
            heaped(p, heap, side)
            p.neckP -= rise(0.06, 0.2, u) * heap * 0.7
            p.arch -= long * 0.45
            const first = 1 - rise(0.03, 0.1, u)
            const second = 1 - rise(0.24, 0.36, u)
            p.lidL += Math.max(long * 0.9, side > 0 ? first : second)
            p.lidR += Math.max(long * 0.9, side > 0 ? second : first)
            p.headR += swing(0.4, 0.62, 2, u) * 0.3
            p.headP -= long * 0.3
            p.jaw += long * 0.5
            p.flare += arc(0.86, 1, u)
            p.smile += rise(0.7, 0.85, u) * 0.6
            m.voice(0.64, 'sigh', 0.5)
        },
    },
    /** It draws itself up like a spring, and lets go. */
    rush: {
        lengthS: 1.8,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, big } = m
            const coil = hold(0.03, 0.26, 0.38, 0.43, u)
            const fly = hold(0.4, 0.46, 0.52, 0.62, u)
            const home = rise(0.62, 0.92, u)
            p.arch += coil * 0.42 - fly * 0.68
            p.hopZ += (rise(0.4, 0.5, u) - home) * 0.95 * big
            p.hop += arc(0.4, 0.54, u) * 0.14
            p.shiver += coil * 0.5
            p.squash += hold(0.5, 0.53, 0.56, 0.7, u) * 0.14
            fierce(p, hold(0.02, 0.1, 0.7, 1, u))
            p.jaw += fly * 0.6
            p.headP += fly * 0.3
            p.flare += fly
            m.voice(0.2, 'grumble', 0.5)
            m.voice(0.41, 'roar', 0.7)
            m.thud(0.5, -1, 0.8)
        },
    },
    /** Up as tall as it goes, and then all of it comes down at once. */
    slam: {
        lengthS: 1.9,
        beat: 0.56,
        play: (m) => {
            const { pose: p, u, big } = m
            const up = hold(0.05, 0.3, 0.46, 0.54, u)
            const down = hold(0.52, 0.57, 0.7, 0.92, u)
            p.pitch -= up * 1.25 * big
            p.headP += up * 0.3 + down * 0.2
            p.arch += up * 0.2 - down * 0.6
            p.squash += down * 0.2 - up * 0.08
            p.puff += up
            p.flare += up * 0.6 + down
            fierce(p, hold(0.04, 0.14, 0.8, 1, u))
            p.jaw += up * 0.7
            m.voice(0.2, 'roar', 0.9)
            m.thud(0.56, -1, 1)
        },
    },
    /** It goes back into the sock. The toe stays out. */
    guard: {
        lengthS: 1.8,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u } = m
            const on = hold(0.02, 0.12, 0.82, 1, u)
            const jolt = hold(0.36, 0.4, 0.44, 0.6, u)
            p.tuck += on
            p.arch += on * 0.36 - jolt * 0.1
            p.shiftZ -= jolt * 0.08
            p.headP += on * 0.5
            p.puff += on * 0.8
            lids(p, on * 0.55 + jolt * 0.5, on * 0.6)
            brows(p, -0.4 * on, on * 0.7)
            p.smile -= on * 0.6
            p.flare += jolt
            m.voice(0.1, 'grumble', 0.5)
        },
    },
    /** It sees its own cuff go by, and wants it. */
    play: {
        lengthS: 3.2,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const on = hold(0.14, 0.28, 0.84, 0.95, u)
            const around = rise(0.2, 0.86, u)
            p.side += on * side * 2
            p.headY += on * side * 0.7
            p.spin += around >= 1 ? 0 : around * Math.PI * 4 * side
            p.arch += on * Math.sin(t * 13) * 0.16 - on * 0.5
            p.reach += on * 0.3
            p.smile += 1
            p.jaw += on * (0.35 + 0.25 * Math.sin(t * 13))
            p.gazeOn += on
            p.flare += on * 0.8
            lids(p, -0.15, 0.3)
            brows(p, 0.6, 0)
            p.headR += arc(0.86, 1, u) * 0.4 * side
            m.voice(0.08, 'ask', 0.7)
            m.voice(0.34, 'happy', 0.8)
            m.voice(0.64, 'happy', 0.9)
        },
    },
    /** One long noodle, down the whole length of it. */
    eat: {
        lengthS: 3.4,
        beat: 0.24,
        play: (m) => {
            const { pose: p, u, t } = m
            const down = hold(0.05, 0.18, 0.4, 0.5, u)
            const up = hold(0.42, 0.52, 0.66, 0.78, u)
            const gulp = arc(0.56, 0.68, u)
            p.bow += down
            p.jaw += down * (0.3 + 0.3 * Math.sin(t * 17)) + arc(0.86, 1, u) * 0.18
            p.pitch -= up * 0.45
            p.headP -= up * 0.75
            p.neckP -= up * 0.3
            p.puff += gulp * 1.4 - arc(0.66, 0.78, u) * 0.6
            // Down it goes: first the front of it swells, then the hump jumps, then the cuff.
            p.squash += gulp * 0.07 - arc(0.68, 0.8, u) * 0.07
            p.arch += arc(0.66, 0.8, u) * 0.3
            p.flare += arc(0.78, 0.92, u)
            lids(p, up * 0.9, 0.5 * rise(0.5, 0.6, u))
            p.smile += rise(0.5, 0.6, u)
            p.tongue += arc(0.86, 1, u) * 0.7
            p.blush += rise(0.7, 0.9, u) * 0.4
            m.voice(0.18, 'munch', 0.8)
            m.voice(0.3, 'munch', 0.8)
            m.voice(0.6, 'munch', 1)
            m.voice(0.86, 'happy', 0.6)
        },
    },
}

/** A long sock. Its toe is a cap that falls over its head, its heel is the top of its hump, and its cuff is its rear. */
export const inch: Plan = {
    build,
    addParts: knit,
    moves: MOVES,
    manner: {
        ...WALK,
        gait: 'inch',
        speedM: 0.62,
        turnRadS: 2,
        travel: 1,
        bob: 0,
        waddle: 0,
        nod: 0,
        hips: 0,
        headTurnRad: 1,
        bow: { crouch: 0, pitch: 0, neck: 0.9, head: 0.75 },
        bends: [0, 0, 0, 0.45, 0.55],
        arch: [-1, 1, 1, -1, 0],
        rears: 0.5,
        scratch: 'hand',
        tuck: { limbs: 0, head: [0.1, -0.5], small: 0.05, sink: 0, curl: [0, 0.5] },
    },
    figure: {
        wide: 1.04,
        under: [0, -0.55, 0.85],
        rings: 8,
        lie: [0, -0.4, -1],
        face: { snout: 0.7, eyes: 1.08, ears: 0.7 },
    },
}

/** How the toe of the sock hangs from its crown: to one side, up, and ahead, in head sizes. */
interface Toe {
    /** Two toes go to both sides, as on a sock for two feet. */
    both: boolean
    line: readonly [across: number, up: number, ahead: number][]
    /** How thick it is, and whether somebody sewed a ball of felt to the end. */
    thick: number
    ball: boolean
}

const TOES: readonly Toe[] = [
    // It falls beside an eye.
    {
        both: false,
        line: [
            [0.05, 0.86, -0.1],
            [0.3, 1.36, -0.14],
            [0.98, 1.24, 0.12],
            [1.3, 0.3, 0.4],
        ],
        thick: 1,
        ball: false,
    },
    // It stands up, and leans when it thinks.
    {
        both: false,
        line: [
            [0, 0.86, -0.1],
            [0.08, 1.5, -0.2],
            [0.22, 2.1, -0.16],
            [0.62, 2.55, 0.02],
        ],
        thick: 0.86,
        ball: true,
    },
    // Two of them.
    {
        both: true,
        line: [
            [0.34, 0.72, -0.1],
            [0.72, 1.3, -0.16],
            [1.24, 1.36, -0.05],
            [1.58, 0.78, 0.12],
        ],
        thick: 0.62,
        ball: true,
    },
    // So long that it lies on its back.
    {
        both: false,
        line: [
            [0.05, 0.84, -0.14],
            [0.42, 1.36, -0.5],
            [1.06, 0.92, -1],
            [1.3, -0.3, -1.1],
        ],
        thick: 0.86,
        ball: true,
    },
]

function build({ looks, life, b, root, fat, paunch, bigHead }: Made): Bones {
    const { shape } = looks
    const { baby, old } = life
    const { clay } = b
    const B = 0.158 * vary(shape.bulk, 0.4) * fat
    const R = 0.29 * bigHead
    const slope = 0.66 * vary(shape.length, 0.5) * (1 - baby * 0.42)
    const dz = Math.cos(ARCH_REST) * slope
    const dy = Math.sin(ARCH_REST) * slope * (1 - old * 0.08)
    const flat = 0.27 * (1 - baby * 0.35)
    const neck = 0.34 * vary(shape.neck, 0.7) * (1 - baby * 0.4)
    const y = B * 0.98
    let z = -(dz + flat + 0.06)
    const pelvis = b.joint('pelvis', root, v3(0, y, z))
    const s1 = b.joint('spine-1', pelvis, v3(0, y, (z += flat * 0.9)))
    const s2 = b.joint('spine-2', s1, v3(0, y + dy, (z += dz)))
    const s3 = b.joint('spine-3', s2, v3(0, y + dy, (z += 0.12)))
    const s4 = b.joint('spine-4', s3, v3(0, y, (z += dz)))
    const chest = b.joint('chest', s4, v3(0, y, (z += flat)))
    const n1 = b.joint('neck-1', chest, v3(0, y + neck * 0.35, z + 0.08))
    const skull = v3(0, y + neck + R * 0.55 - old * 0.05, z + 0.13)
    const head = b.joint('head', n1, v3(0, skull.y - R * 0.45, skull.z - R * 0.15))
    const chain = [pelvis, s1, s2, s3, s4, chest]
    const wide = [0.86, 0.94, 1.08, 1.08, 0.98, 1.04]
    const at = b.joints.map((j) => j.at)
    for (let i = 0; i < 5; i++) {
        clay.cone(nth(at, chain[i]), nth(at, chain[i + 1]), B * wide[i], B * wide[i + 1], {
            bone: [chain[i], chain[i + 1]],
            k: 0.07,
        })
    }
    // The heel stands out, as it does on any sock that somebody has worn.
    clay.ball(v3(0, y + dy + B * 0.18, at[s2].z + 0.05), B * 1.04, B * 1.02, B * 1.3, { bone: [s2, s3], k: 0.06 })
    // Loose folds where it bends.
    for (const [bone, side] of [
        [s1, -1],
        [s4, 1],
    ] as const) {
        clay.ball(at[bone].clone().add(v3(0, B * 0.1, side * B * 0.5)), B * 1.1, B * 0.98, B * 0.42, { bone, k: 0.03 })
    }
    clay.ball(v3(0, y, at[chest].z), B * 1.08 * paunch, B * paunch ** 0.5, B * 1.25, {
        bone: chest,
        region: 'belly',
        k: 0.06,
    })
    clay.cone(at[chest], at[n1], B * 1.02, B * 0.96, { bone: [chest, n1], k: 0.08 })
    clay.cone(at[n1], v3(0, skull.y - R * 0.3, skull.z - R * 0.1), B * 0.96, R * 0.62, { bone: [n1, head], k: 0.1 })
    const { both, line } = kindOf(looks, 'toe', TOES)
    const sides = both ? SIDES : [looks.seed % 2 === 0 ? 1 : -1]
    const caps = sides.map((side, n) => {
        const toe = line.map(([x, up, ahead]) => skull.clone().add(v3(x * side * R, up * R, ahead * R)))
        let parent = head
        const cap = toe.slice(0, 3).map((p, i) => (parent = b.joint(`skirt-${n}-${i}`, parent, p)))
        b.joint(`skirt-end-${n}`, parent, nth(toe, 3))
        return cap
    })
    return {
        ...NO_SKIRT,
        // One toe covers all of its crown. What it wears is on its hump then, beside the end of the toe.
        ...(both
            ? {}
            : {
                  perch: {
                      at: v3(-nth(sides, 0) * B * 0.3, y + dy + B * 1.18, at[s2].z - B * 0.35),
                      up: v3(0, 1, 0),
                      bone: s2,
                  },
              }),
        skirts: caps,
        pelvis,
        spine: [s1, s2, s3, s4],
        chest,
        neck: [n1],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, y, at[pelvis].z - B), dir: v3(0, 0.1, -1) },
        backRay: over(at[chest].z, at[pelvis].z - B * 0.4, B),
        path: [...chain.map((j) => at[j]), at[n1], skull],
        torsoM: B,
    }
}

/** The cuff, the darned heel, and the toe. */
function knit(kit: Kit): void {
    const { life, frame, skin, painter, b, rng } = kit
    const { paints } = painter
    const { torsoM: B, pelvis, skirts } = frame
    const at = b.joints.map((j) => j.at)
    const yarn = blend(paints.accent, paints.belly, 0.12)
    const other = blend(paints.belly, paints.accent, 0.1)

    // The cuff: ribs that run along it, turned over once, and dark inside.
    const from = at[pelvis]
    const ribs = 14
    const rows = segments(kit, 12, 8)
    const line: [number, number][] = [
        [0.4, 1],
        [0.1, 1.12],
        [-0.45, 1.2],
        [-1, 1.24],
        [-1.12, 1.36],
        [-0.9, 1.5],
        [-0.5, 1.52],
        [-0.38, 1.42],
        [-0.5, 1.33],
        [-1, 1.1],
        [-0.8, 0.9],
        [-0.3, 0.5],
        [-0.1, 0.01],
    ]
    const low = from.y - 0.004
    sheet(skin, rows, ribs * 4, true, (i, j) => {
        const f = (i / rows) * (line.length - 1)
        const k = Math.min(line.length - 2, Math.floor(f))
        const [z0, r0] = nth(line, k)
        const [z1, r1] = nth(line, k + 1)
        const a = -(j / (ribs * 4)) * Math.PI * 2
        const rib = 0.5 + 0.5 * Math.cos(a * ribs)
        const inside = smoothstep(8.5, 9.5, f)
        const r = lerp(r0, r1, f - k) * B * (1 + (rib - 0.5) * 0.09 * (1 - inside))
        const p = v3(Math.sin(a) * r, Math.max(-low, Math.cos(a) * r), lerp(z0, z1, f - k) * B * 1.05).add(from)
        const c = blend(tone(yarn, lerp(0.72, 1.08, rib)), paints.dark, inside * 0.8)
        return { at: p, color: c, hold: holdTwo(pelvis, pelvis, 0) }
    })

    // The heel: another yarn, sewn on by somebody who meant well.
    const patch = (z: number, across: number, long: number, wide: number, color: typeof yarn, turn: number): void => {
        const n = segments(kit, 8, 5)
        const spot = (u: number, w: number): { at: Vector3; hold: Hold; normal: Vector3 } => {
            const x = across + (u * Math.cos(turn) - w * Math.sin(turn)) * wide
            const y = z + (u * Math.sin(turn) + w * Math.cos(turn)) * long
            const hit = onSkin(kit, v3(Math.sin(x) * 2, 3, y), v3(-Math.sin(x) * 0.75, -1, 0))
            return { at: hit.at.addScaledVector(hit.normal, 0.02), hold: holdAt(kit, hit.at), normal: hit.normal }
        }
        sheet(skin, n, n, false, (i, j) => {
            const u = (j / n) * 2 - 1
            const w = 1 - (i / n) * 2
            // A square whose corners have gone round.
            const soft = 1 - 0.13 * u * u * w * w * 2
            const s = spot(u * soft, w * soft)
            const weave = (Math.floor((u + 1) * 4) + Math.floor((w + 1) * 4)) % 2
            return { at: s.at, color: tone(color, 0.9 + weave * 0.16), hold: s.hold }
        })
        const thread = blend(paints.dark, paints.mark, 0.3)
        for (let k = 0; k < 16; k++) {
            const t = ((k % 4) + 0.5) / 2 - 1
            const [u, w] = [
                [t, 0.9],
                [t, -0.9],
                [0.9, t],
                [-0.9, t],
            ][k >> 2]
            const a = spot(u * 0.86, w * 0.86)
            const c = spot(u * 1.16, w * 1.16)
            a.at.addScaledVector(a.normal, 0.004)
            c.at.addScaledVector(c.normal, 0.003)
            tube(
                skin,
                [a.at, a.at.clone().lerp(c.at, 0.5).addScaledVector(a.normal, 0.01), c.at],
                4,
                () => [0.007, 0.007],
                () => ({ color: thread, hold: a.hold }),
            )
        }
    }
    const [, before = 0, after = 0] = frame.spine
    patch((nth(at, before).z + nth(at, after).z) / 2, 0, B * 1.05, 0.15, yarn, 0)
    // More of them as the years go by.
    const darns = Math.round(life.old * 3 + (rng.chance(0.3) ? 1 : 0))
    for (let k = 0; k < darns; k++) {
        const z = lerp(at[pelvis].z + 0.1, nth(at, frame.chest).z, (k * 0.37 + rng.range(0.05, 0.3)) % 1)
        patch(z, rng.range(-0.1, 0.1), B * 0.5, 0.05, k % 2 === 0 ? other : paints.mark, rng.range(-0.6, 0.6))
    }

    for (const [n, cap] of skirts.entries()) {
        toeOf(kit, n, cap, yarn)
    }
}

/** One toe of the sock. */
function toeOf(kit: Kit, n: number, cap: number[], yarn: Color): void {
    const { looks, frame, head, skin, painter, b } = kit
    const { paints } = painter
    const at = b.joints.map((j) => j.at)
    const { thick, ball } = kindOf(looks, 'toe', TOES)
    const ends = [
        ...cap.map((j) => at[j]),
        nth(
            b.joints,
            b.joints.findIndex((j) => j.name === `skirt-end-${n}`),
        ).at,
    ]
    const R = head.radius
    const root = ends[0].clone().add(v3(0, -R * 0.3, R * 0.1))
    const path = curve([root, ...ends], segments(kit, 20, 12))
    const long = looks.shape.length
    tube(
        skin,
        path,
        segments(kit, 14, 9),
        (t) => {
            const r =
                R * thick * lerp(0.74, 0.3 + long * 0.06, smoothstep(0.05, 0.62, t)) +
                R * 0.1 * thick * smoothstep(0.75, 0.95, t)
            const end = Math.sqrt(Math.max(0.05, 1 - smoothstep(0.86, 1.02, t) ** 2))
            // Too much sock for one head: it falls in folds.
            const fold = 1 + 0.09 * Math.sin(t * 34) * smoothstep(0.05, 0.2, t) * smoothstep(0.62, 0.45, t)
            return [r * end * fold, r * end * fold * 0.86]
        },
        (t, angle) => {
            const tip = smoothstep(0.6, 0.64, t)
            const stripe = looks.pattern === 'stripes' ? smoothstep(0.1, 0.5, Math.sin(t * 24)) : 0
            const c = blend(blend(paints.base, paints.mark, stripe * 0.85), yarn, tip)
            const seam = smoothstep(0.03, 0, Math.abs(t - 0.62))
            const f = clamp01(t * 1.05 - 0.16) * 3
            const k = Math.min(1, Math.floor(f))
            return {
                color: tone(
                    blend(c, paints.dark, seam * 0.4),
                    0.84 + 0.12 * Math.sin(angle) + 0.1 * Math.sin(angle * 9 + t * 60),
                ),
                hold: t < 0.16 ? holdTwo(frame.head, cap[0], t / 0.16) : holdTwo(cap[k], cap[k + 1], clamp01(f - k)),
            }
        },
    )
    if (ball) {
        bead(
            kit,
            nth(ends, ends.length - 1),
            R * 0.3 * Math.sqrt(thick),
            paints.belly,
            holdOne(cap.at(-1) ?? frame.head),
        )
    }
}
