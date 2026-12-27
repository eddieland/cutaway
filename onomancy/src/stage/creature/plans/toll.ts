import type { Vector3 } from 'three'
import { Color } from 'three'

import { clamp01, lerp, smoothstep } from '../../core/rng.ts'
import { both, brows, lids } from '../acting.ts'
import type { Hinge, WingPlan } from '../frame.ts'
import { SIDES, nth, v3, vary } from '../frame.ts'
import { bead, chainOf } from '../growths.ts'
import { blend, holdAlong, holdOne, holdTwo, sheet, tone, tube } from '../mesh-buffer.ts'
import type { Kit } from '../parts.ts'
import { curve, segments } from '../parts.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { WALK, handed } from '../plan.ts'
import type { Pose } from '../pose.ts'
import { arc, hold, rise, swing } from '../pose.ts'
import type { Hold } from '../skinning.ts'

/** Somebody heard. It stops where it is, and looks to one side. */
function caught(p: Pose, on: number, side: number): void {
    p.squash -= on * 0.07
    p.gazeX += on * side * 0.75
    p.gazeOn += on
    p.pupil -= on * 0.3
    lids(p, -on * 0.4, 0)
    brows(p, on * 0.7, -on * 0.8)
    p.smile -= on * 0.35
    p.blush += on * 1.2
}

const MOVES: Plan['moves'] = {
    /** It comes down like a leaf, and pulls the bell over its eyes. */
    nap: {
        lengthS: 4,
        beat: 0.5,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const lie = rise(0.1, 0.52, u)
            const falls = arc(0.1, 0.54, u)
            const slow = Math.sin(t * 1.6)
            p.crouch += lie * 0.98
            p.shiftX += Math.sin(u * 22) * falls * 0.07
            p.roll += Math.cos(u * 22) * falls * 0.2 + lie * side * 0.12
            p.tuck += rise(0.5, 0.62, u) * 0.92
            p.headP += lie * 0.1
            p.headR += lie * side * 0.12
            lids(p, 0.5 * rise(0, 0.2, u) + lie * 0.7, lie * 0.5)
            p.flare += lie * 0.5
            p.puff += lie * slow * 0.8
            p.smile += lie * 0.4
            m.voice(0.08, 'sigh', 0.3)
            m.voice(0.66, 'snore', 0.25)
            m.voice(0.97, 'snore', 0.25)
        },
    },
    /** All of it swings, once. It is very loud. It would like to say that that was somebody else. */
    rush: {
        lengthS: 2.3,
        beat: 0.42,
        play: (m) => {
            const { pose: p, u, side, big } = m
            const back = hold(0.02, 0.22, 0.3, 0.38, u)
            const out = hold(0.34, 0.43, 0.46, 0.6, u)
            const shame = hold(0.6, 0.64, 0.86, 1, u)
            p.pitch += out * 0.95 - back * 0.6
            p.hop += back * 0.1 + out * 0.06
            p.hopZ += out * 0.36 * big - back * 0.1
            p.squash += arc(0.41, 0.5, u) * 0.14
            p.shiver += hold(0.42, 0.44, 0.5, 0.6, u) * 1.2
            p.flare += back * 0.6 - out * 0.4
            lids(p, (back + out) * 0.6 * (1 - shame), out * 0.5)
            caught(p, shame, side)
            m.voice(0.1, 'ask', 0.4)
            m.voice(0.42, 'roar', 1.2)
            m.thud(0.42, -1, 0.8)
            m.voice(0.8, 'ask', 0.2)
        },
    },
    /** Straight down, and the bell comes down after it. There is only a bell, and it has feet. */
    guard: {
        lengthS: 2.1,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.02, 0.13, 0.84, 1, u)
            const jolt = hold(0.36, 0.4, 0.44, 0.6, u)
            const peep = hold(0.62, 0.68, 0.76, 0.82, u)
            p.crouch += on
            p.tuck += on * 1 - peep * 0.55
            p.flare += on * 0.6
            p.squash += jolt * 0.1
            p.shiver += jolt * 1.2
            p.gazeX += peep * side * 0.5
            p.gazeOn += peep
            m.voice(0.05, 'yelp', 0.2)
            m.thud(0.13, -1, 0.3)
            m.voice(0.69, 'ask', 0.15)
        },
    },
    /** It comes down in a wide curve, and the bell comes down last. It rings once, and that is all. */
    fall: {
        lengthS: 2.9,
        beat: 0.5,
        staysS: 5,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const sway = swing(0, 0.4, 1.5, u)
            const sinks = rise(0.16, 0.5, u)
            const down = rise(0.5, 0.58, u)
            p.crouch += sinks
            p.shiftX += sway * 0.1 * side
            p.roll += sway * 0.3 * side + down * 0.2 * side
            p.pitch += down * 0.16
            p.tuck += down * 0.62
            p.squash += arc(0.49, 0.6, u) * 0.12
            p.shiver += hold(0.5, 0.52, 0.56, 0.7, u) * 0.8
            p.headP += sinks * 0.2
            lids(p, 0.35 + down * 0.75, down * 0.4)
            brows(p, 0.4, -0.8)
            p.puff += down * Math.sin(t * 2.2) * 0.5
            p.tongue += down
            p.jaw += 0.1 + down * 0.15
            p.smile -= 0.5 - down * 0.4
            m.voice(0.06, 'ask', 0.3)
            m.voice(0.3, 'yelp', 0.4)
            m.voice(0.72, 'sigh', 0.5)
            m.thud(0.52, -1, 0.8)
        },
    },
    /** It dances where nobody can see. Then somebody can. */
    play: {
        lengthS: 4,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.14, 0.24, 0.66, 0.7, u)
            const looks = arc(0.01, 0.14, u)
            const seen = hold(0.7, 0.72, 0.9, 1, u)
            const beat = u * 26
            p.headY += looks * 0.9 * Math.sin(u * 45)
            p.hop += on * (0.12 + 0.05 * Math.sin(beat))
            p.roll += on * Math.sin(beat * 0.5) * 0.28
            p.hopX += on * Math.sin(beat * 0.5) * 0.14
            const around = rise(0.36, 0.56, u)
            p.spin += around >= 1 ? 0 : around * Math.PI * 2 * side
            both(p, on * 0.4, on * (0.6 + 0.4 * Math.sin(beat)), 0)
            p.flare += on * 0.8
            p.hindLz += on * Math.sin(beat) * 0.7
            p.hindRz -= on * Math.sin(beat) * 0.7
            p.smile += on
            lids(p, 0, on * 0.7)
            caught(p, seen, side)
            m.voice(0.26, 'happy', 0.3)
            m.voice(0.46, 'happy', 0.5)
            m.voice(0.62, 'happy', 0.8)
            m.voice(0.86, 'ask', 0.2)
        },
    },
    /** One crumb at a time, and it looks round after each. */
    eat: {
        lengthS: 3.6,
        beat: 0.34,
        play: (m) => {
            const { pose: p, u, side } = m
            const first = hold(0.04, 0.14, 0.22, 0.3, u)
            const second = hold(0.46, 0.54, 0.64, 0.72, u)
            const listens = hold(0.3, 0.35, 0.42, 0.47, u)
            p.bow += (first + second) * 0.96
            p.jaw += (arc(0.12, 0.18, u) + arc(0.17, 0.23, u) + arc(0.52, 0.58, u) + arc(0.58, 0.64, u)) * 0.45
            both(p, 0, (first + second) * 0.3, (first + second) * 0.4)
            caught(p, listens * 0.7, side)
            const glad = rise(0.74, 0.84, u)
            p.smile += glad
            p.hop += arc(0.8, 0.96, u) * 0.1
            lids(p, glad * 0.2, glad * 0.8)
            p.blush += glad * 0.5
            m.voice(0.15, 'munch', 0.25)
            m.voice(0.55, 'munch', 0.25)
            m.voice(0.62, 'munch', 0.25)
            m.voice(0.86, 'happy', 0.35)
        },
    },
}

/** It floats, it lives under a bell, and it would like not to be heard. */
export const toll: Plan = {
    build,
    addParts: bell,
    moves: MOVES,
    manner: {
        ...WALK,
        upright: true,
        speedM: 0.8,
        turnRadS: 2.4,
        travel: 1,
        bob: 0,
        waddle: 0.11,
        nod: 0,
        hips: 0.65,
        headTurnRad: 0.7,
        bow: { crouch: 0.9, pitch: 0.55, neck: 0.4, head: 0.4 },
        gait: 'swim',
        airborne: true,
        scratch: 'hand',
        // It looks up at people, from under its bell.
        mien: { headP: -0.2, browL: 0.3, browR: 0.3, angle: -0.5, lidL: -0.05, lidR: -0.05, smile: -0.05, gazeY: 0.05 },
        tuck: { limbs: 0.5, head: [0, -0.5], small: 0, sink: 0, curl: [0, 0] },
    },
    figure: {
        wide: 1.04,
        under: [0, -0.3, 0.95],
        lie: [0, -1, -0.12],
        frontFirst: true,
        face: { snout: 0.42, eyes: 1.2, up: -0.12, apart: 0.04, horns: 0.4, ears: 0.66, jaw: 0.5, grin: 0.75 },
    },
}

/** How wide the bell is at each height, for four kinds: a church bell, a sleigh bell, a hat, and a flower. */
const BELLS: readonly (readonly [number, number][])[] = [
    [
        [1, 0],
        [0.9, 0.09],
        [0.74, 0.26],
        [0.63, 0.5],
        [0.58, 0.74],
        [0.46, 0.9],
        [0.2, 0.99],
        [0.001, 1],
    ],
    [
        [0.94, 0],
        [0.9, 0.05],
        [0.95, 0.2],
        [0.93, 0.44],
        [0.79, 0.68],
        [0.56, 0.86],
        [0.27, 0.97],
        [0.001, 1],
    ],
    [
        [1.14, 0],
        [0.98, 0.05],
        [0.76, 0.22],
        [0.58, 0.48],
        [0.4, 0.74],
        [0.24, 0.96],
        [0.12, 1.14],
        [0.001, 1.22],
    ],
    [
        [1.12, -0.05],
        [0.96, 0.02],
        [0.79, 0.18],
        [0.74, 0.42],
        [0.68, 0.66],
        [0.48, 0.86],
        [0.22, 0.97],
        [0.001, 1],
    ],
]

const RIBBONS = 5

interface Sizes {
    /** The face, and the small body under it. */
    R: number
    B: number
    /** The middle of the brim, and how large the bell is. */
    brim: Vector3
    wide: number
    tall: number
}

function build({ looks, life, b, root, fat, paunch, lean }: Made): Bones {
    const { shape } = looks
    const { baby, old } = life
    const { clay } = b
    const R = 0.31 * vary(shape.head, 0.2) * (1 + baby * 0.16)
    const B = 0.19 * vary(shape.bulk, 0.4) * fat
    const legs = 0.12 * vary(shape.legs, 0.8) * (1 - baby * 0.3)
    const hoverM = 0.46 + baby * 0.08
    const y = hoverM + legs + B * 0.7
    const pelvis = b.joint('pelvis', root, v3(0, y, -0.01))
    const spine = b.joint('spine-1', pelvis, v3(0, y + B * 0.35, -0.01))
    const chest = b.joint('chest', spine, v3(0, y + B * 0.75, -0.01))
    const skull = v3(0, y + B * 0.8 + R * 0.66 + 0.05 * shape.neck - old * 0.02, 0.02)
    const n1 = b.joint('neck-1', chest, v3(0, skull.y - R * 0.76, 0))
    const head = b.joint('head', n1, v3(0, skull.y - R * 0.5, skull.z - R * 0.1))
    const at = b.joints.map((j) => j.at)
    clay.ball(v3(0, y, 0), B * 1.02, B * 0.94, B * 0.96, { bone: [pelvis, spine] })
    clay.ball(v3(0, y - B * 0.05, B * 0.2), B * 0.86 * paunch, B * 0.8, B * 0.82 * paunch, {
        bone: spine,
        region: 'belly',
        k: 0.07,
    })
    clay.cone(at[chest], v3(0, skull.y - R * 0.3, skull.z), B * 0.72, R * 0.62, { bone: [chest, n1], k: 0.08 })
    const r = 0.046 * lean
    for (const side of SIDES) {
        b.limb(
            {
                name: `foot-${handed(side)}`,
                kind: 'arm',
                side,
                front: false,
                phase: side > 0 ? 0 : 0.5,
                parent: pelvis,
                style: 'pad',
            },
            v3(B * 0.44 * side, y - B * 0.6, 0),
            v3(B * 0.5 * side, hoverM + legs * 0.5, 0.05),
            v3(B * 0.48 * side, hoverM + 0.05, 0.01),
            [r * 1.2, r, r],
            { wide: r * 1.5, long: r * 2.1, high: r * 1.05, toes: 3, out: 0.25 },
        )
    }
    const { brim, wide, tall } = bellOf(looks, life.baby, R, skull)
    // It turns about the middle of the face, so its front comes down over the eyes and never through them.
    const hat = b.joint('hat', head, skull.clone().add(v3(0, R * 0.1, R * 0.12)))
    const sway = b.joint('sway', hat, brim.clone().add(v3(0, tall * 0.3, 0)))
    const skirts = [[sway]]
    // What it rings with. It holds its legs apart so as not to.
    const low = y - B * 0.8
    skirts.push(
        chainOf(b, 'clapper', pelvis, [v3(0, low + 0.02, 0), v3(0, low - legs * 0.34, 0), v3(0, low - legs * 0.7, 0)]),
    )
    const long = lerp(0.8, 1.3, shape.length) * (1 - baby * 0.35)
    for (let i = 0; i < RIBBONS; i++) {
        const { from, points } = ribbonOf(looks.seed, i, brim, wide, Math.min(long, brim.y - 0.35))
        skirts.push(chainOf(b, `ribbon-${i}`, sway, [from, ...points]))
    }
    const wings = SIDES.map((side): WingPlan => {
        const from = v3(side * B * 0.8, at[chest].y - B * 0.1, 0.02)
        const hung = b.joint(`wing-${handed(side)}-high`, chest, from)
        const tip = b.joint(`high-tip-${handed(side)}`, hung, from.clone().add(handLine(side, 0.16)))
        return { side, low: false, joints: [hung, tip] }
    })
    // Whatever it has on its head is on the bell, where people can see it.
    const kind = nth(BELLS, looks.seed % BELLS.length)
    const r1 = wideAt(kind, 0.74) * wide * 0.94
    const spot = v3(Math.sin(0.5) * r1, 0.74 * tall, Math.cos(0.5) * r1)
    const perch = { at: tilt(looks, baby, spot).add(brim), up: tilt(looks, baby, v3(0.25, 1, 0.42)), bone: sway }
    const hinges: Hinge[] = [{ joint: hat, channel: 'tuck', from: 0, to: 1, axis: 'x', by: 1.25 }]
    return {
        perch,
        skirts,
        skirtRing: { center: v3(0, 0, 0), radius: 0, fall: 0 },
        wings,
        hinges,
        pelvis,
        spine: [spine],
        chest,
        neck: [n1],
        head,
        skull,
        skullM: R,
        hoverM,
        rump: { at: v3(0, y, -B * 0.9), dir: v3(0, -0.2, -1) },
        backRay: (t, across) => ({
            from: v3(across * B * 1.2, lerp(at[chest].y, y - B * 0.4, t), -3),
            dir: v3(-across * 0.2, 0, 1),
        }),
        path: [at[pelvis], at[chest], skull],
        torsoM: B,
    }
}

function bellOf(looks: Made['looks'], baby: number, R: number, skull: Vector3): Omit<Sizes, 'R' | 'B'> {
    const { shape } = looks
    return {
        // People look down at it, so the bell sits on the back of its head. There it hides no eyes.
        brim: skull.clone().add(v3(0, R * lerp(0.56, 0.62, baby), -R * lerp(0.4, 0.46, baby))),
        // It was made for somebody larger.
        wide: R * lerp(1.7, 2.05, shape.bulk),
        tall: R * lerp(1.95, 2.7, shape.snout),
    }
}

/** It sits as its last knock left it. */
function tilt({ seed, shape }: Made['looks'], baby: number, p: Vector3): Vector3 {
    const lean = ((Math.floor(seed / 4) % 7) - 3) * 0.045
    return p.applyAxisAngle(X, -0.42 - 0.1 * shape.round - 0.14 * baby).applyAxisAngle(Z, lean)
}

/** How wide a kind of bell is at a height, both as parts of its size. */
function wideAt(kind: readonly (readonly [number, number])[], up: number): number {
    const next = kind.findIndex(([, y]) => y >= up)
    const [r0, y0] = nth(kind, Math.max(0, next - 1))
    const [r1, y1] = nth(kind, Math.max(1, next))
    return lerp(r0, r1, clamp01((up - y0) / Math.max(0.01, y1 - y0)))
}

/** Where a ribbon is tied to the brim, and how it hangs. None is as long as its neighbor. */
function ribbonOf(
    seed: number,
    i: number,
    brim: Vector3,
    wide: number,
    long: number,
): { from: Vector3; points: Vector3[] } {
    // From one ear round the back to the other.
    const a = lerp(1.35, Math.PI * 2 - 1.35, i / (RIBBONS - 1))
    const out = v3(Math.sin(a), 0, Math.cos(a))
    const own = long * (0.72 + 0.28 * Math.sin(seed * 0.37 + i * 2.3))
    const from = brim
        .clone()
        .addScaledVector(out, wide * 0.93)
        .add(v3(0, wide * 0.03, 0))
    const points = [0.34, 0.67, 1].map((t) =>
        from
            .clone()
            .addScaledVector(out, own * (0.2 * t + 0.12 * Math.sin(t * 5 + i)))
            .add(v3(0, -own * t, -own * 0.34 * t * t)),
    )
    return { from, points }
}

const handLine = (side: number, long: number): Vector3 =>
    v3(side * 0.78, -0.55, 0.3)
        .normalize()
        .multiplyScalar(long)

/** The bell, what is inside it, its ribbons, and two small ends of ribbon for hands. */
function bell(own: Kit): void {
    // Metal and silk: whatever its coat is, they have no hair on them.
    const kit = { ...own, skin: own.hard }
    const { looks, life, frame, head, painter, b, skin } = kit
    const { paints } = painter
    const { seed, shape } = looks
    const at = b.joints.map((j) => j.at)
    const R = head.radius
    const { brim, wide, tall } = bellOf(looks, life.baby, R, frame.skull)
    const kind = nth(BELLS, seed % BELLS.length)
    const [sway, clapper, ...ribbons] = frame.skirts
    const hung = holdOne(nth(sway, 0))
    const place = (p: Vector3): Vector3 => tilt(looks, life.baby, p).add(brim)

    const metal = blend(paints.accent, paints.horn, 0.18)
    const second = blend(paints.mark, paints.belly, 0.15)
    const silk = blend(vivid(paints.accent), paints.belly, 0.12)
    const pale = blend(paints.belly, new Color('#fff6e6'), 0.4)
    const inside = blend(paints.dark, paints.accent, 0.3)
    const n = segments(kit, 48, 26)
    const outer = kind.length
    const scallops = seed % 4 === 3 ? 6 : 0
    const motif = Math.floor(seed / 16) % 4
    const cracked = Math.floor(seed / 64) % 3 === 0
    sheet(skin, outer * 2 - 2, n, true, (i, j) => {
        // From the middle of the inside, down to the lip, and up the outside.
        const inner = i < outer - 1
        const k = inner ? outer - 1 - i : i - outer + 1
        const [r, up] = nth(kind, k)
        const a = (j / n) * Math.PI * 2
        const wave = scallops > 0 ? 1 + 0.09 * Math.cos(a * scallops) * (1 - clamp01(up * 2.4)) : 1
        const size = inner ? 0.93 : 1
        const p = v3(Math.sin(a) * r * wide * wave * size, up * tall * size, Math.cos(a) * r * wide * wave * size)
        const band = k === 1 || k === 4
        let c = band ? second : tone(metal, 0.9 + 0.2 * clamp01(up))
        if (cracked && !inner && k < 4 && Math.abs(a - 0.62 - 0.05 * (k % 2)) < Math.PI / n) {
            c = paints.dark
        }
        return { at: place(p), color: inner ? tone(inside, 0.85) : c, hold: hung, gloss: inner ? 0.1 : 0.62 }
    })

    // What is on its bell: moons, buttons, a wavy line, or nothing but its rings.
    const row = (up: number): number => wideAt(kind, up)
    const on = (a: number, up: number): Vector3 => {
        const r = row(up) * wide * 1.005
        return place(v3(Math.sin(a) * r, up * tall, Math.cos(a) * r))
    }
    if (motif === 0 || motif === 1) {
        const many = motif === 0 ? 7 : 11
        for (let k = 0; k < many; k++) {
            const a = (k / many) * Math.PI * 2
            const size = wide * (motif === 0 ? 0.085 : 0.045) * (k % 2 === 0 ? 1 : 0.7)
            bead(kit, on(a, 0.38 + (k % 2) * 0.08), size, k % 2 === 0 ? second : paints.belly, hung)
        }
    } else if (motif === 2) {
        const steps = segments(kit, 72, 36)
        const line = Array.from({ length: steps + 1 }, (_, k) => {
            const a = (k / steps) * Math.PI * 2
            return on(a, 0.4 + 0.07 * Math.sin(a * 7))
        })
        tube(
            skin,
            line,
            5,
            () => [wide * 0.026, wide * 0.026],
            () => ({ color: second, hold: hung, gloss: 0.5 }),
        )
    }

    // A loop to hang it up by. Nobody has.
    const top = nth(kind, kind.length - 1)[1] * tall
    const ring = wide * 0.17
    const bends = segments(kit, 18, 10)
    const loop = Array.from({ length: bends + 1 }, (_, k) => {
        const a = (k / bends) * Math.PI * 2
        return place(v3(Math.sin(a) * ring, top + ring * 0.8 - Math.cos(a) * ring, 0))
    })
    tube(
        skin,
        loop,
        segments(kit, 8, 5),
        () => [ring * 0.3, ring * 0.3],
        () => ({ color: tone(metal, 0.85), hold: hung, gloss: 0.62 }),
    )

    // The clapper: a cord, and a ball that is tied up in a scarf so that it does not ring. It rings.
    const cord = clapper.map((j) => nth(at, j))
    const last = nth(cord, cord.length - 1)
    const end = last.clone().add(last).sub(nth(cord, 0))
    tube(
        skin,
        [...cord, end],
        segments(kit, 7, 5),
        () => [R * 0.045, R * 0.045],
        (t) => ({ color: paints.dark, hold: holdAlong(clapper, t) }),
    )
    const tied = holdOne(nth(clapper, clapper.length - 1))
    bead(kit, end, R * 0.24, metal, tied)
    bead(kit, end.clone().add(v3(0, R * 0.2, 0)), R * 0.1, second, tied)

    for (const [i, chain] of ribbons.entries()) {
        const points = chain.map((j) => nth(at, j))
        const tail = nth(points, points.length - 1)
        const out = tail
            .clone()
            .add(tail)
            .sub(nth(points, points.length - 2))
        ribbon(kit, [...points, out], R * lerp(0.36, 0.52, shape.round), i % 2 === 0 ? silk : pale, (t) => ({
            ...(t < 0.04 ? hung : holdAlong(chain, t)),
        }))
        bead(kit, nth(points, 0), R * 0.1, metal, hung)
    }
    for (const { side, joints } of frame.wings ?? []) {
        const from = nth(at, joints[0])
        const long = R * 0.95
        const points = [0, 0.4, 0.8, 1.1].map((t) =>
            from
                .clone()
                .add(handLine(side, long * t))
                .add(v3(0, Math.sin(t * 4) * R * 0.08, 0)),
        )
        ribbon(kit, points, R * 0.34, silk, (t) => holdTwo(joints[0], joints[1], smoothstep(0.2, 0.7, t)))
    }
}

/** Flat, with a cut end like the tail of a swallow, and a darker line along each edge. */
function ribbon(
    kit: Kit,
    points: Vector3[],
    wide: number,
    color: ReturnType<typeof tone>,
    held: (t: number) => Hold,
): void {
    const { dark } = kit.painter.paints
    tube(
        kit.skin,
        curve(points, segments(kit, 14, 8)),
        segments(kit, 10, 6),
        (t) => [wide * lerp(0.62, 1, t) * (t > 0.97 ? 0.8 : 1) * 0.5, 0.009],
        (t, angle) => {
            const edge = Math.abs(Math.cos(angle))
            return {
                color: blend(tone(color, lerp(1.04, 0.82, t)), dark, edge > 0.8 ? 0.28 : 0),
                hold: held(t),
                wind: t * 0.7,
            }
        },
        v3(0, 0, 1),
    )
}

/** The same color with nothing grey in it, as silk has it. */
function vivid(color: Color): Color {
    const hsl = { h: 0, s: 0, l: 0 }
    color.getHSL(hsl)
    return new Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.25 + 0.1), lerp(hsl.l, 0.5, 0.4))
}

const X = v3(1, 0, 0)
const Z = v3(0, 0, 1)
