import type { Vector3 } from 'three'
import { Color } from 'three'

import { clamp01, lerp, smoothstep } from '../../core/rng.ts'
import type { Looks } from '../../looks/looks.ts'
import { both, brows, ears, fierce, lids, paw } from '../acting.ts'
import { SIDES, kindOf, nth, v3, vary } from '../frame.ts'
import { bead, chainOf } from '../growths.ts'
import { blend, holdAlong, holdOne, sheet, tone, tube } from '../mesh-buffer.ts'
import type { Kit } from '../parts.ts'
import { curve, holdAt, onSkin, segments } from '../parts.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, handed, over } from '../plan.ts'
import type { Pose } from '../pose.ts'
import { hold, rise, swing } from '../pose.ts'

/** Both hands over its eyes. The world is gone, and so is it. */
function hides(p: Pose, on: number): void {
    both(p, -0.56 * on, 1.12 * on, 0.5 * on)
    p.pitch -= on * 0.12
    p.headP += on * 0.18
}

const MOVES: Plan['moves'] = {
    /** It makes itself as small as a thing can that is not small, with one hand under its cheek. */
    nap: {
        lengthS: 4,
        beat: 0.5,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const lie = rise(0.22, 0.52, u)
            const slow = Math.sin(t * 1.4)
            // First it looks under itself. Somebody has to.
            const look = hold(0.02, 0.08, 0.16, 0.22, u)
            p.bow += look * 0.8
            p.headR += look * side * 0.7
            p.crouch += lie * 0.9
            p.pitch += lie * lerp(0.5, 0.98, smoothstep(0.1, 0.55, m.age))
            p.side += lie * side * 0.35
            p.neckP -= lie * 0.1
            p.headR += lie * side * 0.42
            paw(p, side, lie * -0.3, 0, lie * 0.3)
            paw(p, -side as 1 | -1, lie * 0.12, 0, lie * 0.24)
            lids(p, 0.5 * rise(0.2, 0.36, u) + lie * 0.7, lie * 0.5)
            p.puff += lie * slow * 0.9
            p.jaw += lie * Math.max(0, slow) * 0.24
            p.smile += lie * 0.3
            m.voice(0.06, 'ask', 0.3)
            m.voice(0.3, 'sigh', 0.8)
            m.voice(0.64, 'snore', 1)
            m.voice(0.96, 'snore', 1)
        },
    },
    /** BOO. Then it is sorry, because somebody could have been frightened. */
    taunt: {
        lengthS: 2.8,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, big } = m
            const low = hold(0.02, 0.14, 0.2, 0.25, u)
            const boo = hold(0.22, 0.28, 0.48, 0.56, u)
            const sorry = hold(0.58, 0.68, 0.9, 1, u)
            p.crouch += low * 0.7
            p.pitch -= boo * 0.4 * big
            both(p, boo * 0.4, boo * 0.75, boo * 0.4)
            p.jaw += boo * 1.05
            p.puff += boo * 1.6
            p.headP -= boo * 0.2
            lids(p, -0.4 * boo, 0)
            p.shiver += boo * 0.4
            // Its own shout was the loudest thing in the room.
            brows(p, sorry * 0.9, -sorry)
            hides(p, sorry * 0.55)
            p.smile -= sorry * 0.3
            m.voice(0.24, 'roar', 1.2)
            m.voice(0.7, 'ask', 0.4)
        },
    },
    /** It hides behind its hands. You go nearer, to see whether it is well. It is very well. */
    trick: {
        lengthS: 2.1,
        beat: 0.62,
        play: (m) => {
            const { pose: p, u, side } = m
            const shut = hold(0.04, 0.16, 0.5, 0.57, u)
            const peep = hold(0.32, 0.37, 0.43, 0.48, u)
            const boo = hold(0.55, 0.61, 0.74, 0.88, u)
            hides(p, shut)
            paw(p, side, peep * 0.18, -peep * 0.08, 0)
            p.shiver += shut * 0.6 * (1 - peep)
            both(p, boo * 0.35, boo * 0.7, boo * 0.45)
            p.shiftZ += boo * 0.08
            p.jaw += boo * 0.95
            p.smile += peep * 0.6 + boo * 0.8
            p.puff += boo * 1.2
            brows(p, boo * 0.8, 0)
            lids(p, -0.4 * boo, 0)
            m.voice(0.12, 'ask', 0.4)
            m.voice(0.57, 'roar', 0.9)
            m.voice(0.8, 'happy', 0.6)
        },
    },
    /** One long arm, from much further away than anybody expects. */
    rush: {
        lengthS: 1.9,
        beat: 0.52,
        play: (m) => {
            const { pose: p, u, side, big } = m
            const back = hold(0.04, 0.26, 0.38, 0.46, u)
            const out = hold(0.42, 0.5, 0.58, 0.78, u)
            p.twist += (back * 0.5 - out * 0.6) * side
            p.pitch += out * 0.3 - back * 0.16
            p.shiftZ += out * 0.12 * big - back * 0.06
            paw(p, side, back * 0.35 - out * 0.1, back * 0.6 + out * 0.7, out * 1.05 * big - back * 0.4)
            fierce(p, hold(0.03, 0.12, 0.7, 0.9, u))
            p.jaw += out * 0.6
            p.headP -= out * 0.15
            m.voice(0.14, 'grumble', 0.7)
            m.voice(0.44, 'roar', 0.9)
            m.thud(0.76, side > 0 ? 0 : 1, 0.8)
        },
    },
    /** Under the bed. There is no bed. It does its best. */
    guard: {
        lengthS: 1.9,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.02, 0.14, 0.82, 1, u)
            const jolt = hold(0.36, 0.4, 0.44, 0.6, u)
            const peep = hold(0.6, 0.66, 0.76, 0.82, u)
            p.crouch += on * 0.78
            p.pitch += on * 0.5
            p.neckP += on * 0.3
            p.headP += on * 0.2 - peep * 0.35
            both(p, -on * 0.42, on * 0.66, on * 0.44)
            p.squash += jolt * 0.12
            p.shiftZ -= jolt * 0.05
            p.shiver += jolt
            lids(p, on * 0.9 - peep * 1.2, on * 0.3)
            p.gazeX += peep * side * 0.4
            p.gazeOn += peep
            ears(p, -on)
            m.voice(0.06, 'grumble', 0.4)
            m.thud(0.14, -1, 0.5)
        },
    },
    cower: {
        lengthS: 2.8,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u } = m
            const on = hold(0.02, 0.12, 0.86, 1, u)
            const peep = hold(0.5, 0.56, 0.66, 0.72, u)
            hides(p, on)
            both(p, peep * 0.16, -peep * 0.06, 0)
            p.shiver += on * (1.2 - peep)
            brows(p, on * 0.8, -on)
            ears(p, -on)
            p.smile -= on * 0.6
            m.voice(0.06, 'yelp', 0.6)
            m.voice(0.52, 'ask', 0.3)
        },
    },
    /** Where did you go? It counts, and it peeps between its fingers, and it is so glad that you are there. */
    play: {
        lengthS: 3.8,
        beat: 0.62,
        play: (m) => {
            const { pose: p, u, side } = m
            const shut = hold(0.06, 0.16, 0.5, 0.57, u)
            const peep = hold(0.3, 0.34, 0.4, 0.44, u)
            const there = hold(0.56, 0.62, 0.86, 0.97, u)
            hides(p, shut)
            paw(p, side, peep * 0.2, -peep * 0.08, 0)
            both(p, there * 0.75, there * 0.7, there * 0.15)
            p.sit += there * 0.7
            p.jaw += there * 0.9
            p.smile += 0.5 + there
            brows(p, there, -0.2)
            lids(p, -0.4 * there, 0)
            p.puff += there * 0.9
            p.roll += swing(0.6, 0.95, 3, u) * 0.14
            m.voice(0.2, 'ask', 0.4)
            m.voice(0.6, 'happy', 1.1)
            m.voice(0.78, 'happy', 0.8)
        },
    },
    /** With the ends of two fingers, one at a time, and the little finger out. */
    eat: {
        lengthS: 3.6,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const reach = hold(0.04, 0.14, 0.2, 0.28, u) + hold(0.44, 0.5, 0.54, 0.6, u)
            const lift = hold(0.22, 0.3, 0.38, 0.45, u) + hold(0.56, 0.62, 0.7, 0.78, u)

            p.bow += reach * 0.35
            paw(p, side, -reach * 0.2 - lift * 0.62, reach * 0.06 + lift * 0.92, reach * 0.35 + lift * 0.52)
            p.jaw += hold(0.26, 0.3, 0.34, 0.38, u) * 0.7 + hold(0.6, 0.64, 0.67, 0.71, u) * 0.7
            const chew = hold(0.36, 0.4, 0.48, 0.52, u) + hold(0.7, 0.74, 0.84, 0.88, u)
            p.jaw += chew * Math.max(0, Math.sin(t * 18)) * 0.22
            lids(p, chew * 0.6, chew * 0.7)
            p.smile += chew + rise(0.86, 0.94, u)
            p.blush += rise(0.7, 0.8, u) * 0.7
            m.voice(0.38, 'munch', 0.4)
            m.voice(0.44, 'munch', 0.4)
            m.voice(0.72, 'munch', 0.4)
            m.voice(0.8, 'munch', 0.4)
            m.voice(0.9, 'happy', 0.6)
        },
    },
}

/** Large, with shoulders higher than its head and arms to the ground. It lives under beds, and it is sorry about that. */
export const loom: Plan = {
    build,
    addParts: keepsakes,
    moves: MOVES,
    manner: {
        ...WALK,
        speedM: 0.95,
        turnRadS: 2,
        duty: 0.66,
        travel: 0.9,
        lift: 0.26,
        bob: 0.03,
        waddle: 0.09,
        nod: 0.03,
        twist: 0.09,
        hips: 0.35,
        headTurnRad: 0.9,
        bow: { crouch: 0.75, pitch: 0.4, neck: 0.8, head: 0.3 },
        mien: { angle: -0.8, browL: 0.35, browR: 0.35, headP: 0.05, lidL: -0.12, lidR: -0.12, pupil: 0.15 },
        scratch: 'hand',
        reach: 1,
    },
    figure: {
        grain: 1.23,
        wide: 1.08,
        under: [0, -0.62, 0.78],
        lie: [0, -0.8, -0.6],
        face: { snout: 0.72, eyes: 1.06, apart: 0.06, ears: 0.62, jaw: 0.64, grin: 1.02 },
    },
}

type Line = readonly (readonly [across: number, up: number, ahead: number])[]

/** How a horn goes from the skull to its end, in head sizes. The other horn is bent, from a doorway. */
const HORNS: readonly Line[] = [
    [
        [0.56, 0.6, -0.04],
        [0.98, 1, -0.08],
        [1.2, 1.46, -0.06],
        [1.14, 1.98, 0.02],
    ],
    // Wide, like the handles of a bicycle.
    [
        [0.56, 0.5, -0.04],
        [1.2, 0.72, -0.02],
        [1.86, 0.82, 0.08],
        [2.2, 1.34, 0.2],
    ],
    // High. It has never been through a door without a sound.
    [
        [0.42, 0.66, -0.04],
        [0.58, 1.34, -0.16],
        [0.8, 2.06, -0.16],
        [0.72, 2.8, 0],
    ],
    // Round, and down again beside its cheeks.
    [
        [0.5, 0.66, -0.04],
        [1.08, 1.42, -0.06],
        [1.76, 1.36, 0.1],
        [1.9, 0.68, 0.36],
    ],
]

/** The hump of its shoulders, in trunk sizes. */
interface Hump {
    up: number
    behind: number
    wide: number
    high: number
    deep: number
}

const HUMPS: readonly Hump[] = [
    { up: 0.42, behind: 0.04, wide: 1.08, high: 0.66, deep: 0.82 },
    // A mountain.
    { up: 0.78, behind: 0.12, wide: 0.84, high: 0.98, deep: 0.78 },
    // A wardrobe.
    { up: 0.24, behind: 0, wide: 1.36, high: 0.6, deep: 0.86 },
]

function build({ looks, life, b, root, fat, paunch, lean, bigHead, stubby }: Made): Bones {
    const { shape } = looks
    const { baby, old } = life
    const { clay } = b
    const B = 0.38 * vary(shape.bulk, 0.34) * fat
    const leg = 0.2 * vary(shape.legs, 0.5) * stubby
    const arm = 1.34 * vary(shape.length, 0.36) * lerp(1, 0.72, baby)
    const R = 0.34 * bigHead ** 0.8
    const pelvis = b.joint('pelvis', root, v3(0, leg + B * 0.52, -0.42))
    const s1 = b.joint('spine-1', pelvis, v3(0, lerp(leg + B * 0.5, arm, 0.42), -0.24))
    const chest = b.joint('chest', s1, v3(0, arm * 0.96, 0.04))
    const top = b.joints[chest].at
    const n1 = b.joint('neck-1', chest, v3(0, top.y - B * 0.3, 0.3))
    const skull = v3(0, top.y - B * 0.34 + R * 0.4 * shape.neck - old * 0.08, 0.34 + R * 0.62)
    const head = b.joint('head', n1, v3(0, skull.y - R * 0.3, skull.z - R * 0.42))
    const at = b.joints.map((j) => j.at)
    clay.ball(at[pelvis], B * 0.64, B * 0.62, B * 0.6, { bone: pelvis })
    clay.cone(at[pelvis], at[s1], B * 0.62, B * 0.8, { bone: [pelvis, s1], k: 0.14 })
    clay.cone(at[s1], at[chest], B * 0.8, B, { bone: [s1, chest], k: 0.16, stretch: [1.12, 1, 1] })
    // The hump of its shoulders is the highest thing on it.
    const hump = kindOf(looks, 'hump', HUMPS)
    clay.ball(v3(0, top.y + B * hump.up, -hump.behind), B * hump.wide, B * hump.high, B * hump.deep, {
        bone: chest,
        k: 0.16,
    })
    clay.ball(v3(0, lerp(at[s1].y, top.y, 0.5) - B * 0.16, 0), B * 0.86 * paunch, B * 0.8 * paunch, B * 0.76 * paunch, {
        bone: [s1, chest],
        region: 'belly',
        k: 0.14,
    })
    clay.cone(at[chest], v3(0, skull.y - R * 0.2, skull.z - R * 0.4), B * 0.74, R * 0.7, { bone: [chest, n1], k: 0.14 })
    const r = 0.115 * lean * vary(shape.bulk, 0.4)
    for (const side of SIDES) {
        b.limb(
            {
                name: `hind-${handed(side)}`,
                kind: 'leg',
                side,
                front: false,
                phase: side > 0 ? 0 : 0.5,
                parent: pelvis,
                style: 'pad',
            },
            v3(B * 0.46 * side, leg + B * 0.24, -0.42),
            v3(B * 0.62 * side, leg * 0.66 + 0.03, -0.3),
            v3(B * 0.6 * side, 0.08, -0.38),
            [r * 1.5, r * 1.15, r * 1.05],
            { wide: r * 1.4, long: r * 1.8, high: r * 0.9, toes: 3, out: 0.32 },
        )
        // Well out from its sides, so that there is air between its arms and itself.
        const wide = B * Math.max(1, paunch ** 0.5)
        b.limb(
            {
                name: `fore-${handed(side)}`,
                kind: 'leg',
                side,
                front: true,
                phase: side > 0 ? 0.52 : 0.02,
                parent: chest,
                style: 'paw',
            },
            v3((wide + r * 0.2) * side, top.y + B * 0.34, 0.02),
            v3((wide + r * 3) * side, arm * 0.56, 0.1),
            v3((wide + r * 2.5) * side, 0.12, 0.42),
            [r * 1.15, r * 0.82, r * 1.02],
            { wide: r * 1.75, long: r * 1.7, high: r * 1.35, toes: 4, out: -0.1 },
        )
    }
    // Two horns. A sock is on one of them, and its end swings.
    const odd = looks.seed % 2 === 0 ? 1 : -1
    const [, , , end] = hornLine(looks, skull, R, odd, 0)
    // Beside its cheek it has less room, and a newborn has none.
    const hang = clamp01((end.y - skull.y) / R + 0.2) * lerp(1, 0.35, life.baby)
    const sock = chainOf(b, 'skirt-0', head, [
        end,
        end.clone().add(v3(odd * R * 0.2, R * 0.02, -R * 0.12)),
        end.clone().add(v3(odd * R * 0.42, -R * 0.5 * hang, -R * 0.16)),
        end.clone().add(v3(odd * R * 0.44, -R * 1.05 * hang, -R * 0.1)),
    ])
    return {
        ...NO_SKIRT,
        skirts: [sock],
        pelvis,
        spine: [s1],
        chest,
        neck: [n1],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, leg + B * 0.6, -0.42 - B * 0.62), dir: v3(0, 0.05, -1) },
        backRay: over(0.1, -0.5, B),
        path: [at[pelvis], at[s1], at[chest], at[n1], skull],
        torsoM: B,
    }
}

/** From the skull out and up. The other one is bent, from a doorway. `bent` is 0 or 1. */
function hornLine(looks: Looks, skull: Vector3, R: number, side: 1 | -1, bent: number): Vector3[] {
    return kindOf(looks, 'horns', HORNS).map(([x, y, z], i) => {
        const off = bent * Math.max(0, i - 1)
        return skull.clone().add(v3(side * (x + off * 0.3) * R, (y - off * 0.26) * R, z * R))
    })
}

/** Its horns, the sock, and what a person loses under a bed in ten years. */
function keepsakes(kit: Kit): void {
    const { looks, life, frame, head, painter, rng, b, skin } = kit
    const { paints } = painter
    const { seed } = looks
    const { center: skull, radius: R } = head
    const at = b.joints.map((j) => j.at)
    const odd = seed % 2 === 0 ? 1 : -1
    const own = holdOne(frame.head)
    const grown = lerp(1, 0.45, life.baby)
    const line = (side: 1 | -1, bent: number): Vector3[] =>
        curve(
            hornLine(looks, skull, R, side, bent).map((p, _, all) => all[0].clone().lerp(p, side === odd ? 1 : grown)),
            segments(kit, 12, 8),
        )
    for (const side of SIDES) {
        tube(
            skin,
            line(side, side === odd ? 0 : 1),
            segments(kit, 11, 7),
            (t) => {
                const r = R * lerp(0.24, 0.09, t) * (1 + 0.07 * Math.sin(t * 40))
                return [r, r]
            },
            (t) => ({
                color: tone(blend(paints.horn, paints.dark, 0.35 * (1 - t)), 0.92 + 0.12 * Math.sin(t * 40)),
                hold: own,
                gloss: 0.3,
            }),
        )
    }

    // The sock is on up to the heel. The rest of it hangs.
    const horn = line(odd, 0)
    const [chain] = frame.skirts
    const yarn = blend(paints.accent, paints.belly, 0.1)
    const other = blend(paints.belly, paints.accent, 0.12)
    const loose = [
        ...chain.map((j) => nth(at, j)),
        nth(at, nth(chain, 2))
            .clone()
            .add(v3(odd * R * 0.12, -R * 0.42, R * 0.16)),
    ]
    const path = curve(
        [horn[Math.round(horn.length * 0.52)], horn[Math.round(horn.length * 0.8)], ...loose],
        segments(kit, 22, 14),
    )
    tube(
        skin,
        path,
        segments(kit, 12, 8),
        (t) => {
            const cuff = smoothstep(0.1, 0.05, t) * 0.05
            const toe = Math.sqrt(Math.max(0.04, 1 - smoothstep(0.86, 1.01, t) ** 2))
            const r = R * (0.235 + cuff + 0.02 * smoothstep(0.4, 0.8, t)) * toe
            return [r, r * lerp(1, 0.72, smoothstep(0.3, 0.6, t))]
        },
        (t, angle) => {
            // A cuff, two thin rings, a heel that somebody darned, and a toe.
            const ring = Math.abs(t - 0.17) < 0.022 || Math.abs(t - 0.24) < 0.022
            const heel = Math.hypot((t - 0.5) / 0.09, Math.sin(angle / 2) / 0.8) < 1
            const c = heel ? paints.mark : t < 0.1 || t > 0.88 || ring ? other : yarn
            return {
                color: tone(c, 0.88 + 0.12 * Math.cos(angle * 7)),
                hold: t < 0.3 ? own : holdAlong(chain, (t - 0.3) / 0.7),
            }
        },
    )

    // Buttons, a marble, and dust, wherever they stuck. More of them every year.
    const count = 2 + Math.round(life.age * 3)
    const dust = new Color('#b9b2ab')
    for (let k = 0; k < count; k++) {
        const t = rng.range(0.05, 0.85)
        const across = rng.range(-0.75, 0.75)
        const { from, dir } = frame.backRay(t, across)
        const { at: spot, normal } = onSkin(kit, from, dir)
        const stuck = holdAt(kit, spot)
        const kind = k % 3
        if (kind === 0) {
            button(kit, spot, normal, R * rng.range(0.13, 0.19), k % 2 === 0 ? yarn : paints.mark, stuck)
        } else if (kind === 1) {
            const size = R * rng.range(0.1, 0.17)
            for (let i = 0; i < 3; i++) {
                const by = v3(rng.range(-1, 1), rng.range(-0.3, 0.6), rng.range(-1, 1)).multiplyScalar(size * 0.7)
                bead(
                    kit,
                    spot
                        .clone()
                        .add(by)
                        .addScaledVector(normal, size * 0.8),
                    size * rng.range(0.6, 1),
                    dust,
                    stuck,
                )
            }
        } else {
            bead(kit, spot.clone().addScaledVector(normal, R * 0.11), R * 0.1, paints.accent, stuck)
        }
    }
}

/** A button with four holes, flat on the coat. */
function button(
    kit: Kit,
    at: Vector3,
    normal: Vector3,
    radius: number,
    color: Color,
    stuck: ReturnType<typeof holdOne>,
): void {
    const u = v3(1, 0, 0).addScaledVector(normal, -normal.x).normalize()
    const w = normal.clone().cross(u)
    const rings = [1, 1.02, 0.86, 0.74, 0.45, 0.2, 0.001]
    const lift = [0.02, 0.2, 0.3, 0.2, 0.18, 0.18, 0.18]
    const n = segments(kit, 20, 12)
    sheet(kit.skin, rings.length - 1, n, true, (i, j) => {
        const a = (j / n) * Math.PI * 2
        const r = radius * rings[i]
        const hole = i === 4 || i === 5 ? smoothstep(0.55, 0.9, Math.abs(Math.sin(a * 2))) : 0
        return {
            at: at
                .clone()
                .addScaledVector(u, Math.cos(a) * r)
                .addScaledVector(w, Math.sin(a) * r)
                .addScaledVector(normal, radius * lift[i] + 0.03),
            color: tone(color, i === 3 ? 0.75 : 1 - hole * 0.65),
            hold: stuck,
            gloss: 0.4,
        }
    })
}
