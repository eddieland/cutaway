import type { Vector3 } from 'three'
import { Color } from 'three'

import { lerp } from '../../core/rng.ts'
import { brows, ears, fierce, lids, paw } from '../acting.ts'
import type { Hinge } from '../frame.ts'
import { SIDES, nth, v3, vary } from '../frame.ts'
import { bead } from '../growths.ts'
import { blend, holdOne, tone, tube } from '../mesh-buffer.ts'
import type { Kit } from '../parts.ts'
import { segments } from '../parts.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, handed, over } from '../plan.ts'
import { arc, hold, rise, swing } from '../pose.ts'

const MOVES: Plan['moves'] = {
    /** Nobody has seen it eat. There was a sandwich, and there is a fox, and there is no sandwich. */
    eat: {
        lengthS: 3.3,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side } = m
            const looks = swing(0.02, 0.2, 1, u)
            const snap = hold(0.22, 0.28, 0.31, 0.38, u)
            const turned = hold(0.38, 0.48, 0.74, 0.84, u)
            const chew = hold(0.46, 0.5, 0.7, 0.76, u) * Math.max(0, Math.sin(u * 90))
            p.headY += looks * 0.8 * side
            p.gazeX += looks * 0.4 * side
            p.gazeOn += Math.abs(looks) > 0.05 ? 0.8 : 0
            p.bow += snap
            p.jaw += snap * 0.8 + chew * 0.35
            // It turns its back, and puts its tail between the two of you.
            p.yaw += turned * 0.75 * side
            p.headY -= turned * 0.3 * side
            p.tailSide -= turned * 1.1 * side
            p.tailUp += turned * 0.4 - snap * 0.3
            p.crouch += turned * 0.3
            const innocent = hold(0.84, 0.9, 0.97, 1, u)
            p.smile += innocent * 0.8
            brows(p, innocent * 0.8, 0)
            ears(p, turned * -0.5 + innocent * 0.6)
            p.tongue += arc(0.86, 0.96, u) * 0.8
            m.voice(0.27, 'munch', 0.6)
            m.voice(0.5, 'munch', 0.4)
            m.voice(0.62, 'munch', 0.4)
            m.voice(0.9, 'ask', 0.4)
        },
    },
    /** The tail comes down and goes round it, like a quilt that it took from somebody. */
    nap: {
        lengthS: 3.6,
        beat: 0.5,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const round = arc(0.04, 0.42, u)
            const lie = rise(0.24, 0.5, u)
            const slow = Math.sin(t * 1.8)
            p.spin += u >= 0.42 ? 0 : rise(0.04, 0.42, u) * Math.PI * 2 * side
            p.side += round * 0.4 * side + lie * 0.75 * side
            p.crouch += lie * 1.02
            p.bow += lie * 0.5
            p.headY += lie * 0.75 * side
            p.headR += lie * 0.3 * side
            p.trunk -= lie * side
            p.puff += lie * slow * 0.5
            // One eye stays with the door for a time.
            const watch = 1 - rise(0.66, 0.78, u)
            lids(p, lie * 1.15, lie * 0.6)
            p.lidL -= side > 0 ? lie * watch * 0.6 : 0
            p.lidR -= side > 0 ? 0 : lie * watch * 0.6
            ears(p, -lie * 0.4)
            p.smile += lie * 0.4
            m.voice(0.5, 'sigh', 0.4)
            m.voice(0.84, 'snore', 0.4)
            m.voice(0.99, 'snore', 0.4)
        },
    },
    /** It goes past you, and when it is past you, you have one button less. */
    trick: {
        lengthS: 2.2,
        beat: 0.45,
        play: (m) => {
            const { pose: p, u, side, big } = m
            const low = hold(0.02, 0.14, 0.24, 0.32, u)
            const by = arc(0.24, 0.72, u)
            const has = hold(0.44, 0.5, 0.86, 1, u)
            p.crouch += low * 0.6
            p.shiftZ -= low * 0.06
            p.hopZ += by * 0.7 * big
            p.hopX += Math.sin(u * Math.PI * 4) * by * 0.22 * side
            p.hop += by * 0.1
            p.pitch += by * 0.15
            p.yaw += has * 0.4 * side
            p.tailSide += Math.sin(u * 26) * by * 1.2
            p.tailUp += has * 0.8
            p.headP -= has * 0.2
            p.smirk += has * side
            p.smile += has * 0.7
            lids(p, has * 0.35, has * 0.4)
            fierce(p, low * 0.5)
            m.voice(0.08, 'grumble', 0.3)
            m.voice(0.46, 'yelp', 0.5)
            m.voice(0.76, 'happy', 0.6)
        },
    },
    /** Behind the tail there might be anything. */
    guard: {
        lengthS: 1.8,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.02, 0.13, 0.82, 1, u)
            const jolt = hold(0.36, 0.4, 0.44, 0.58, u)
            const peep = hold(0.6, 0.66, 0.76, 0.82, u)
            p.yaw += on * 1.35 * side
            p.headY -= on * 0.5 * side + peep * 0.5 * side
            p.trunk += on * (0.8 - peep * 0.3) * side
            p.crouch += on * 0.7
            p.headP += on * 0.25 - peep * 0.3
            p.shiftZ -= jolt * 0.05
            p.shiver += jolt * 0.6
            ears(p, -on * 0.8 + peep * 1.2)
            m.voice(0.06, 'grumble', 0.5)
            m.voice(0.68, 'ask', 0.3)
        },
    },
    /** It hunts the one thing that always gets away. */
    play: {
        lengthS: 3.3,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side } = m
            const sees = hold(0.03, 0.1, 0.18, 0.26, u)
            const goes = rise(0.24, 0.74, u)
            const on = hold(0.2, 0.28, 0.7, 0.78, u)
            const dizzy = hold(0.76, 0.82, 0.92, 1, u)
            p.headY += (sees * 0.9 + on * 0.8) * side
            p.side += (sees * 0.4 + on * 0.75) * side
            p.trunk -= (sees * 0.3 + on * 0.6) * side
            p.spin += goes >= 1 ? 0 : goes * Math.PI * 6 * side
            p.hop += on * Math.abs(Math.sin(u * 40)) * 0.06
            p.jaw += on * 0.5
            p.smile += 0.8
            p.roll += dizzy * Math.sin(u * 50) * 0.12
            p.gazeX += dizzy * Math.sin(u * 70) * 0.8
            p.gazeOn += dizzy
            paw(p, side, 0, sees * 0.3, sees * 0.1)
            m.voice(0.1, 'ask', 0.5)
            m.voice(0.34, 'happy', 0.7)
            m.voice(0.6, 'happy', 0.9)
            m.voice(0.86, 'sigh', 0.5)
        },
    },
}

/** Slim, on quick legs, under a tail as large as all the rest of it. Things go in there. */
export const skulk: Plan = {
    build,
    addParts: loot,
    moves: MOVES,
    manner: {
        ...WALK,
        speedM: 1.05,
        turnRadS: 3.2,
        travel: 0.78,
        lift: 0.26,
        bob: 0.014,
        waddle: 0.05,
        nod: 0.03,
        twist: 0.09,
        wave: 0.06,
        hips: 0.8,
        headTurnRad: 1.05,
        bow: { crouch: 0.22, pitch: 0.36, neck: 0.85, head: 0.75 },
        mien: { lidL: 0.12, lidR: 0.12, lowL: 0.14, lowR: 0.14, smirk: 0.35, tailUp: 0.1 },
    },
    figure: {
        wide: 0.95,
        under: [0, -0.95, 0.3],
        lie: [0, -0.4, -1],
        face: { snout: 2.3, apart: 0.08, ears: 1.95, eyes: 0.95 },
    },
}

function build({ looks, life, b, root, fat, paunch, lean, bigHead }: Made): Bones {
    const { shape } = looks
    const { baby, old } = life
    const { clay } = b
    const B = 0.225 * vary(shape.bulk, 0.4) * fat
    const L = 0.38 * vary(shape.length, 0.5) * (1 - baby * 0.38)
    const leg = 0.56 * vary(shape.legs, 0.42) * (1 - baby * 0.5)
    const R = 0.3 * bigHead
    const front = leg + B * 0.9
    const rear = leg * 0.8 + B * 0.72
    const pelvis = b.joint('pelvis', root, v3(0, rear, -L))
    const spine = b.joint('spine-1', pelvis, v3(0, lerp(rear, front, 0.45) - old * 0.03, -L * 0.3))
    const chest = b.joint('chest', spine, v3(0, front, L * 0.5))
    const n1 = b.joint('neck-1', chest, v3(0, front + B * 0.1, L * 0.5 + B * 0.75))
    const reach = 0.14 + shape.neck * 0.2
    const skull = v3(0, front - 0.02 + 0.1 * shape.neck - old * 0.05, L * 0.5 + B * 0.9 + reach + R * 0.35)
    const head = b.joint('head', n1, v3(0, skull.y - R * 0.05, skull.z - R * 0.6))
    const at = b.joints.map((j) => j.at)
    clay.ball(at[pelvis], B * 0.76, B * 0.78, B * 0.9, { bone: pelvis })
    clay.cone(at[pelvis], at[spine], B * 0.72, B * 0.66 * lean, { bone: [pelvis, spine], k: 0.12 })
    clay.cone(at[spine], at[chest], B * 0.68 * lean, B * 0.92, { bone: [spine, chest], k: 0.12 })
    clay.ball(v3(0, front - B * 0.1, L * 0.45), B * 0.92, B * 1.18, B * 1.1, { bone: chest, k: 0.12 })
    clay.ball(v3(0, rear - B * 0.08, -L * 0.35), B * 0.72 * paunch, B * 0.68 * paunch, L * 0.6, {
        bone: spine,
        region: 'belly',
        k: 0.12,
    })
    // The shoulders stand higher than everything else about it.
    clay.ball(v3(0, front + B * 0.78, L * 0.38), B * 0.6, B * 0.5, B * 0.8, { bone: chest, k: 0.16, pitch: 0.25 })
    clay.cone(v3(0, front + B * 0.2, L * 0.5 + B * 0.3), at[n1], B * 0.85, B * 0.7, { bone: [chest, n1], k: 0.14 })
    clay.cone(at[n1], v3(0, skull.y, skull.z - R * 0.3), B * 0.7, R * 0.62, { bone: n1, k: 0.12 })
    const r = 0.076 * lean * vary(shape.bulk, 0.4)
    for (const side of SIDES) {
        const x = B * 0.7 * side
        b.limb(
            {
                name: `hind-${handed(side)}`,
                kind: 'leg',
                side,
                front: false,
                phase: side > 0 ? 0 : 0.5,
                parent: pelvis,
                style: 'paw',
            },
            v3(x * 0.85, rear - B * 0.1, -L * 1.02),
            v3(x * 1.08, rear * 0.56, -L * 0.88 + 0.06),
            v3(x * 1.05, 0.075, -L * 1.1 - 0.03),
            [B * 0.56, r * 1.15, r * 0.85],
            { wide: r * 1.05, long: r * 1.55, high: r * 0.72, toes: 3 },
        )
        b.limb(
            {
                name: `fore-${handed(side)}`,
                kind: 'leg',
                side,
                front: true,
                phase: side > 0 ? 0.25 : 0.75,
                parent: chest,
                style: 'paw',
            },
            v3(x * 0.98, front - B * 0.25, L * 0.52),
            v3(x * 1.1, front * 0.48, L * 0.44),
            v3(x * 1.05, 0.075, L * 0.55),
            [B * 0.44, r * 1.2, r * 0.95],
            { wide: r * 1.2, long: r * 1.6, high: r * 0.78, toes: 3 },
        )
    }
    // The tail goes out, up, and over, and gets fatter until it remembers to stop.
    const big = lerp(0.82, 1.16, shape.length) * (1 - baby * 0.3)
    const plume = (
        [
            [0.1, 0.62, 0.07],
            [0.02, 1.06, 0.125],
            [0.3, 1.5, 0.19],
            [0.72, 1.62, 0.245],
            [1.14, 1.42, 0.215],
            [1.46, 1.08, 0.13],
            [1.6, 0.8, 0.045],
        ] as const
    ).map(([up, behind, thick]) => ({
        p: v3(0, rear + B * 0.2 + (up - 0.1) * 0.5 * big, -L - B * 0.35 - (behind - 0.62) * 0.5 * big),
        r: thick * big * lerp(0.86, 1.2, shape.round),
    }))
    // It can lay the whole tail down beside it, on one side or the other: once about its root, and then forward.
    const bottom = nth(plume, 0).p
    const turn = b.joint('tail-turn', pelvis, bottom)
    const lay = b.joint('tail-lay', turn, bottom)
    const hinges = [
        { joint: turn, channel: 'trunk', from: -1, to: 1, axis: 'y', by: 2.6 },
        { joint: lay, channel: 'trunk', from: -1, to: 1, axis: 'z', by: 2.9 },
    ] satisfies Hinge[]
    let parent = lay
    const tail = plume.slice(0, -1).map(({ p }, i) => (parent = b.joint(`tail-${i + 1}`, parent, p)))
    clay.cone(at[pelvis], nth(plume, 0).p, B * 0.5, nth(plume, 0).r, { bone: [pelvis, nth(tail, 0)], k: 0.08 })
    for (let i = 0; i < plume.length - 1; i++) {
        const [from, to] = [nth(plume, i), nth(plume, i + 1)]
        const tip = i > 3
        clay.cone(from.p, to.p, from.r, to.r, {
            bone: i + 1 < tail.length ? [nth(tail, i), nth(tail, i + 1)] : nth(tail, i),
            k: 0.05,
            ...(tip ? { region: 'belly' as const } : {}),
        })
    }
    return {
        ...NO_SKIRT,
        hinges,
        tail,
        pelvis,
        spine: [spine],
        chest,
        neck: [n1],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, rear + B * 0.2, -L - B * 0.72), dir: v3(0, 0.1, -1) },
        backRay: over(L * 0.5 + B * 0.7, -L - B * 0.4, B),
        path: [at[pelvis], at[spine], at[chest], at[n1], skull],
        torsoM: B,
    }
}

/** What is in its tail. It was in there before, it says. */
function loot(made: Kit): void {
    // Nothing in there has hair, so none of it is skin.
    const kit = { ...made, skin: made.hard }
    const { looks, life, frame, painter, skin, b } = kit
    const tail = frame.tail ?? []
    if (life.baby > 0.7) {
        // It has not started yet.
        return
    }
    const bone = nth(tail, 3)
    const { at } = nth(b.joints, bone)
    const side = looks.seed % 2 === 0 ? 1 : -1
    // It sticks out at the top, where it cannot be seen from below.
    const spot = b.clay.hit(v3(at.x + side * 0.02, at.y + 2, at.z + 0.1), v3(0, -1, 0), 3)
    const size = lerp(2.1, 1.4, life.baby)

    const held = holdOne(bone)
    const { paints } = painter
    const metal = new Color('#c9cdd2')
    const put = (x: number, y: number, z: number): Vector3 =>
        v3(spot.x + side * (x - 0.03) * size, spot.y + (y + 0.02) * size, spot.z + z * size)
    const bar = (a: Vector3, c: Vector3, wide: number, thick: number, color: Color, gloss = 0.1, sides = 8): void => {
        tube(
            skin,
            [0, 0.04, 0.5, 0.96, 1].map((t) => a.clone().lerp(c, t)),
            segments(kit, sides, 6),
            (t) => (t === 0 || t === 1 ? [wide * 0.6 * size, thick * 0.6 * size] : [wide * size, thick * size]),
            () => ({ color, hold: held, gloss }),
            v3(side, 0, 0),
        )
    }
    const kind = kit.rng.int(0, 4)
    if (kind === 0) {
        // Half a sandwich.
        const bread = new Color('#e9c48a')
        for (const [x, color, own] of [
            [0, bread, 1],
            [0.028, new Color('#7fae4b'), 1.12],
            [0.048, new Color('#e2603c'), 0.98],
            [0.07, new Color('#f3cf4f'), 1.06],
            [0.098, bread, 1],
        ] as const) {
            bar(put(x, -0.09, 0.02), put(x, 0.12 * own, 0.02), 0.13 * own, 0.017, color)
        }
    } else if (kind === 1) {
        // A spoon, by its handle.
        bar(put(-0.02, -0.12, 0.05), put(0.06, 0.16, -0.06), 0.016, 0.01, metal, 0.8)
        bar(put(0.055, 0.13, -0.05), put(0.085, 0.27, -0.1), 0.05, 0.016, metal, 0.8, 12)
    } else if (kind === 2) {
        // A key. Something somewhere is locked.
        const brass = new Color('#d9a441')
        bar(put(0.02, 0.02, 0), put(0.03, -0.12, 0.03), 0.018, 0.014, brass, 0.7)

        const n = segments(kit, 16, 10)
        const ring = Array.from({ length: n + 1 }, (_, i) => {
            const a = (i / n) * Math.PI * 2
            return put(0.02, 0.08 + Math.cos(a) * 0.06, Math.sin(a) * 0.06)
        })
        tube(
            skin,
            ring,
            6,
            () => [0.018 * size, 0.018 * size],
            () => ({ color: brass, hold: held, gloss: 0.7 }),
        )
    } else if (kind === 3) {
        // A button, off somebody's coat. There is still thread in it.
        const color = blend(paints.accent, new Color('#fff4e0'), 0.15)
        const n = segments(kit, 18, 10)
        const disc = [0, 0.004, 0.03, 0.034].map((x) => put(x, 0.02, 0))
        tube(
            skin,
            disc,
            n,
            (t) => (t === 0 || t === 1 ? [0.085 * size, 0.085 * size] : [0.105 * size, 0.105 * size]),
            () => ({ color, hold: held, gloss: 0.5 }),
        )
        tube(
            skin,
            [put(0.034, 0.02, 0), put(0.036, 0.02, 0)],
            n,
            () => [0.084 * size, 0.084 * size],
            () => ({ color: tone(color, 0.86), hold: held }),
        )
        for (const [y, z] of [
            [0.025, 0.025],
            [-0.025, 0.025],
            [0.025, -0.025],
            [-0.025, -0.025],
        ]) {
            bead(kit, put(0.034, 0.02 + y, z), 0.014 * size, paints.dark, held)
        }
    } else {
        // An egg. It would not like to say whose.
        const shell = blend(new Color('#bfe0dc'), paints.belly, 0.25)
        const n = segments(kit, 10, 7)
        const egg = Array.from({ length: n + 1 }, (_, i) => put(0.04, -0.09 + (0.22 * i) / n, 0))
        tube(
            skin,
            egg,
            segments(kit, 14, 8),
            (t) => {
                const r = 0.085 * size * Math.sqrt(Math.max(0.0004, 1 - (2 * t - 1) ** 2)) * lerp(1.1, 0.86, t)
                return [r, r]
            },
            (t, angle) => ({
                color: Math.sin(t * 31) * Math.sin(angle * 5 + t * 9) > 0.55 ? paints.mark : shell,
                hold: held,
                gloss: 0.3,
            }),
            v3(side, 0, 0),
        )
    }
}
