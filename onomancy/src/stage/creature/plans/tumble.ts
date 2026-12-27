import { Color } from 'three'

import { clamp01, lerp, smoothstep } from '../../core/rng.ts'
import { both, ears, fierce, heel, lids } from '../acting.ts'
import { SIDES, v3, vary } from '../frame.ts'
import { blend, holdOne, tone, tube } from '../mesh-buffer.ts'
import type { Kit } from '../parts.ts'
import { curve, segments } from '../parts.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, handed } from '../plan.ts'
import type { Pose } from '../pose.ts'
import { arc, hold, rise } from '../pose.ts'

/** In a ball: how far. The eyes shut, because it knows what comes next. */
function balled(p: Pose, on: number): void {
    p.tuck += on
    p.crouch += on
    lids(p, on * 0.5, on * 0.6)
    ears(p, -on * 0.6)
}

const MOVES: Plan['moves'] = {
    /** On one cheek, with the burrs up. It rocks as it breathes. */
    nap: {
        lengthS: 3.6,
        beat: 0.5,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const lie = rise(0.14, 0.5, u)
            const slow = Math.sin(t * 1.9)
            balled(p, lie)
            lids(p, rise(0, 0.2, u) * 0.8, lie * 0.3)
            p.tipPitch += lie * (0.42 + slow * 0.06)
            p.tipRoll += lie * side * 0.62
            p.puff += lie * slow * 0.5
            p.jaw += lie * Math.max(0, slow) * 0.16
            p.smile += lie * 0.4
            m.voice(0.14, 'sigh', 0.4)
            m.voice(0.58, 'snore', 0.6)
            m.voice(0.94, 'snore', 0.6)
        },
    },
    /** Once over, into whoever it is, and back the way it came. */
    rush: {
        lengthS: 1.8,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, big } = m
            const back = hold(0.03, 0.18, 0.26, 0.34, u)
            const go = rise(0.28, 0.5, u)
            const home = rise(0.54, 0.86, u)
            balled(p, hold(0.08, 0.2, 0.86, 0.97, u))
            p.hopZ += (go - home) * 0.9 * big - back * 0.12
            p.tipPitch += (go - home) * Math.PI * 2 - back * 0.5
            p.hop += arc(0.52, 0.72, u) * 0.22
            p.squash += hold(0.49, 0.52, 0.55, 0.66, u) * 0.16
            fierce(p, hold(0.02, 0.08, 0.2, 0.3, u))
            // It meant to land like that.
            p.roll += hold(0.86, 0.92, 0.95, 1, u) * 0.12 * m.side
            m.voice(0.1, 'roar', 0.7)
            m.thud(0.5, -1, 1)
            m.thud(0.74, -1, 0.5)
        },
    },
    /** Nobody is home. One eye looks out to see whether that worked. */
    guard: {
        lengthS: 1.9,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.02, 0.1, 0.84, 1, u)
            const jolt = hold(0.34, 0.38, 0.42, 0.6, u)
            const peek = hold(0.6, 0.66, 0.78, 0.82, u)
            balled(p, on)
            p.tipPitch += on * 0.75 - jolt * 0.35 - peek * 0.3
            p.hopZ -= jolt * 0.1
            p.squash += jolt * 0.12
            p.shiver += jolt
            lids(p, on * 0.8, 0)
            if (side > 0) {
                p.lidL -= peek * 1.5
                p.browL += peek
            } else {
                p.lidR -= peek * 1.5
                p.browR += peek
            }
            m.voice(0.08, 'grumble', 0.5)
            m.voice(0.64, 'ask', 0.3)
        },
    },
    cower: {
        lengthS: 2.6,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, t } = m
            const on = hold(0.02, 0.1, 0.82, 1, u)
            balled(p, on)
            p.tipPitch += on * (1.1 + Math.sin(t * 31) * 0.03)
            p.shiver += on * 1.2
            lids(p, on, 0.4 * on)
            p.smile -= on
            m.voice(0.04, 'yelp', 0.6)
        },
    },
    /** Sideways, all the way over, and then the other way because it was good. */
    play: {
        lengthS: 3.2,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side } = m
            const over = rise(0.1, 0.42, u) - rise(0.52, 0.84, u)
            balled(p, hold(0.04, 0.14, 0.82, 0.92, u) * 0.8)
            lids(p, -0.45, 0)
            p.tipRoll += over * Math.PI * 2 * side
            p.hopX -= over * 0.9 * side
            p.hop += arc(0.42, 0.52, u) * 0.12
            p.smile += 1
            p.jaw += 0.35
            p.tongue += 0.5
            const giddy = hold(0.86, 0.92, 0.96, 1, u)
            p.roll += Math.sin(m.t * 9) * giddy * 0.14
            p.gazeX += Math.sin(m.t * 12) * giddy * 0.5
            both(p, giddy * 0.7, giddy * 0.3, 0)
            m.voice(0.06, 'ask', 0.6)
            m.voice(0.24, 'happy', 0.9)
            m.voice(0.66, 'happy', 1)
        },
    },
    /** It falls into its supper face first, and rocks there until the bowl is empty. */
    eat: {
        lengthS: 3.2,
        beat: 0.22,
        play: (m) => {
            const { pose: p, u, t } = m
            const down = hold(0.06, 0.18, 0.56, 0.66, u)
            const bites = Math.max(0, Math.sin(t * 15)) * hold(0.18, 0.22, 0.5, 0.56, u)
            const full = rise(0.68, 0.8, u)
            p.bow += down
            p.pitch += down * 0.12 + bites * 0.12
            p.jaw += bites * 0.8 + arc(0.8, 0.96, u) * 0.3
            heel(p, 1, 0, down * (0.25 + bites * 0.15), -down * 0.3)
            heel(p, -1, 0, down * (0.4 - bites * 0.15), -down * 0.3)
            // Then it sits back and pats what it did.
            p.sit += full
            p.puff += full * 0.8
            both(p, -0.35 * full, (0.05 + Math.sin(t * 11) * 0.08) * full, 0.25 * full)
            lids(p, down * 0.3 + full * 0.35, full * 0.6)
            p.smile += full
            p.blush += full * 0.5
            m.voice(0.2, 'munch', 0.9)
            m.voice(0.32, 'munch', 0.8)
            m.voice(0.44, 'munch', 0.9)
            m.voice(0.82, 'happy', 0.6)
        },
    },
}

/** A ball with a face on it, in a coat of blunt burrs. It is all head, and its hands and feet go in when it rolls. */
export const tumble: Plan = {
    build,
    addParts: burrs,
    moves: MOVES,
    manner: {
        ...WALK,
        gait: 'roll',
        upright: true,
        speedM: 1.25,
        turnRadS: 3.4,
        travel: 0.9,
        bob: 0.03,
        waddle: 0.16,
        nod: 0.02,
        hips: 1,
        headTurnRad: 0.4,
        bow: { crouch: 0.9, pitch: 0.45, neck: 0, head: 0.5 },
        sitFeet: 0.8,
        scratch: 'hand',
        tuck: { limbs: 0.8, head: [0, 0], small: 0, sink: 0, curl: [0, 0] },
    },
    figure: {
        wide: 1.02,
        under: [0, -0.62, 0.78],
        lie: [0, -0.4, -1],
        frontFirst: true,
        paleHips: true,
        face: { snout: 0.4, eyes: 0.8, up: 0.2, ears: 0.55, horns: 0.6, jaw: 0.6, grin: 0.9 },
    },
}

function build({ looks, life, b, root, paunch, lean, stubby }: Made): Bones {
    const { shape } = looks
    const { baby, girth } = life
    const { clay } = b
    const R = 0.5 * vary(shape.bulk, 0.24) * vary(shape.head, 0.12) * (1 + 0.07 * girth) * (1 + baby * 0.1)
    const leg = 0.13 * vary(shape.legs, 0.9) * stubby
    const y = leg + R * 0.94
    const pelvis = b.joint('pelvis', root, v3(0, leg + R * 0.55, -R * 0.1))
    const spine = b.joint('spine-1', pelvis, v3(0, y - R * 0.2, -R * 0.08))
    const chest = b.joint('chest', spine, v3(0, y, -R * 0.05))
    const skull = v3(0, y, 0)
    const head = b.joint('head', chest, skull)
    const at = b.joints.map((j) => j.at)
    clay.ball(skull, R * paunch ** 0.4, R * 0.98, R * 0.98, { bone: head })
    clay.ball(v3(0, y - R * 0.24, R * 0.06), R * 0.92 * paunch ** 0.5, R * 0.78, R * 0.9, {
        bone: head,
        region: 'belly',
        k: 0.1,
    })
    const r = R * 0.13 * lean
    for (const side of SIDES) {
        b.limb(
            {
                name: `leg-${handed(side)}`,
                kind: 'leg',
                side,
                front: false,
                phase: side > 0 ? 0 : 0.5,
                parent: pelvis,
                style: 'pad',
            },
            v3(R * 0.36 * side, leg + R * 0.3, R * 0.08),
            v3(R * 0.42 * side, leg * 0.6 + R * 0.1, R * 0.16),
            v3(R * 0.42 * side, 0.07, R * 0.12),
            [r * 1.5, r * 1.3, r * 1.15],
            { wide: r * 1.6, long: r * 2.1, high: r * 1.05, toes: 3, out: 0.3 },
        )
        b.limb(
            {
                name: `arm-${handed(side)}`,
                kind: 'arm',
                side,
                front: true,
                phase: side > 0 ? 0.5 : 0,
                parent: chest,
                style: 'hand',
            },
            v3(R * 0.84 * side, y - R * 0.14, R * 0.3),
            v3(R * 1.12 * side, y - R * 0.34, R * 0.42),
            v3(R * 1.2 * side, y - R * 0.44, R * 0.62),
            [r * 1.1, r, r * 0.95],
            { wide: r * 1.05, long: r * 1.2, high: r, toes: 3 },
        )
    }
    // Nobody rolls on a chimney. It takes in what is on its head before it goes.
    const aside = looks.seed % 2 === 0 ? 0.4 : -0.4
    const top = v3(aside * R, y + R * 0.9, -R * 0.04)
    const perch = b.joint('perch', head, top)
    return {
        ...NO_SKIRT,
        perch: { at: top, up: v3(aside * 0.6, 1, 0), bone: perch },
        hinges: [{ joint: perch, channel: 'tuck', from: 0.4, to: 0, axis: 'size', by: 1 }],
        ball: skull,
        burrM: R * 0.2,
        pelvis,
        spine: [spine],
        chest,
        neck: [],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, y - R * 0.3, -R * 0.9), dir: v3(0, 0.1, -1) },
        backRay: (t, across) => ({
            from: v3(across * R * 0.8, y + Math.cos(lerp(0.2, 2, t)) * 2, -Math.sin(lerp(0.2, 2, t)) * 2),
            dir: v3(-across * 0.1, -Math.cos(lerp(0.2, 2, t)), Math.sin(lerp(0.2, 2, t))),
        }),
        path: [at[pelvis], at[chest], v3(0, y + R * 0.4, 0)],
        torsoM: R * 0.8,
    }
}

/** Leaves of thick felt that lie over each other from the face to the back, as those of an artichoke do. */
function burrs(kit: Kit): void {
    const { looks, life, head, rng, skin, painter, b } = kit
    const { paints } = painter
    const { center, radius: R } = head
    const { round, bulk } = looks.shape
    const grown = lerp(0.35, 1, smoothstep(0, 0.55, life.age))
    const count = segments(kit, Math.round(lerp(128, 78, bulk)), 40)
    const stuck = holdOne(kit.frame.head)
    // How its leaves are dyed: from root to tip, in rings, or any way they came.
    const dye = looks.seed % 3
    const dry = blend(paints.horn, new Color('#a5794c'), 0.5)
    for (let k = 0; k < count; k++) {
        // Even over a ball, from the face (0) to the back (1).
        const h = 1 - (2 * (k + 0.5)) / count
        const a = k * 2.39996 + rng.range(-0.08, 0.08)
        const flat = Math.sqrt(1 - h * h)
        const n = v3(Math.cos(a) * flat, Math.sin(a) * flat * 0.94 - h * 0.12, h).normalize()
        // Its face is bare, and so is what it sits on.
        const bare = Math.hypot(n.x / 0.86, (n.y + 0.1) / 0.8)
        if ((n.z > 0 && bare < 1) || n.y < -0.72) {
            continue
        }
        const gone = life.old * 0.3
        if (rng.chance(gone)) {
            continue
        }
        const at = b.clay.skin(center, n, R * 2)
        const back = clamp01(0.5 - n.z * 0.5)
        // Away from the face, and a little up out of the skin.
        const flow = v3(n.x, n.y + 0.12, 0)
            .addScaledVector(n, -n.dot(v3(n.x, n.y + 0.12, 0)))
            .add(v3(0, 0, -0.75 * flat - 0.12))
            .normalize()
        const long = R * lerp(0.3, 0.5, back) * grown * rng.range(0.86, 1.14) * lerp(1.12, 0.9, round)
        const wide = R * lerp(0.125, 0.18, round) * lerp(0.9, 1.2, back) * (0.7 + 0.3 * grown)
        const lift = rng.range(0.42, 0.62) + life.old * 0.14
        const root = at.clone().addScaledVector(n, -0.03 * R)
        const middle = root
            .clone()
            .addScaledVector(flow, long * 0.42)
            .addScaledVector(n, long * lift * 0.72)
        const tip = root
            .clone()
            .addScaledVector(flow, long * 0.95)
            .addScaledVector(n, long * lift)
        const ring = dye === 1 ? Math.floor(back * 5) % 2 : rng.next()
        const main = dye === 1 ? (ring === 0 ? paints.base : paints.mark) : blend(paints.base, paints.mark, ring * 0.5)
        const end = dye === 2 ? paints.accent : dye === 1 ? blend(main, paints.belly, 0.4) : paints.mark
        const shade = rng.range(0.9, 1.1)
        const withered = life.old * rng.range(0.1, 0.9)
        tube(
            skin,
            curve([root, middle, tip], 5),
            segments(kit, 8, 6),
            (t) => {
                const w = wide * Math.sin(Math.PI * (0.2 + 0.62 * t)) ** lerp(1.5, 0.6, round) * (t > 0.95 ? 0.72 : 1)
                return [w, R * 0.034 * (1.1 - t * 0.4)]
            },
            (t, angle) => {
                const edge = Math.abs(Math.cos(angle))
                const c = blend(main, end, smoothstep(0.35, 0.95, t + edge * 0.12) * 0.85)
                return {
                    color: tone(blend(c, dry, withered * smoothstep(0.2, 1, t)), shade * lerp(0.6, 1.08, t)),
                    hold: stuck,
                    wind: t * 0.2,
                }
            },
            n,
        )
    }
}
