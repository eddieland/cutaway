import type { Vector3 } from 'three'
import { Color } from 'three'

import { lerp, smoothstep } from '../../core/rng.ts'
import { brows, fierce, lids } from '../acting.ts'
import type { Hinge } from '../frame.ts'
import { SIDES, kindOf, nth, v3, vary } from '../frame.ts'
import { bead } from '../growths.ts'
import { blend, holdAlong, holdOne, holdTwo, sheet, tone, tube } from '../mesh-buffer.ts'
import type { Kit } from '../parts.ts'
import { curve, segments } from '../parts.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, over } from '../plan.ts'
import type { Pose } from '../pose.ts'
import { arc, hold, rise } from '../pose.ts'

/** On the boil: the lid dances, and steam comes out of both ends. */
function boils(p: Pose, on: number, t: number): void {
    p.flare += on * Math.max(0, Math.sin(t * 31)) * 0.6
    p.puff += on * (0.8 + 0.3 * Math.sin(t * 9))
    p.shiver += on * 0.7
}

const MOVES: Plan['moves'] = {
    /** Off the heat. The lid goes up and down with each breath. */
    nap: {
        lengthS: 3.8,
        beat: 0.5,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const lie = rise(0.16, 0.5, u)
            const slow = Math.sin(t * 1.7)
            p.crouch += lie * 1.02
            p.wide += lie * 0.12
            p.neckP += lie * 0.3
            p.headP += lie * 0.12
            p.headR += lie * side * 0.3
            p.trunk -= lie * 0.16
            lids(p, 0.5 * rise(0, 0.2, u) + lie * 0.7, lie * 0.5)
            p.flare += lie * Math.max(0, slow) * 0.42
            p.puff += lie * slow * 0.9
            p.smile += lie * 0.4
            m.voice(0.08, 'sigh', 0.6)
            m.voice(0.62, 'snore', 0.5)
            m.voice(0.96, 'snore', 0.5)
        },
    },
    /** It has said that it was hot. */
    rush: {
        lengthS: 2,
        beat: 0.56,
        play: (m) => {
            const { pose: p, u, t, big } = m
            const heat = hold(0.03, 0.2, 0.46, 0.54, u)
            const pour = hold(0.5, 0.57, 0.66, 0.84, u)
            boils(p, heat, t)
            p.pitch += pour * 0.55 * big - heat * 0.12
            p.flare += pour * 1.2
            p.hopZ += pour * 0.3 * big
            p.hop += arc(0.46, 0.57, u) * 0.12
            p.trunk += heat * 0.9 - pour * 0.2
            fierce(p, hold(0.03, 0.12, 0.7, 0.9, u))
            p.blush += heat
            m.voice(0.14, 'roar', 0.7)
            m.voice(0.5, 'roar', 1)
            m.thud(0.57, -1, 0.8)
        },
    },
    /** It pulls its head in as far as a pot can, and the lid jumps. After a time it looks, with one eye first. */
    guard: {
        lengthS: 2,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.02, 0.13, 0.86, 1, u)
            const jolt = hold(0.34, 0.38, 0.42, 0.58, u)
            const peep = hold(0.6, 0.66, 0.78, 0.84, u)
            p.tuck += on - peep * 0.3
            p.crouch += on * 0.5
            p.trunk += on
            p.flare += arc(0.02, 0.14, u) * 0.9 + jolt * 0.5 + peep * 0.3
            p.squash += jolt * 0.1
            p.shiver += jolt
            p.gazeX += peep * side * 0.4
            p.gazeOn += peep
            m.voice(0.06, 'yelp', 0.4)
            m.thud(0.15, -1, 0.3)
            m.voice(0.66, 'ask', 0.3)
        },
    },
    /** It takes it up with its trunk, lifts its own lid, and pours. Then it simmers. */
    eat: {
        lengthS: 3.8,
        beat: 0.2,
        play: (m) => {
            const { pose: p, u, t } = m
            const down = hold(0.03, 0.13, 0.26, 0.34, u)
            const pour = hold(0.36, 0.46, 0.6, 0.7, u)
            const simmers = hold(0.7, 0.78, 0.92, 1, u)
            p.bow += down * 0.8
            p.trunk += pour * 1.05 - down * 0.12
            p.puff += down * Math.sin(t * 20) * 0.4
            p.flare += pour * 1.5
            p.headP -= pour * 0.35
            p.neckP -= pour * 0.25
            p.gazeY += pour * 0.4
            p.gazeOn += pour
            boils(p, simmers * 0.5, t)
            p.puff += simmers * 0.6
            p.shiver -= simmers * 0.3
            p.smile += rise(0.62, 0.72, u)
            lids(p, simmers * 0.5, simmers * 0.6)
            p.blush += simmers * 0.7
            m.voice(0.14, 'munch', 0.6)
            m.voice(0.22, 'munch', 0.6)
            m.voice(0.5, 'munch', 0.8)
            m.thud(0.7, -1, 0.2)
            m.voice(0.8, 'happy', 0.7)
        },
    },
    /** The trunk goes up and over, and finds the place under the lid. */
    scratch: {
        lengthS: 2.3,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const on = hold(0.06, 0.24, 0.8, 0.96, u)
            const itch = Math.sin(t * 26) * hold(0.24, 0.3, 0.74, 0.8, u)
            p.trunk += on * 1.05 + itch * 0.14
            p.headP -= on * 0.3
            p.neckP -= on * 0.15
            p.headR += on * side * 0.25 + itch * 0.05
            p.roll += on * side * 0.06
            p.flare += on * 0.35 + Math.max(0, itch) * 0.3
            p.puff += on * 0.4
            lids(p, on * 0.7, on * 0.6)
            p.smile += on * 0.9
            p.smirk += on * side * 0.5
            m.voice(0.5, 'happy', 0.35)
        },
    },
    /** It has a lid, and a lid is a drum. */
    play: {
        lengthS: 3.4,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.04, 0.12, 0.84, 0.95, u)
            const beat = u * 9
            const hit = Math.max(0, Math.sin(beat * Math.PI * 2))
            p.flare += on * hit * 0.8
            p.hop += on * Math.max(0, Math.sin(beat * Math.PI)) * 0.07
            p.roll += on * Math.sin(beat * Math.PI) * 0.13 * side
            p.trunk += on * (0.4 + 0.5 * Math.sin(beat * Math.PI))
            p.headR += on * Math.sin(beat * Math.PI + 0.6) * 0.16
            p.puff += on * hit * 0.7
            p.smile += 1
            p.jaw += on * hit * 0.4
            lids(p, 0, on * 0.4)
            brows(p, on * 0.4, 0)
            m.voice(0.08, 'happy', 0.7)
            m.voice(0.4, 'happy', 0.9)
            m.voice(0.72, 'happy', 1)
            for (let k = 1; k < 8; k++) {
                m.thud(k / 9 + 0.05, -1, 0.2)
            }
        },
    },
}

/** A pot on three feet, with a trunk for a spout, a tail for a handle, and a lid that is never quite shut. */
export const simmer: Plan = {
    build,
    addParts: pot,
    moves: MOVES,
    manner: {
        ...WALK,
        speedM: 0.85,
        turnRadS: 2.7,
        duty: 0.68,
        travel: 0.75,
        lift: 0.42,
        bob: 0.045,
        waddle: 0.09,
        nod: 0.03,
        hips: 1,
        headTurnRad: 0.9,
        bow: { crouch: 0.8, pitch: 0.35, neck: 0.75, head: 0.35 },
        rattle: 0.42,
        scratch: 'foot',
        mien: { smile: 0.1, lidL: 0.06, lidR: 0.06 },
        tuck: { limbs: 0, head: [-0.5, -0.5], small: 0.3, sink: 0, curl: [0, 0], draw: 0.8 },
    },
    figure: {
        wide: 1,
        under: [0, -0.95, 0.3],
        lie: [0, -0.2, -1],
        face: { snout: 0.5, eyes: 1.16, up: 0.08, ears: 0.72, horns: 0.5, jaw: 0.5, grin: 0.8 },
    },
}

/** Pots: how wide and how high. A pot, a pan, an urn, a jar, and one for an egg. */
const POTS: readonly [wide: number, high: number][] = [
    [1, 1],
    [1.3, 0.6],
    [0.8, 1.6],
    [0.92, 1.2],
    [0.74, 1],
]

/** Lids: how high at each part of the way in. */
const LIDS: readonly { high: number; line: readonly [wide: number, up: number][] }[] = [
    // A dome.
    {
        high: 1.5,
        line: [
            [0.98, 0.08],
            [0.82, 0.42],
            [0.55, 0.78],
            [0.25, 0.97],
            [0.001, 1],
        ],
    },
    // A tall one that comes to a point, for things that take all day.
    {
        high: 2.9,
        line: [
            [0.96, 0.05],
            [0.66, 0.2],
            [0.4, 0.46],
            [0.2, 0.86],
            [0.001, 1],
        ],
    },
    // Flat. Something heavy lay on it.
    {
        high: 0.42,
        line: [
            [1.06, 0.3],
            [0.98, 0.62],
            [0.6, 0.7],
            [0.3, 1],
            [0.001, 1],
        ],
    },
    // Knitted, to keep it warm.
    {
        high: 2.6,
        line: [
            [1.08, 0.04],
            [1.1, 0.34],
            [0.92, 0.7],
            [0.5, 0.94],
            [0.001, 1],
        ],
    },
    // A lid on a lid. The first one was too small.
    {
        high: 1.7,
        line: [
            [0.96, 0.18],
            [0.6, 0.46],
            [0.78, 0.5],
            [0.5, 0.86],
            [0.001, 1],
        ],
    },
]

/** Handles: which way each goes, up and to the rear. A tail that comes back, a long one as a pan has, and two ears. */
type Handle = readonly (readonly [up: number, back: number])[]

const HANDLES: readonly { line: Handle; ears: boolean }[] = [
    {
        ears: false,
        line: [
            [0.1, 0.8],
            [0.42, 1.12],
            [0.36, 1.55],
            [-0.12, 1.56],
            [-0.34, 1.24],
            [-0.2, 1.06],
        ],
    },
    {
        ears: false,
        line: [
            [0.2, 0.8],
            [0.36, 1.2],
            [0.62, 1.8],
            [0.94, 2.35],
            [1.12, 2.55],
        ],
    },
    {
        ears: true,
        line: [
            [0.3, 0.72],
            [0.62, 0.98],
            [0.66, 1.42],
            [0.34, 1.5],
            [0.12, 1.28],
            [0.02, 0.9],
        ],
    },
]

/** The pot, for the body and for its lid. */
function potOf(looks: Made['looks'], fat: number): { B: number; tall: number } {
    const { shape } = looks
    const [wide, high] = kindOf(looks, 'pot', POTS)
    return { B: 0.47 * wide * vary(shape.bulk, 0.34) * fat ** 0.7, tall: 0.78 * high * vary(shape.length, 0.44) }
}

function build({ looks, life, b, root, fat, paunch, lean, bigHead, stubby }: Made): Bones {
    const { shape } = looks
    const { baby } = life
    const { clay } = b
    const { B, tall } = potOf(looks, fat)
    const leg = 0.25 * vary(shape.legs, 0.7) * stubby
    const y = leg + B * tall * 0.86
    const R = 0.225 * bigHead
    const pelvis = b.joint('pelvis', root, v3(0, y - B * 0.15, -B * 0.1))
    const spine = b.joint('spine-1', pelvis, v3(0, y, 0))
    const chest = b.joint('chest', spine, v3(0, y + B * 0.1, B * 0.2))
    const n1 = b.joint('neck-1', chest, v3(0, y + B * 0.02, B * 0.84))
    const skull = v3(0, y + B * lerp(0.08, 0.34, shape.neck), B * 0.98 + R * 0.5)
    const head = b.joint('head', n1, v3(0, skull.y - R * 0.45, skull.z - R * 0.35))
    const at = b.joints.map((j) => j.at)
    clay.ball(v3(0, y, 0), B * paunch ** 0.4, B * tall, B * 0.98, { bone: [pelvis, spine] })
    clay.ball(v3(0, y - B * 0.22, 0), B * 0.98 * paunch ** 0.5, B * tall * 0.8, B * 0.95, {
        bone: pelvis,
        region: 'belly',
        k: 0.08,
    })
    clay.cone(v3(0, y + B * 0.1, B * 0.6), at[n1], B * 0.42, R * 0.66, { bone: [chest, n1], k: 0.07 })
    clay.cone(at[n1], v3(0, skull.y - R * 0.3, skull.z - R * 0.2), R * 0.66, R * 0.62, { bone: [n1, head], k: 0.06 })
    const r = 0.062 * lean
    const feet = [
        { name: 'fore-left', side: 1, turn: 0.72, phase: 0 },
        { name: 'fore-right', side: -1, turn: -0.72, phase: 0.36 },
        { name: 'hind-back', side: 1, turn: Math.PI, phase: 0.68 },
    ] as const
    for (const { name, side, turn, phase } of feet) {
        const way = v3(Math.sin(turn), 0, Math.cos(turn))
        const low = y - B * tall * 0.52
        b.limb(
            { name, kind: 'leg', side, front: turn < 1, phase, parent: turn < 1 ? spine : pelvis, style: 'pad' },
            v3(0, low, 0).addScaledVector(way, B * 0.56),
            v3(0, lerp(0.08, low, 0.46), 0).addScaledVector(way, B * 0.98),
            v3(0, 0.07, 0).addScaledVector(way, B * 0.8),
            [r * 1.7, r * 0.95, r * 0.8],
            { wide: r * 1.4, long: r * 1.7, high: r * 0.9, toes: 3, out: 0 },
        )
    }
    // The trunk goes out from under its nose, down, and up again, low enough that its eyes are free, and a little to one side.
    const bent = looks.seed % 2 === 0 ? 1 : -1
    const nose = skull.clone().add(v3(0, -R * 0.12, R * 0.74))
    const long = R * lerp(2.1, 3, shape.snout) * lerp(1, 0.7, baby)
    const spots = [
        [0, 0, 0],
        [0.02, -0.2, 0.22],
        [0.08, -0.26, 0.54],
        [0.18, -0.08, 0.82],
        [0.26, 0.22, 0.96],
    ].map(([x, up, ahead]) => nose.clone().add(v3(x * long * bent, up * long, ahead * long)))
    let parent = head
    const trunk = spots.slice(0, 4).map((p, i) => (parent = b.joint(`trunk-${i}`, parent, p)))
    b.joint('trunk-end', parent, nth(spots, 4))
    // The lid turns about the back of the rim.
    const lid = b.joint('lid', spine, v3(0, y + B * tall * 0.78, -B * 0.68))
    const steam = b.joint('steam', spine, v3(0, y + B * tall * 0.9, 0))
    const whiff = b.joint('whiff', parent, nth(spots, 4))
    const hinges: Hinge[] = [
        { joint: lid, channel: 'flare', from: 0.06, to: 1.6, axis: 'x', by: -1.15 },
        { joint: steam, channel: 'puff', from: 0.18, to: 1.1, axis: 'size', by: 1 },
        { joint: whiff, channel: 'puff', from: 0.25, to: 1.1, axis: 'size', by: 1 },
        ...trunk.map((joint): Hinge => ({ joint, channel: 'trunk', from: -1, to: 1, axis: 'x', by: -1.5 })),
    ]
    return {
        ...NO_SKIRT,
        hinges,
        pelvis,
        spine: [spine],
        chest,
        neck: [n1],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, y, -B * 0.95), dir: v3(0, 0.2, -1) },
        backRay: over(B * 0.4, -B * 0.8, B),
        path: [at[pelvis], at[spine], at[chest], skull],
        torsoM: B,
    }
}

/** The rim, the lid, the soup, the handle, the spout, and the steam. */
function pot(kit: Kit): void {
    const { looks, life, frame, head, painter, b, skin } = kit
    const { paints } = painter
    const { seed } = looks
    const at = b.joints.map((j) => j.at)
    const bone = (name: string): number => b.joints.findIndex((j) => j.name === name)
    const y = nth(at, nth(frame.spine, 0)).y
    const B = frame.torsoM
    const { tall } = potOf(looks, 1)
    const middle = v3(0, y, 0)
    const body = holdOne(nth(frame.spine, 0))
    const R = head.radius
    const enamel = blend(paints.accent, paints.mark, 0.15)
    const inside = blend(paints.dark, paints.mark, 0.2)
    const soup = new Color(['#e59a3c', '#9db84a', '#d8573f', '#e8cf8a', '#8a6bb0'][seed % 5])
    const n = segments(kit, 44, 24)
    const mouthR = B * 0.76
    const rimY = y + B * tall * 0.76

    // A band of enamel, the rim, the wall inside, and what is for supper.
    const wall: [number, number, Color][] = [
        [0.98, 0.58, enamel],
        [1, 0.66, enamel],
        [0.88, 0.74, enamel],
        [0.9, 0.84, tone(enamel, 1.1)],
        [0.84, 0.92, tone(enamel, 1.16)],
        [0.76, 0.88, enamel],
        [0.72, 0.74, inside],
        [0.7, 0.62, inside],
        [0.69, 0.62, soup],
        [0.3, 0.635, tone(soup, 1.1)],
        [0.001, 0.64, tone(soup, 1.15)],
    ]
    sheet(skin, wall.length - 1, n, true, (i, j) => {
        const a = (j / n) * Math.PI * 2
        const [r, up, color] = nth(wall, i)
        const dir = v3(Math.sin(a), 0, Math.cos(a))
        const p = middle
            .clone()
            .addScaledVector(dir, r * B)
            .setY(y + up * B * tall)
        if (i < 2) {
            // The band lies on the pot, however round the pot is. The front is a mirror of the back, because the
            // neck is at the front and the band is not on the neck.
            const out = v3(dir.x, up * tall * 0.95, -Math.abs(dir.z)).normalize()
            p.copy(b.clay.skin(middle, out, B * 2)).addScaledVector(out, i === 0 ? 0.004 : 0.012)
            p.z = dir.z > 0 ? 2 * middle.z - p.z : p.z
        }
        const chipped = Math.sin(a * 5 + seed) * Math.sin(a * 11) > 0.72 - life.old * 0.5 && i > 1 && i < 5
        return { at: p, color: chipped ? paints.dark : color, hold: body, gloss: i > 7 ? 0.8 : 0.45 }
    })

    // The lid, with a knob. It is a little too large, or a little too small, and it leans.
    const lid = holdOne(bone('lid'))
    const size = mouthR * lerp(1.12, 1.3, (seed % 7) / 7)
    const cover = kindOf(looks, 'lid', LIDS)
    const domed = lerp(0.3, 0.52, (seed % 11) / 11) * mouthR * cover.high
    const dome: [number, number][] = [[0.001, -0.02], [0.9, -0.02], [1, 0], ...cover.line]
    const tip = ((seed % 5) - 2) * 0.03
    sheet(skin, dome.length - 1, n, true, (i, j) => {
        const a = (j / n) * Math.PI * 2
        const [r, up] = dome[i]
        const [x, z] = [Math.sin(a) * r * size, Math.cos(a) * r * size]
        const ring = i === 3 || i === 4
        return {
            at: v3(x, rimY + B * tall * 0.13 + up * domed + x * tip, z),
            color: ring ? paints.belly : i < 2 ? inside : tone(enamel, 0.94 + up * 0.16),
            hold: lid,
            gloss: 0.45,
        }
    })
    const top = v3(0, rimY + B * tall * 0.13 + domed, 0)
    bead(kit, top.clone().add(v3(0, B * 0.05, 0)), B * 0.075, paints.dark, lid)
    bead(kit, top.clone().add(v3(0, B * 0.17, 0)), B * 0.13, seed % 3 === 0 ? soup : paints.belly, lid)

    // The tail is a handle, or there are two of them where a cook wants them.
    const { line: bow, ears } = kindOf(looks, 'handle', HANDLES)
    const curl = lerp(0.85, 1.2, (seed % 9) / 9)
    for (const turn of ears ? [Math.PI / 2, -Math.PI / 2] : [Math.PI]) {
        const way = v3(Math.sin(turn), 0, Math.cos(turn))
        tube(
            skin,
            curve(
                bow.map(([up, out]) => v3(0, y + up * B * curl, 0).addScaledVector(way, out * B)),
                segments(kit, 20, 12),
            ),
            segments(kit, 10, 6),
            (t) => {
                const r = B * lerp(0.135, 0.09, t) * (t > 0.9 ? 1.15 : 1)
                return [r, r]
            },
            (t) => ({
                color: blend(paints.base, enamel, smoothstep(0.82, 0.86, t)),
                hold: holdOne(frame.pelvis),
                gloss: 0.3,
            }),
        )
    }

    // The trunk, with rings, and a lip as a spout has.
    const joints = [0, 1, 2, 3].map((i) => bone(`trunk-${i}`))
    const end = nth(at, bone('trunk-end'))
    const line = curve([...joints.map((j) => nth(at, j)), end], segments(kit, 20, 12))
    const start: Vector3 = nth(at, joints[0])
        .clone()
        .add(v3(0, 0, -R * 0.35))
    tube(
        skin,
        [start, ...line],
        segments(kit, 13, 8),
        (t) => {
            const lip = smoothstep(0.88, 1, t) * 0.09
            const r = R * (lerp(0.4, 0.17, smoothstep(0, 0.85, t)) + lip) * (1 + 0.035 * Math.sin(t * 60))
            return [r, r]
        },
        (t, angle) => {
            const pale = smoothstep(0.2, -0.6, Math.sin(angle)) * 0.5
            const c = blend(blend(paints.base, paints.belly, pale), enamel, smoothstep(0.84, 0.88, t))
            return {
                color: t > 0.995 ? inside : tone(c, 0.94 + 0.08 * Math.sin(t * 60)),
                hold: t < 0.08 ? holdTwo(frame.head, joints[0], t / 0.08) : holdAlong(joints, t * 1.15 - 0.05),
                gloss: 0.3,
            }
        },
    )
    // Combed wool for steam. It has no size until something is on the boil.
    const wool = blend(new Color('#f8f4ee'), paints.belly, 0.12)
    const cloud = (from: Vector3, up: Vector3, big: number, stuck: ReturnType<typeof holdOne>): void => {
        for (const [x, t, r] of [
            [0, 0.5, 0.5],
            [0.5, 0.95, 0.62],
            [-0.5, 1.15, 0.7],
            [0.15, 1.6, 0.86],
            [-0.75, 1.95, 0.5],
        ]) {
            bead(
                kit,
                from
                    .clone()
                    .addScaledVector(up, t * big)
                    .add(v3(x * big, 0, 0)),
                r * big,
                wool,
                stuck,
            )
        }
    }
    cloud(v3(0, rimY + domed, B * 0.1), v3(0, 1, 0), B * 0.3, holdOne(bone('steam')))
    cloud(end, v3(0, 0.7, 0.7), R * 0.32, holdOne(bone('whiff')))
    for (const side of SIDES) {
        // Two rivets, where a handle was once.
        const spot = b.clay.skin(middle, v3(side, 0.25, 0.1).normalize(), B * 2)
        bead(kit, spot, B * 0.06, enamel, body)
    }
}
