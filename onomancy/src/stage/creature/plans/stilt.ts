import type { Vector3 } from 'three'
import { Color } from 'three'

import { lerp, smoothstep } from '../../core/rng.ts'
import { both, brows, ears, heel, lids } from '../acting.ts'
import type { Hinge } from '../frame.ts'
import { SIDES, kindOf, nth, v3, vary } from '../frame.ts'
import { bead, chainOf } from '../growths.ts'
import { blend, holdAlong, holdOne, tone, tube } from '../mesh-buffer.ts'
import type { Kit } from '../parts.ts'
import { curve, segments } from '../parts.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, handed, over } from '../plan.ts'
import { arc, hold, rise, swing } from '../pose.ts'

const MOVES: Plan['moves'] = {
    /** On one leg, as it has seen it done, with its head under a wing that is too small for that. */
    nap: {
        lengthS: 3.8,
        beat: 0.5,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const lie = rise(0.2, 0.5, u)
            const slow = Math.sin(t * 1.5)
            const slips = arc(0.72, 0.84, u)
            heel(p, side, -lie * 0.05, lie * (0.42 - slips * 0.3), lie * 0.16)
            p.shiftX -= lie * 0.05 * side
            p.roll += lie * side * (0.05 + slips * 0.16)
            p.neckP += lie * 0.35
            p.headP += lie * 0.55
            p.headY += lie * side * 2.3
            p.reach -= lie * 0.7
            both(p, lie * 0.16, lie * 0.5, lie * 0.2)
            p.flare -= lie * 1.2
            lids(p, 0.4 * rise(0, 0.15, u) + lie * 0.8 - slips * 0.8, lie * 0.5)
            p.puff += lie * slow * 0.6
            m.voice(0.1, 'sigh', 0.5)
            m.voice(0.6, 'snore', 0.5)
            m.voice(0.76, 'yelp', 0.3)
            m.voice(0.98, 'snore', 0.5)
        },
    },
    /** The fan goes up. It waits. There is usually more applause than this. */
    proud: {
        lengthS: 3,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, t, side, big } = m
            const on = hold(0.08, 0.22, 0.88, 1, u)
            p.crouch += arc(0, 0.16, u) * 0.3 - on * 0.2
            p.flare += on * 1.7 * big
            p.shiver += hold(0.22, 0.28, 0.44, 0.5, u) * 0.5
            p.puff += on * 1.3
            p.pitch -= on * 0.12
            p.neckP -= on * 0.25
            p.headP -= on * 0.3
            // Is anybody clapping there? There?
            p.headY += (hold(0.44, 0.5, 0.58, 0.64, u) - hold(0.64, 0.7, 0.8, 0.86, u)) * 0.9 * side
            p.twist += Math.sin(t * 7) * on * 0.05
            lids(p, on * 0.4, on * 0.25)
            brows(p, on * 0.7, on * 0.1)
            p.smile += on * 0.9
            both(p, on * 0.4, on * 0.3, -on * 0.2)
            m.voice(0.2, 'happy', 1)
            m.voice(0.68, 'ask', 0.5)
        },
    },
    /** The whole number, with the turn. */
    play: {
        lengthS: 3.6,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.05, 0.16, 0.82, 0.96, u)
            const beat = Math.sin(u * Math.PI * 9)
            const around = rise(0.4, 0.62, u)
            p.flare += on * (0.9 + 0.7 * Math.abs(beat))
            p.spin += around >= 1 ? 0 : around * Math.PI * 2 * side
            p.hop += on * Math.abs(beat) * 0.05
            p.roll += on * beat * 0.12
            p.headR -= on * beat * 0.2
            heel(p, beat > 0 ? 1 : -1, 0, on * Math.abs(beat) * 0.35, on * Math.abs(beat) * 0.25)
            both(p, on * 0.5, on * (0.5 + 0.4 * Math.abs(beat)), 0)
            const bows = hold(0.82, 0.88, 0.94, 1, u)
            p.pitch += bows * 0.4
            p.neckP += bows * 0.5
            p.smile += on
            lids(p, on * 0.2, on * 0.5)
            m.voice(0.08, 'happy', 0.8)
            m.voice(0.36, 'happy', 0.9)
            m.voice(0.66, 'happy', 1.1)
            for (let k = 1; k < 8; k++) {
                m.thud(k / 9 + 0.05, k % 2, 0.3)
            }
        },
    },
    /** It turns round, and there is a very large fan. Its face is on the other side of that. */
    guard: {
        lengthS: 1.8,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.02, 0.13, 0.84, 1, u)
            const jolt = hold(0.36, 0.4, 0.44, 0.58, u)
            const peep = hold(0.6, 0.66, 0.76, 0.82, u)
            p.yaw += on * 2.95 * side
            p.flare += on * 1.9 - jolt * 0.6
            p.crouch += on * 0.4
            p.neckP += on * (0.7 - peep * 0.7)
            p.headY += peep * 1.1 * side
            p.shiftZ -= jolt * 0.04
            p.shiver += jolt * 0.5
            ears(p, -on * 0.4)
            m.voice(0.06, 'grumble', 0.6)
            m.voice(0.68, 'grumble', 0.3)
        },
    },
    /** Two steps up, a look at the balcony, and then the foot. */
    rush: {
        lengthS: 2,
        beat: 0.56,
        play: (m) => {
            const { pose: p, u, side, big } = m
            const looks = hold(0.02, 0.14, 0.3, 0.4, u)
            const air = arc(0.36, 0.66, u)
            const kick = hold(0.46, 0.54, 0.58, 0.68, u)
            p.headP -= looks * 0.4
            p.flare += looks * 1.3 + air * 0.8
            p.crouch += hold(0.28, 0.34, 0.36, 0.4, u) * 0.5
            p.hop += air * 0.28 * big
            p.hopZ += air * 0.5 * big
            p.pitch -= kick * 0.5
            heel(p, side, 0, kick * 0.7, kick * 0.95)
            both(p, air * 0.5, air * 1.2, 0)
            brows(p, -kick * 0.6, kick * 0.7)
            p.jaw += kick * 0.6
            const vain = hold(0.76, 0.84, 0.94, 1, u)
            p.headP -= vain * 0.25
            p.headY += swing(0.76, 0.98, 1, u) * 0.6 * side
            p.smile += vain * 0.6
            m.voice(0.08, 'ask', 0.6)
            m.voice(0.48, 'roar', 1)
            m.thud(0.66, -1, 0.7)
            m.voice(0.84, 'happy', 0.5)
        },
    },
}

/** Long legs, a long neck, stubs of wings, and behind it all a fan of matches. It is waiting for the applause. */
export const stilt: Plan = {
    build,
    addParts: fan,
    moves: MOVES,

    manner: {
        ...WALK,
        upright: true,
        speedM: 1.05,
        turnRadS: 3,
        duty: 0.6,
        travel: 0.72,
        lift: 0.42,
        bob: 0.018,
        waddle: 0.06,
        nod: 0.05,
        twist: 0.08,
        hips: 0.85,
        headTurnRad: 1.25,
        bow: { crouch: 0.2, pitch: 0.75, neck: 2.05, head: 1 },
        sitFeet: 0.1,
        headBob: 0.12,
        arms: 'flap',
        scratch: 'hand',
        reach: 1.4,
        mien: { headP: -0.1, browL: 0.2, browR: 0.2, lidL: 0.2, lidR: 0.2, smile: 0.1 },
    },
    figure: {
        wide: 0.95,
        under: [0, -0.75, 0.66],
        lie: [0, -0.55, -1],
        face: { apart: 0.08, snout: 1.5 },
    },
}

/** What its fan is like. */
interface Fan {
    /** How many, and `more` or twice `more` beside them for some words. */
    count: number
    more: number
    /** How long they are, how far apart, and how far it opens them. */
    long: number
    wide: number
    open: number
    /** Which way they go: up, and to the rear. */
    up: number
    back: number
    head: number
}

const FANS: readonly Fan[] = [
    { count: 5, more: 2, long: 1, wide: 1, open: 1.5, up: 0.9, back: 0.5, head: 1 },
    // A wheel, all the way round.
    { count: 9, more: 0, long: 0.8, wide: 1.9, open: 0.75, up: 0.95, back: 0.3, head: 0.92 },
    // Three long ones, that come after it like the tail of a comet.
    { count: 3, more: 0, long: 1.5, wide: 0.42, open: 3, up: 0.62, back: 1, head: 1.35 },
    // Close together and very straight, as they were in the box.
    { count: 5, more: 1, long: 0.92, wide: 0.42, open: 3.4, up: 1, back: 0.12, head: 1.25 },
]

function build({ looks, life, b, root, fat, paunch, lean, bigHead }: Made): Bones {
    const { shape } = looks
    const { baby, old } = life
    const { clay } = b
    const B = 0.33 * vary(shape.bulk, 0.4) * fat
    const leg = 0.74 * vary(shape.legs, 0.5) * (1 - baby * 0.5)
    const up = 0.5 * vary(shape.neck, 0.8) * (1 - baby * 0.55)
    const R = 0.31 * bigHead * (1 + baby * 0.1)
    const y = leg + B * 0.72
    const pelvis = b.joint('pelvis', root, v3(0, y - 0.03, -0.12))
    const spine = b.joint('spine-1', pelvis, v3(0, y, 0))
    const chest = b.joint('chest', spine, v3(0, y + B * 0.28, B * 0.5))
    const long = shape.length * 0.12
    const n1 = b.joint('neck-1', chest, v3(0, y + B * 0.7, B * 0.95 + long * 0.3))
    const n2 = b.joint('neck-2', n1, v3(0, y + B * 0.75 + up * 0.5, B * 1.12 + long * 0.4 - old * 0.02))
    const skull = v3(0, y + B * 0.75 + up + R * 0.55 - old * 0.06, B * 1.2 + long + old * 0.08)
    const head = b.joint('head', n2, v3(0, skull.y - R * 0.45, skull.z - R * 0.25))
    const at = b.joints.map((j) => j.at)
    clay.ball(v3(0, y, 0), B * 0.98, B * 0.9, B * (1.25 + shape.length * 0.35), { bone: spine, pitch: -0.3 })
    clay.ball(v3(0, y - B * 0.22, 0.03), B * 0.9 * paunch, B * 0.76 * paunch, B * paunch, {
        bone: spine,
        region: 'belly',
        k: 0.12,
    })
    clay.ball(at[pelvis], B * 0.8, B * 0.74, B * 0.85, { bone: pelvis, k: 0.12 })
    clay.ball(at[chest], B * 0.76, B * 0.76, B * 0.7, { bone: chest, k: 0.14 })
    const thin = 0.105 * lean * vary(shape.bulk, 0.4)
    clay.cone(at[chest], at[n1], B * 0.6, thin * 1.35, { bone: [chest, n1], k: 0.14 })
    clay.cone(at[n1], at[n2], thin * 1.3, thin, { bone: [n1, n2], k: 0.08 })
    clay.cone(at[n2], v3(0, skull.y - R * 0.4, skull.z - R * 0.2), thin, thin * 1.15, { bone: n2, k: 0.06 })
    for (const side of SIDES) {
        const x = B * 0.56 * side
        const knee = v3(x * 1.12, leg * 0.52, -0.09 - leg * 0.04)
        const made = b.limb(
            {
                name: `leg-${handed(side)}`,
                kind: 'leg',
                side,
                front: false,
                phase: side > 0 ? 0 : 0.5,
                parent: pelvis,
                style: 'bird',
            },
            v3(x, leg + B * 0.08, 0),
            knee,
            v3(x * 1.16, 0.075, 0),
            [B * 0.5 * lean, 0.062, 0.05],
            { wide: 0.095, long: 0.115, high: 0.06, toes: 3, out: 0.2 },
        )
        // Knobbly knees.
        clay.ball(knee, 0.078, 0.074, 0.078, { bone: made.lower, region: 'limb', k: 0.04 })
        const w = v3(B * 0.86 * side, y + B * 0.3, B * 0.22)
        b.limb(
            {
                name: `wing-${handed(side)}`,
                kind: 'wing',
                side,
                front: true,
                phase: 0,
                parent: chest,
                style: 'paw',
            },
            w,
            w.clone().add(v3(0.05 * side, -0.07, -0.15)),
            w.clone().add(v3(0.045 * side, -0.05, -0.33)),
            [0.06, 0.05, 0.03],
            { wide: 0.11, long: 0.16, high: 0.11, toes: 0 },
        )
    }
    const hinges: Hinge[] = []
    const { open } = kindOf(looks, 'fan', FANS)
    const skirts = fanOf(looks, baby, y, B).map(({ a, points }, i) => {
        const quill = b.joint(`quill-${i}`, pelvis, nth(points, 0))
        // It opens to the sides, and shuts to a bundle.
        hinges.push({ joint: quill, channel: 'flare', from: -1.2, to: 1.8, axis: 'z', by: -a * open })
        return chainOf(b, `fan-${i}`, quill, points)
    })
    return {
        ...NO_SKIRT,
        skirts,
        hinges,
        pelvis,
        spine: [spine],
        chest,
        neck: [n1, n2],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, y + B * 0.12, -0.12 - B * 0.8), dir: v3(0, 0.55, -1) },
        backRay: over(B * 0.55, -B * 1.15, B),
        path: [at[pelvis], at[chest], at[n1], at[n2], skull],
        torsoM: B,
    }
}

/** Where each feather of the fan is, from its root to its end. It stands half open: `flare` does the rest. */
function fanOf(looks: Made['looks'], baby: number, y: number, B: number): { a: number; points: Vector3[] }[] {
    const { shape, seed } = looks
    const kind = kindOf(looks, 'fan', FANS)
    const count = kind.count + (seed % 3) * kind.more
    const long = lerp(0.72, 1.1, shape.length) * (1 - baby * 0.45) * kind.long
    const wide = lerp(0.62, 0.9, shape.round) * kind.wide
    return Array.from({ length: count }, (_, i) => {
        const q = (i / (count - 1)) * 2 - 1
        const a = q * wide
        // The middle one is the longest, and one of them has been bent since it was small.
        const own = long * (1 - 0.18 * q * q) * (i === seed % count ? 0.86 : 1)
        const root = v3(Math.sin(a) * B * 0.42, y + B * 0.3, -0.12 - B * 0.72)
        const way = v3(Math.sin(a), Math.cos(a) * kind.up, -kind.back).normalize()
        const points = [0, 0.45, 0.8, 1].map((t) =>
            root
                .clone()
                .addScaledVector(way, own * t)
                .add(v3(0, 0, -0.14 * own * Math.sin(t * Math.PI * 0.8))),
        )
        return { a, points }
    })
}

/** Feathers like matches: a bare stick, and then a head that has been lit, or is about to be. */
function fan(kit: Kit): void {
    const { looks, frame, painter, b, skin, head, rng } = kit
    const { paints } = painter
    const lit = blend(paints.accent, new Color('#ffd98a'), 0.25)
    const dark = blend(paints.mark, paints.dark, 0.35)
    const size =
        lerp(0.075, 0.115, looks.shape.round) * (frame.skirts.length > 7 ? 0.86 : 1) * kindOf(looks, 'fan', FANS).head
    const style = rng.int(0, 2)
    for (const chain of frame.skirts) {
        const points = chain.map((j) => nth(b.joints, j).at)
        const last = nth(points, points.length - 1)
        const before = nth(points, points.length - 2)
        const end = last.clone().add(last.clone().sub(before).multiplyScalar(0.62))
        const line = curve([...points, end], segments(kit, 18, 10))
        tube(
            skin,
            line,
            segments(kit, 10, 7),
            (t) => {
                // A round head on a bare stick, or it is a feather and not a match.
                const vane = Math.sqrt(Math.max(0, 1 - ((t - 0.8) / 0.2) ** 2))
                return [0.018 + size * vane, 0.014 + size * 0.45 * vane]
            },
            (t, angle) => {
                const rib = Math.abs(Math.cos(angle)) < 0.35 ? 0.86 : 1
                let c = blend(paints.belly, paints.base, smoothstep(0.1, 0.5, t))
                c = blend(c, dark, smoothstep(0.62, 0.68, t))
                c = blend(c, lit, smoothstep(0.76, 0.8, t))
                if (style === 1) {
                    c = blend(c, paints.dark, smoothstep(0.9, 0.93, t))
                } else if (style === 2 && t > 0.4 && t < 0.62) {
                    c = Math.sin(t * 90) > 0 ? c : dark
                }
                return { color: tone(c, rib), hold: holdAlong(chain, t * 1.2), wind: t * 0.4 }
            },
            v3(0, 0, 1),
        )
    }
    // Three small ones on its head, for when the large ones are not being looked at.
    const held = holdOne(frame.head)
    const R = head.radius
    for (const [x, long] of [
        [-0.3, 0.62],
        [0, 0.85],
        [0.3, 0.66],
    ]) {
        const root = frame.skull.clone().add(v3(x * R * 0.5, R * 0.86, -R * 0.12))
        const tip = root.clone().add(v3(x * R * 0.9, R * long, -R * 0.42))
        tube(
            skin,
            curve(
                [
                    root,
                    root
                        .clone()
                        .lerp(tip, 0.5)
                        .add(v3(0, R * 0.08, 0)),
                    tip,
                ],
                6,
            ),
            6,
            () => [R * 0.035, R * 0.035],
            () => ({ color: paints.belly, hold: held, wind: 0.2 }),
        )
        bead(kit, tip, R * 0.12, lit, held)
    }
}
