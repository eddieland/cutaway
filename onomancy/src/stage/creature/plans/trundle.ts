import type { Vector3 } from 'three'

import { Rng, lerp } from '../../core/rng.ts'
import { brows, lids } from '../acting.ts'
import { SIDES, nth, v3, vary } from '../frame.ts'
import { bead } from '../growths.ts'
import { blend, tone, tube } from '../mesh-buffer.ts'
import type { Kit } from '../parts.ts'
import { holdAt, onSkin, segments } from '../parts.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, handed, over } from '../plan.ts'
import { arc, hold, rise } from '../pose.ts'

const MOVES: Plan['moves'] = {
    /** It chews, more and more slowly, until it is not chewing. */
    nap: {
        lengthS: 4.2,
        beat: 0.6,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const lie = rise(0.06, 0.4, u)
            const chews = hold(0.04, 0.1, 0.44, 0.7, u) * (1 - u * 0.8)
            const slow = Math.sin(t * 1.3)
            p.crouch += lie * 1.02
            p.squash += lie * 0.06
            p.wide += lie * 0.22
            p.bow += rise(0.4, 0.62, u) * 0.6
            p.jaw += chews * Math.max(0, Math.sin(t * (9 - u * 7))) * 0.4
            p.smirk += chews * Math.sin(t * (4.5 - u * 3.5)) * side
            lids(p, 0.35 * lie + rise(0.36, 0.6, u) * 0.75, rise(0.4, 0.62, u) * 0.6)
            p.puff += lie * slow * 0.8
            p.earDroop += lie * 0.5
            p.smile += lie * 0.4
            m.voice(0.05, 'sigh', 0.6)
            m.voice(0.16, 'munch', 0.6)
            m.voice(0.28, 'munch', 0.5)
            m.voice(0.42, 'munch', 0.3)
            m.voice(0.7, 'snore', 0.9)
            m.voice(0.98, 'snore', 0.9)
        },
    },
    /** It has been a hill for a long time, and it goes back to that. */
    guard: {
        lengthS: 1.9,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.02, 0.14, 0.82, 1, u)
            const jolt = hold(0.36, 0.4, 0.43, 0.56, u)
            p.crouch += on * 1.02
            p.squash += on * 0.06 + jolt * 0.05
            p.neckP += on * 0.55
            p.headP += on * 0.42
            p.wide += on * 0.16
            lids(p, on * 0.55, on * 0.5)
            brows(p, -on * 0.4, on * 0.4)
            // One eye goes to see who that was.
            const peep = hold(0.58, 0.64, 0.74, 0.8, u)
            p.lidL -= side > 0 ? peep * 0.7 : 0
            p.lidR -= side > 0 ? 0 : peep * 0.7
            m.voice(0.08, 'grumble', 0.6)
            m.thud(0.14, -1, 0.9)
        },
    },
    /** A hill does not hurry. A hill arrives. */
    rush: {
        lengthS: 2.1,
        beat: 0.6,
        play: (m) => {
            const { pose: p, u, t, big } = m
            const set = hold(0.02, 0.2, 0.34, 0.46, u)
            const goes = rise(0.36, 0.6, u) * (1 - rise(0.78, 0.98, u))
            p.shiftZ -= set * 0.07
            p.crouch += set * 0.35
            p.hopZ += goes * 0.62 * big
            p.pitch += goes * 0.12
            p.neckP += goes * 0.4
            p.headP += goes * 0.5 + set * 0.2
            p.roll += Math.sin(t * 21) * goes * 0.05
            p.squash += arc(0.57, 0.7, u) * 0.14
            lids(p, 0.4 * set + goes * 0.45, goes * 0.4)
            brows(p, -goes * 0.7, goes * 0.7)
            m.voice(0.1, 'grumble', 0.9)
            m.voice(0.44, 'roar', 1)
            m.thud(0.42, 0, 0.7)
            m.thud(0.5, 1, 0.8)
            m.thud(0.6, -1, 1)
        },
    },
    /** It rocks from side to side, in case that is what was wanted. The things on it rock too. */
    play: {
        lengthS: 3.4,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.06, 0.2, 0.8, 0.94, u)
            const beat = Math.sin(u * Math.PI * 7) * side
            p.roll += on * beat * 0.2
            p.shiftX += on * beat * 0.05
            p.headR -= on * beat * 0.24
            p.crouch += on * 0.16
            p.tailSide += on * beat
            p.jaw += on * 0.24
            p.smile += on
            p.earL += on * beat * 0.7
            p.earR -= on * beat * 0.7
            lids(p, on * 0.12, on * 0.5)
            m.voice(0.1, 'happy', 0.7)
            m.voice(0.5, 'happy', 0.9)
            for (let k = 1; k < 7; k++) {
                m.thud(k / 7 + 0.03, k % 2, 0.6)
            }
        },
    },
}

/** A hill on four short legs. It has been here for some time, and people have put things on it. */
export const trundle: Plan = {
    build,
    addParts: landmark,
    moves: MOVES,
    manner: {
        ...WALK,
        speedM: 0.85,
        travel: 0.95,
        bob: 0.022,
        waddle: 0.1,
        nod: 0.03,
        hips: 0.8,
        headTurnRad: 0.75,
        bow: { crouch: 0.3, pitch: 0.24, neck: 0.55, head: 0.5 },
        mien: { lidL: 0.16, lidR: 0.16, lowL: 0.1, lowR: 0.1, headP: -0.06 },
    },
    figure: {
        wide: 1.08,
        under: [0, -0.97, 0.22],
        lie: [0, -0.5, -1],
        grain: 1.17,
        face: { snout: 1.1, ears: 0.9, eyes: 0.92 },
    },
}

function build({ looks, life, b, root, fat, paunch, bigHead, stubby }: Made): Bones {
    const { shape } = looks
    const { baby, old } = life
    const { clay } = b
    const B = 0.47 * vary(shape.bulk, 0.4) * fat * (1 - baby * 0.12)
    const L = 0.4 * vary(shape.length, 0.6) * (1 - baby * 0.35)
    const leg = 0.22 * vary(shape.legs, 0.7) * stubby
    const y = leg + B * 0.86
    const R = 0.35 * bigHead
    const pelvis = b.joint('pelvis', root, v3(0, y - 0.02, -L))
    const spine = b.joint('spine-1', pelvis, v3(0, y + 0.02 - old * 0.04, -L * 0.15))
    const chest = b.joint('chest', spine, v3(0, y + 0.04, L * 0.7))
    // A small one has a large head, and holds its chin out of the grass.
    const skull = v3(0, y - B * 0.12 + 0.16 * shape.neck - old * 0.05 + baby * 0.17, L * 0.8 + B * 0.74 + R * 0.5)
    const neck = b.joint('neck-1', chest, v3(0, y + 0.02, L * 0.8 + B * 0.4))
    const head = b.joint('head', neck, v3(0, skull.y - R * 0.15, skull.z - R * 0.6))
    const at = b.joints.map((j) => j.at)
    clay.ball(at[pelvis], B * 0.95, B * 0.93, B * 0.92, { bone: pelvis })
    clay.cone(at[pelvis], at[spine], B * 0.9, B * 0.92, { bone: [pelvis, spine], k: 0.2 })
    clay.cone(at[spine], at[chest], B * 0.92, B * 0.95, { bone: [spine, chest], k: 0.2 })
    clay.ball(v3(0, y - B * (0.2 + 0.1 * old), -0.02), B * 0.98 * paunch, B * 0.84 * paunch, L + B * 0.6, {
        bone: spine,
        region: 'belly',
        k: 0.18,
    })
    // The hill. Its top is over its shoulders, further back on some.
    const top = lerp(0.35, -0.25, shape.snout) * L
    const high = B * lerp(0.72, 1.12, shape.neck) * (1 - baby * 0.25)
    clay.ball(v3(0, y + B * 0.36, top), B * 0.92, high, L * 0.62 + B * 0.55, { bone: [spine, chest], k: 0.26 })
    clay.cone(at[chest], v3(0, skull.y - R * 0.1, skull.z - R * 0.3), B * 0.8, R * 0.72, {
        bone: [chest, neck],
        k: 0.2,
    })
    const r = B * 0.34 * vary(shape.legs, -0.3)
    const pointed = new Rng(looks.seed).fork('feet').chance(0.6) ? 'hoof' : 'paw'
    const style = shape.round > 0.45 ? 'pad' : pointed
    for (const side of SIDES) {
        for (const front of [false, true]) {
            const z = front ? L * 0.82 : -L * 1.02
            const x = B * 0.61 * side
            b.limb(
                {
                    name: `${front ? 'fore' : 'hind'}-${handed(side)}`,
                    kind: 'leg',
                    side,
                    front,
                    phase: (front ? 0.25 : 0) + (side > 0 ? 0 : 0.5),
                    parent: front ? chest : pelvis,
                    style,
                },
                v3(x * 0.92, leg + B * 0.42, z),
                v3(x * 1.08, leg * 0.62, z + (front ? 0.015 : 0.05)),
                v3(x * 1.1, 0.09, z),
                [r * 1.35, r * 1.02, r * 0.95],
                { wide: r * 1.12, long: r * 1.2, high: r * 0.72, toes: style === 'hoof' ? 2 : 3 },
            )
        }
    }
    return {
        ...NO_SKIRT,
        pelvis,
        spine: [spine],
        chest,
        neck: [neck],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, y + B * 0.25, -L - B * 0.8), dir: v3(0, 0.15, -1) },
        backRay: over(L * 1.05, -L - B * 0.5, B),
        path: [at[pelvis], at[spine], at[chest], skull],
        torsoM: B,
    }
}

/** What somebody put on the hill. It has not noticed. */
function landmark(own: Kit): void {
    // Whatever its coat is, a bench has no hair on it.
    const kit = { ...own, skin: own.hard }
    const { frame, painter, looks, life, skin, rng } = kit
    const { paints } = painter
    const { seed } = looks
    const wood = blend(paints.horn, paints.dark, 0.35)
    const paint = blend(paints.accent, paints.belly, 0.15)
    const size = frame.torsoM * lerp(1.75, 1.15, life.baby)
    // The highest point of its back, a little to one side, as a path would have it.
    let top = onSkin(kit, v3(0, 3, 0), v3(0, -1, 0)).at
    for (let z = -0.5; z <= 0.6; z += 0.05) {
        const { at } = onSkin(kit, v3(0, 3, z), v3(0, -1, 0))
        top = at.y > top.y ? at : top
    }
    const on = (x: number, z: number): Vector3 =>
        onSkin(kit, v3(top.x + x * size, 3, top.z + z * size), v3(0, -1, 0)).at.add(v3(0, -0.02, 0))
    /** A length of wood or stone, thicker one way than the other. */
    const beam = (
        from: Vector3,
        to: Vector3,
        wide: number,
        thick: number,
        color: typeof wood,
        face = v3(0, 0, 1),
    ): void => {
        const held = holdAt(kit, from.clone().setY(top.y - 0.03))
        const path = [0, 0.03, 0.5, 0.97, 1].map((t) => from.clone().lerp(to, t))
        tube(
            skin,
            path,
            segments(kit, 10, 6),
            (t) => (t === 0 || t === 1 ? [wide * 0.55 * size, thick * 0.55 * size] : [wide * size, thick * size]),
            (t, angle) => ({ color: tone(color, 0.86 + 0.1 * Math.sin(angle * 3) + t * 0.08), hold: held }),
            face,
        )
    }
    const lean = rng.range(-0.16, 0.16)
    const kind = rng.int(0, 4)
    if (kind === 0) {
        // A signpost. Both ways are the wrong way.
        const foot = on(0.1, 0)
        const up = v3(lean, 1, lean * 0.6).normalize()
        const head = foot.clone().addScaledVector(up, size * 1.15)
        beam(foot, head, 0.055, 0.055, wood)
        for (const [h, a, long] of [
            [0.98, 0.35, 0.62],
            [0.72, 3.6, 0.5],
        ]) {
            const way = v3(Math.cos(a), 0.04, Math.sin(a))
            const at = foot.clone().addScaledVector(up, size * h * 1.1)
            beam(
                at.clone().addScaledVector(way, -0.14 * size),
                at.clone().addScaledVector(way, long * size),
                0.12,
                0.035,
                paint,
                v3(-way.z, 0, way.x),
            )
        }
    } else if (kind === 1) {
        // A bench, for the view.
        const y = Math.max(on(-0.34, 0).y, on(0.34, 0).y) + 0.2 * size
        const [l, r] = [v3(top.x - 0.46 * size, y, top.z), v3(top.x + 0.46 * size, y, top.z)]
        for (const x of [-0.32, 0.32]) {
            for (const z of [-0.13, 0.13]) {
                beam(on(x, z), v3(top.x + x * size, y, top.z + z * size), 0.035, 0.035, wood)
            }
            beam(
                v3(top.x + x * size, y, top.z - 0.15 * size),
                v3(top.x + x * size, y + 0.42 * size, top.z - 0.24 * size),
                0.035,
                0.035,
                wood,
            )
        }
        for (const z of [-0.09, 0.09]) {
            beam(l.clone().add(v3(0, 0, z * size)), r.clone().add(v3(0, 0, z * size)), 0.08, 0.03, paint, v3(0, 1, 0))
        }
        for (const h of [0.2, 0.36]) {
            const back = v3(0, h * size, (-0.17 - h * 0.18) * size)
            beam(l.clone().add(back), r.clone().add(back), 0.06, 0.025, paint)
        }
    } else if (kind === 2) {
        // Some of a fence. The rest of it is on another hill.
        const posts = [-0.62, -0.2, 0.22, 0.66].map((z, i) => {
            const foot = on(0.12 * Math.sin(i * 2), z)
            const head = foot
                .clone()
                .add(v3(0.05 * Math.sin(i * 3 + seed), 0.52 + 0.06 * Math.cos(i * 5), 0).multiplyScalar(size))
            beam(foot, head, 0.055, 0.045, wood, v3(1, 0, 0))
            return { foot, head }
        })
        for (const t of [0.42, 0.76]) {
            for (let i = 0; i < posts.length - 1; i++) {
                // The last one has come off at one end.
                const loose = i === 2 && t > 0.5 ? 0.45 : 0
                const [p, q] = [nth(posts, i), nth(posts, i + 1)]
                beam(
                    p.foot.clone().lerp(p.head, t),
                    q.foot.clone().lerp(q.head, t - loose),
                    0.045,
                    0.022,
                    paint,
                    v3(1, 0, 0),
                )
            }
        }
    } else if (kind === 3) {
        // Two stones and one on top. Nobody knows who, or how, or why here.
        const stone = blend(tone(paints.belly, 0.86), painter.paints.dark, 0.16)
        const heads = [-0.34, 0.34].map((z) => {
            const foot = on(0, z)
            const head = foot.clone().setY(top.y + 0.62 * size)
            beam(foot, head, 0.15, 0.12, stone, v3(1, 0, 0))
            return head
        })
        beam(
            nth(heads, 0)
                .clone()
                .add(v3(0, 0.08 * size, -0.2 * size)),
            nth(heads, 1)
                .clone()
                .add(v3(0, 0.11 * size, 0.22 * size)),
            0.11,
            0.15,
            tone(stone, 1.08),
            v3(0, 1, 0),
        )
    } else {
        // One small tree of felt balls, bent by the wind that is only up there.
        const foot = on(0, 0)
        const crown = foot.clone().add(v3(0.05, 0.72, -0.26).multiplyScalar(size))
        const bend = foot.clone().add(v3(0, 0.42, -0.02).multiplyScalar(size))
        beam(foot, bend, 0.06, 0.06, wood)
        beam(bend, crown, 0.05, 0.05, wood)
        const leaves = blend(paints.accent, paints.mark, 0.12)
        const held = holdAt(kit, foot)
        for (const [x, y, z, r] of [
            [0, 0.1, 0, 0.34],
            [0.18, 0, -0.24, 0.26],
            [-0.18, 0.02, -0.18, 0.27],
            [0.02, 0.26, -0.2, 0.25],
            [0, -0.02, -0.42, 0.18],
        ]) {
            bead(kit, crown.clone().add(v3(x, y, z).multiplyScalar(size)), r * size, tone(leaves, 0.92 + y * 0.5), held)
        }
    }
}
