import { Color } from 'three'

import { lerp } from '../../core/rng.ts'
import { both, brows, fierce, heel, lids } from '../acting.ts'
import type { Hinge } from '../frame.ts'
import { SIDES, nth, v3, vary } from '../frame.ts'
import type { LeafShape } from '../growths.ts'
import { bead, chainOf, feeler, leaf, stalk } from '../growths.ts'
import { blend, holdOne, tone, tube } from '../mesh-buffer.ts'
import type { Kit } from '../parts.ts'
import { curve, segments } from '../parts.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, handed } from '../plan.ts'
import { arc, hold, rise, swing } from '../pose.ts'

const LEAVES: readonly LeafShape[] = ['broad', 'strap', 'toothed', 'round']

const MOVES: Plan['moves'] = {
    /** Around like a drill, and down. Then there is only a plant here, and it snores. */
    nap: {
        lengthS: 4,
        beat: 0.6,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const dig = rise(0.2, 0.6, u)
            const busy = hold(0.18, 0.26, 0.5, 0.62, u)
            const slow = Math.sin(t * 1.7)
            p.tuck += dig * 1.02
            p.spin += dig >= 1 ? 0 : dig * side * Math.PI * 2
            p.roll += busy * Math.sin(t * 24) * 0.06
            p.jaw += arc(0.06, 0.2, u) * 0.8
            lids(p, 0.3 + rise(0.1, 0.4, u), dig * 0.5)
            p.flare += arc(0.56, 0.72, u) * 1.4 + dig * slow * 0.3
            p.puff += dig * slow * 0.4
            m.voice(0.08, 'sigh', 0.6)
            m.voice(0.3, 'grumble', 0.4)
            m.voice(0.72, 'snore', 0.5)
            m.voice(0.95, 'snore', 0.5)
        },
    },
    /** First two eyes. They see the day, and go down again. Then all of it, because somebody is waiting. */
    wake: {
        lengthS: 3.4,
        beat: 0.7,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const peep = hold(0.08, 0.2, 0.32, 0.42, u)
            const up = rise(0.6, 0.72, u)
            p.tuck += 1 - peep * 0.44 - up
            lids(p, 0.5 * (1 - up) - peep * 0.2, 0.3 * (1 - up))
            brows(p, 0, 0.6 * peep)
            p.gazeX += peep * side * 0.4
            p.gazeOn += peep
            p.hop += arc(0.62, 0.8, u) * 0.16
            const shake = hold(0.78, 0.82, 0.9, 0.98, u)
            p.twist += Math.sin(t * 34) * shake * 0.3
            p.flare += shake * 0.8
            m.voice(0.3, 'grumble', 0.5)
            m.voice(0.62, 'grumble', 0.8)
            m.thud(0.8, -1, 0.5)
        },
    },
    /** It goes under, and comes up where you stand. */
    rush: {
        lengthS: 2,
        beat: 0.56,
        play: (m) => {
            const { pose: p, u, big } = m
            const under = hold(0.05, 0.22, 0.44, 0.54, u)
            const go = rise(0.22, 0.46, u) - rise(0.72, 0.95, u)
            p.tuck += under * 0.92
            p.hopZ += go * 0.95 * big
            p.hop += arc(0.48, 0.7, u) * 0.3 * big + arc(0.74, 0.92, u) * 0.12
            p.pitch += hold(0.5, 0.56, 0.62, 0.72, u) * 0.4
            p.flare += arc(0.48, 0.66, u)
            fierce(p, hold(0.02, 0.1, 0.7, 0.9, u))
            m.voice(0.05, 'grumble', 0.6)
            m.voice(0.52, 'roar', 0.8)
            m.thud(0.56, -1, 0.9)
        },
    },
    /** In up to the eyes. Whoever wants it can pull. */
    guard: {
        lengthS: 1.8,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u } = m
            const on = hold(0.02, 0.14, 0.82, 1, u)
            const jolt = hold(0.36, 0.4, 0.44, 0.6, u)
            p.tuck += on * 0.62
            p.shiver += jolt * 1.2
            p.roll += jolt * 0.12 * m.side
            p.flare -= on * 0.8 - jolt
            lids(p, on * 0.25 + jolt * 0.6, on * 0.2)
            brows(p, -0.3 * on, on)
            m.voice(0.1, 'grumble', 0.5)
        },
    },
    cower: {
        lengthS: 2.6,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u } = m
            const on = hold(0.02, 0.1, 0.84, 1, u)
            const peep = hold(0.5, 0.56, 0.64, 0.7, u)
            p.tuck += on - peep * 0.4
            p.shiver += on * 1.3
            p.flare -= on
            lids(p, on * 0.4 - peep * 0.6, 0)
            brows(p, 0.5 * on, -on)
            m.voice(0.04, 'yelp', 0.6)
        },
    },
    /** It sets its feet in the bowl and says nothing. Then the leaves stand up, one after the other. */
    eat: {
        lengthS: 3.6,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, t } = m
            const drinks = hold(0.1, 0.2, 0.74, 0.86, u)
            p.crouch += drinks * 0.5
            p.wide += drinks * 0.2
            lids(p, drinks * 0.75, drinks * 0.6)
            brows(p, drinks * 0.5, -drinks * 0.6)
            p.smile += drinks * 0.7 + rise(0.8, 0.9, u) * 0.4
            p.squash += Math.sin(t * 7) * drinks * 0.05
            p.puff += drinks * (0.8 + Math.sin(t * 7) * 0.6)
            p.flare -= hold(0.1, 0.2, 0.3, 0.5, u) * 0.8 - rise(0.5, 0.8, u) * (1 - rise(0.92, 1, u)) * 0.6
            heel(p, 1, 0, Math.max(0, Math.sin(t * 9)) * drinks * 0.2, 0)
            heel(p, -1, 0, Math.max(0, -Math.sin(t * 9)) * drinks * 0.2, 0)
            p.blush += drinks * 0.6
            m.voice(0.22, 'munch', 0.6)
            m.voice(0.38, 'munch', 0.6)
            m.voice(0.54, 'munch', 0.6)
            m.voice(0.8, 'sigh', 0.8)
        },
    },
    /** It pretends to be a plant. It is very good at it, until you look away. */
    play: {
        lengthS: 3.6,
        beat: 0.74,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const plant = hold(0.06, 0.14, 0.54, 0.6, u)
            const boo = hold(0.62, 0.67, 0.86, 0.96, u)
            p.tuck += plant * 0.95
            const peep = hold(0.3, 0.34, 0.44, 0.48, u)
            p.tuck -= peep * 0.42
            p.gazeX += peep * side * 0.45
            p.gazeOn += peep
            p.hop += arc(0.6, 0.76, u) * 0.36
            both(p, boo * 0.9, boo * 1.2, 0)
            p.flare += boo * 1.2
            p.jaw += boo * 0.8
            p.smile += 0.6 + boo
            lids(p, -0.5 * boo, 0)
            brows(p, boo * 0.9, -0.5)
            p.roll += swing(0.76, 0.98, 3, u) * 0.16
            p.headR += Math.sin(t * 16) * boo * 0.05
            m.voice(0.32, 'ask', 0.4)
            m.voice(0.64, 'happy', 1)
            m.thud(0.76, -1, 0.7)
        },
    },
}

/** A bulb with two thin roots for legs and tall leaves. It would like to be planted again. */
export const sprout: Plan = {
    build,
    addParts: greens,
    moves: MOVES,
    manner: {
        ...WALK,
        upright: true,
        speedM: 0.6,
        turnRadS: 3,
        duty: 0.62,
        travel: 0.7,
        lift: 0.55,
        bob: 0.05,
        waddle: 0.11,
        nod: 0.02,
        hips: 1,
        headTurnRad: 0.5,
        bow: { crouch: 0.8, pitch: 0.55, neck: 0, head: 0.5 },
        sitFeet: 0.9,
        arms: 'swing',
        scratch: 'hand',
        // It has just got up, and is not in the mood.
        mien: { crouch: 0.05, lidL: 0.22, lidR: 0.22, angle: 0.4, browL: -0.12, browR: -0.12, smile: -0.25 },
        tuck: { limbs: 0.9, head: [0, 0], small: 0, sink: 1, curl: [0, 0] },
    },
    figure: {
        wide: 1,
        under: [0, -0.8, 0.6],
        lie: [0, -1, -0.1],
        frontFirst: true,
        face: { snout: 0.55, eyes: 0.9, up: -0.02, horns: 0.5, ears: 0.6, jaw: 0.55, grin: 0.92 },
    },
}

function build({ looks, life, b, root, fat, paunch, lean, stubby }: Made): Bones {
    const { shape } = looks
    const { baby } = life
    const { clay } = b
    const R = 0.37 * vary(shape.bulk, 0.3) * vary(shape.head, 0.2) * fat ** 0.5 * (1 + baby * 0.12)
    const leg = 0.2 * vary(shape.legs, 0.8) * stubby
    const y = leg + R * 0.92
    const tall = R * vary(shape.length, 0.5)
    const pelvis = b.joint('pelvis', root, v3(0, leg + R * 0.5, 0))
    const spine = b.joint('spine-1', pelvis, v3(0, y - R * 0.2, 0))
    const chest = b.joint('chest', spine, v3(0, y - R * 0.05, 0))
    const skull = v3(0, y, 0)
    const head = b.joint('head', chest, skull)
    const at = b.joints.map((j) => j.at)
    clay.ball(skull, R, R * 0.94, R * 0.97, { bone: head })
    clay.ball(v3(0, y - R * 0.36, R * 0.04), R * 0.96 * paunch ** 0.6, R * 0.66, R * 0.94 * paunch ** 0.6, {
        bone: head,
        region: 'belly',
        k: 0.1,
    })
    // It draws together at the top, as an onion does.
    clay.cone(v3(0, y + R * 0.5, 0), v3(0, y + R * 0.72 + tall * 0.5, -R * 0.06), R * 0.62, R * 0.17, {
        bone: head,
        k: R * 0.3,
    })
    const r = R * 0.085 * lean
    for (const side of SIDES) {
        b.limb(
            {
                name: `leg-${handed(side)}`,
                kind: 'leg',
                side,
                front: false,
                phase: side > 0 ? 0 : 0.5,
                parent: pelvis,
                style: 'bird',
            },
            v3(R * 0.3 * side, leg + R * 0.16, 0),
            v3(R * 0.42 * side, leg * 0.62, R * 0.34),
            v3(R * 0.36 * side, 0.045, 0),
            [r * 1.7, r * 1.1, r * 0.85],
            { wide: r * 2.1, long: r * 2.2, high: r * 0.7, toes: 4, out: 0.2 },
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
            v3(R * 0.86 * side, y - R * 0.22, R * 0.12),
            v3(R * 1.26 * side, y - R * 0.5, R * 0.16),
            v3(R * 1.34 * side, y - R * 0.86, R * 0.3),
            [r * 1.4, r, r * 0.9],
            { wide: r * 1.15, long: r * 1.7, high: r, toes: 3 },
        )
    }
    // Leaves of every length but the same. The first one is the tallest, and it leans.
    const crown = v3(0, y + R * 0.7 + tall * 0.42, -R * 0.05)
    const count = baby > 0.75 ? 2 : 3 + (looks.seed % 3)
    const turn = (looks.seed % 11) * 0.57
    const skirts: number[][] = []
    for (let i = 0; i < count; i++) {
        const a = turn + (i / count) * Math.PI * 2 + (i % 2) * 0.4
        const long = tall * lerp(3, 1.05, (i / Math.max(1, count - 1)) ** 0.7) * lerp(1, 0.5, baby)
        const out = v3(Math.sin(a), 0, Math.cos(a) * 0.75 - 0.2).normalize()
        const from = crown.clone().addScaledVector(out, R * 0.05)
        const chain = chainOf(
            b,
            `skirt-${i}`,
            head,
            stalk(from, out, long, lerp(0.22, 0.7, i / count), 0.32 + life.old * 0.7),
        )
        skirts.push(chain)
    }
    // One more has fallen over its brow. When it lands hard, it is over an eye.
    const lock = looks.seed % 2 === 0 ? 1 : -1
    const brow = crown.clone().add(v3(lock * R * 0.06, R * 0.02, R * 0.1))
    const way = v3(lock * 0.4, 0, 1).normalize()
    skirts.push(
        chainOf(
            b,
            'skirt-lock',
            head,
            [
                [0, 0],
                [0.42, 0.24],
                [1.02, 0],
                [1.34, -0.48],
            ].map(([out, up]) =>
                brow
                    .clone()
                    .addScaledVector(way, out * R)
                    .add(v3(0, up * R, 0)),
            ),
        ),
    )
    const mound = b.joint('mound', root, v3(0, 0, 0))
    const hinges: Hinge[] = [{ joint: mound, channel: 'tuck', from: 0.1, to: 0.6, axis: 'size', by: 1 }]
    return {
        ...NO_SKIRT,
        beside: 0.95,
        skirts,
        hinges,
        pelvis,
        spine: [spine],
        chest,
        neck: [],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, y - R * 0.3, -R * 0.9), dir: v3(0, 0.1, -1) },
        backRay: (t, across) => ({
            from: v3(across * R * 0.8, y + Math.cos(lerp(0.5, 2, t)) * 2, -Math.sin(lerp(0.5, 2, t)) * 2),
            dir: v3(-across * 0.1, -Math.cos(lerp(0.5, 2, t)), Math.sin(lerp(0.5, 2, t))),
        }),
        path: [at[pelvis], at[chest], v3(0, y + R * 0.6, 0)],
        torsoM: R * 0.8,
    }
}

/** Leaves, the papery skin that comes off a bulb, root hairs, and the earth it throws up when it digs. */
function greens(kit: Kit): void {
    const { looks, life, head, rng, skin, painter, b, frame } = kit
    const { paints } = painter
    const { center, radius: R } = head
    const at = b.joints.map((j) => j.at)
    const green = blend(new Color(['#5f9a45', '#7fae3a', '#3f8a63', '#8c9a3c'][looks.seed % 4]), paints.mark, 0.22)
    const pale = blend(green, new Color('#f3f0c8'), 0.66)
    const shape = nth(LEAVES, (looks.seed >>> 3) % LEAVES.length)
    const slim = { broad: 0.27, strap: 0.18, toothed: 0.25, round: 0.32 }[shape]
    for (const [i, chain] of frame.skirts.entries()) {
        const fallen = i === frame.skirts.length - 1
        const points = chain.map((j) => at[j])
        const [first] = points
        const last = nth(points, points.length - 1)
        const before = nth(points, points.length - 2)
        const end = last
            .clone()
            .add(last.clone().sub(before).multiplyScalar(0.85))
            .add(v3(0, -R * 0.06, 0))
        const long = end.distanceTo(first)
        const out = v3(first.x - center.x, 0, first.z - center.z + 0.001).normalize()
        leaf(
            kit,
            chain,
            [...points, end],
            out
                .clone()
                .multiplyScalar(fallen ? 1 : -1)
                .add(v3(0, 0.5, 0))
                .normalize(),
            {
                shape,
                wide: fallen ? R * 0.3 : Math.max(R * 0.17, long * slim * rng.range(0.85, 1.15)),
                thick: R * 0.03,
                root: pale,
                blade: tone(green, rng.range(0.86, 1.12)),
                tip: looks.seed % 5 === 0 ? paints.accent : tone(green, 1.12),
                dry: life.old * rng.range(0.5, 1),
            },
        )
    }
    // Some of them flower, or keep a berry. It is not proud of it, and it is a little proud of it.
    const extra = (looks.seed >>> 5) % 3
    const crown = nth(at, frame.skirts[0][0])
    if (extra > 0 && life.baby < 0.5) {
        const [chain] = frame.skirts
        const stem = stalk(crown, v3(0.5, 0, 0.86), R * (extra === 1 ? 1.15 : 0.8), 0.5, 0.3)
        feeler(kit, chain.slice(0, 1), stem, {
            thick: R * 0.035,
            ball: R * 0.13,
            comb: 0,
            stem: pale,
            tip: paints.accent,
        })
        const tip = nth(stem, stem.length - 1)
        const petals = extra === 1 ? 6 : 0
        for (let k = 0; k < petals; k++) {
            const a = (k / petals) * Math.PI * 2
            const to = tip.clone().add(v3(Math.cos(a) * R * 0.24, Math.sin(a) * R * 0.24, R * 0.05))
            bead(kit, to, R * 0.115, blend(paints.belly, paints.accent, 0.25), holdOne(chain[0]))
        }
    }
    // Papery skin, half off.
    const paper = blend(blend(paints.base, paints.horn, 0.5), new Color('#c98f52'), 0.35)
    const flakes = segments(kit, 7 + Math.round(life.old * 5), 5)
    for (let k = 0; k < flakes; k++) {
        const a = Math.PI * (0.5 + (k + rng.range(-0.2, 0.2)) / Math.max(1, flakes - 1))
        const dir = (up: number): ReturnType<typeof v3> => v3(Math.sin(a), up, Math.cos(a)).normalize()
        const lift = rng.range(0.01, 0.07) * (1 + life.old * 2)
        const path = [1.5, 0.75, 0.2, -0.25].map((up, i) => {
            const n = dir(up)
            return b.clay
                .skin(center, n, R * 2)
                .addScaledVector(n, R * (0.012 + (i === 0 ? lift : i === 3 ? lift * 1.6 : 0)))
        })
        tube(
            skin,
            curve(path, 8),
            segments(kit, 8, 6),
            (t) => [R * 0.27 * Math.sin(Math.PI * (0.08 + t * 0.84)), R * 0.01],
            (t, angle) => ({
                color: tone(paper, lerp(0.8, 1.12, 0.5 + 0.5 * Math.cos(angle * 6)) * lerp(1.05, 0.8, t)),
                hold: holdOne(frame.head),
            }),
            dir(0),
        )
    }
    // Root hairs.
    const hairs = segments(kit, 11, 6)
    for (let k = 0; k < hairs; k++) {
        const a = k * 2.4
        const wide = R * (0.12 + 0.34 * Math.sqrt((k + 0.5) / hairs))
        const from = v3(center.x + Math.sin(a) * wide, center.y - R * 0.88, center.z + Math.cos(a) * wide)
        const long = Math.min(from.y - 0.02, R * rng.range(0.22, 0.42))
        tube(
            skin,
            curve(
                [
                    from.clone().add(v3(0, R * 0.12, 0)),
                    from.clone().add(v3(rng.range(-0.02, 0.02), -long * 0.5, 0)),
                    from.clone().add(v3(Math.sin(a) * 0.05, -long, Math.cos(a) * 0.05)),
                ],
                5,
            ),
            5,
            (t) => [R * 0.034 * (1 - t * 0.7), R * 0.034 * (1 - t * 0.7)],
            (t) => ({ color: tone(blend(paints.belly, paper, 0.5), 1 - t * 0.25), hold: holdOne(frame.head) }),
        )
    }
    // Clods around the hole. They have no size until it digs.
    const mound = holdOne(b.joints.findIndex((j) => j.name === 'mound'))
    const earth = new Color('#5c4030')
    const clods = segments(kit, 17, 10)
    for (let k = 0; k < clods; k++) {
        const a = (k / clods) * Math.PI * 2 + rng.range(-0.12, 0.12)
        const size = R * rng.range(0.13, 0.26)
        const from = R * rng.range(0.92, 1.12)
        bead(
            kit,
            v3(Math.sin(a) * from, size * 0.45, Math.cos(a) * from),
            size,
            tone(earth, rng.range(0.8, 1.25)),
            mound,
        )
    }
}
