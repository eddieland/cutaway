import type { Vector3 } from 'three'
import { Color } from 'three'

import { clamp01, lerp, smoothstep } from '../../core/rng.ts'
import { brows, fierce, lids, paw } from '../acting.ts'
import { SIDES, kindOf, nth, v3, vary } from '../frame.ts'
import { bead, chainOf } from '../growths.ts'
import { blend, holdAlong, holdOne, holdTwo, sheet, tone, tube } from '../mesh-buffer.ts'
import type { Kit } from '../parts.ts'
import { curve, segments } from '../parts.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, handed } from '../plan.ts'
import type { Pose } from '../pose.ts'
import { arc, hold, rise } from '../pose.ts'

/** The two front feet go around each other, as fast as they can. This is knitting. */
function knits(p: Pose, on: number, t: number): void {
    const a = t * 17
    paw(p, 1, -0.24 * on, (0.34 + 0.07 * Math.sin(a)) * on, (0.1 + 0.07 * Math.cos(a)) * on)
    paw(p, -1, -0.24 * on, (0.34 - 0.07 * Math.sin(a)) * on, (0.1 - 0.07 * Math.cos(a)) * on)
}

const MOVES: Plan['moves'] = {
    /** It lets itself down, and its knees stay up around it like a tent. */
    nap: {
        lengthS: 3.8,
        beat: 0.5,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const lie = rise(0.16, 0.54, u)
            const slow = Math.sin(t * 1.8)
            p.crouch += lie * 1.03
            p.wide -= lie * 0.1
            p.headP += lie * 0.2
            p.headR += lie * side * 0.24
            lids(p, 0.5 * rise(0, 0.2, u) + lie * 0.7, lie * 0.5)
            p.puff += lie * slow * 0.8
            p.flare += lie * slow * 0.2
            p.smile += lie * 0.4
            p.jaw += arc(0.04, 0.18, u) * 0.6
            m.voice(0.08, 'sigh', 0.5)
            m.voice(0.62, 'snore', 0.35)
            m.voice(0.96, 'snore', 0.35)
        },
    },
    /** High on its toes, two steps, and down with a needle. */
    rush: {
        lengthS: 1.8,
        beat: 0.52,
        play: (m) => {
            const { pose: p, u, big } = m
            const up = hold(0.04, 0.24, 0.42, 0.5, u)
            const go = rise(0.3, 0.5, u) - rise(0.62, 0.94, u)
            const down = hold(0.48, 0.53, 0.6, 0.76, u)
            p.crouch += down * 0.3 - up * 0.2
            p.hopZ += go * 0.45 * big
            p.headP += down * 0.5 - up * 0.3
            p.pitch += down * 0.18
            paw(p, m.side, 0, up * 0.5, up * 0.3 + down * 0.3)
            fierce(p, hold(0.02, 0.1, 0.7, 0.9, u))
            m.voice(0.12, 'roar', 0.5)
            m.thud(0.53, -1, 0.5)
        },
    },
    /** It has dropped a stitch. It looks for it, with its whole face, and so do you. Then there is a foot. */
    trick: {
        lengthS: 2.1,
        beat: 0.64,
        play: (m) => {
            const { pose: p, u, side, big } = m
            const oh = hold(0.04, 0.1, 0.18, 0.26, u)
            const looks = hold(0.16, 0.26, 0.5, 0.58, u)
            const pokes = hold(0.56, 0.63, 0.7, 0.84, u)
            p.jaw += oh * 0.7
            brows(p, oh * 0.8 + pokes * 0.6, -oh * 0.5)
            p.crouch += looks * 0.6
            p.headP += looks * 0.4
            p.headR += looks * side * 0.35
            p.gazeY -= looks * 0.5
            p.gazeX -= pokes * side * 0.6
            p.gazeOn += looks + pokes
            paw(p, -side as 1 | -1, looks * 0.1, looks * 0.12, looks * 0.24)
            paw(p, side, -pokes * 0.24, pokes * 0.48, pokes * 0.62 * big)
            p.shiftZ += pokes * 0.1
            p.smirk += pokes * side * 0.7
            p.smile += pokes
            m.voice(0.06, 'yelp', 0.4)
            m.voice(0.3, 'ask', 0.4)
            m.voice(0.62, 'happy', 0.8)
        },
    },
    /** All six legs give up at the same time, each in its own direction. */
    fall: {
        lengthS: 2.7,
        beat: 0.42,
        staysS: 5,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const sway = hold(0.02, 0.12, 0.26, 0.36, u)
            const down = rise(0.28, 0.42, u) ** 2
            p.roll += sway * Math.sin(t * 9) * 0.18 * side
            p.crouch += down * 1.04
            p.wide += down * 0.22
            p.squash += hold(0.4, 0.44, 0.48, 0.6, u) * 0.16
            p.headR += down * side * 0.5
            p.headP += down * 0.15
            const kick = arc(0.6, 0.68, u) + arc(0.7, 0.76, u) * 0.6
            paw(p, side, 0, kick * 0.3, 0)
            lids(p, 0.3 + down * 0.8, down * 0.4)
            brows(p, 0.4, -0.8)
            p.jaw += 0.15 + down * 0.2
            p.tongue += down
            p.puff += down * Math.sin(t * 2.4) * 0.5
            m.voice(0.08, 'ask', 0.4)
            m.voice(0.3, 'yelp', 0.6)
            m.voice(0.62, 'sigh', 0.6)
            m.thud(0.42, -1, 0.7)
        },
    },
    /** It knits a scarf, in case it won. It did, and shows you the scarf. */
    win: {
        lengthS: 3,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const works = hold(0.03, 0.1, 0.32, 0.4, u)
            const flag = hold(0.42, 0.5, 0.88, 0.98, u)
            knits(p, works, t)
            p.trunk += rise(0.05, 0.4, u) - rise(0.9, 0.98, u)
            p.gazeY -= works * 0.3
            p.gazeOn += works
            p.crouch -= flag * 0.34
            paw(p, side, flag * Math.sin(t * 7) * 0.12, flag * 0.8, flag * 0.24)
            p.headP -= flag * 0.25
            p.roll += flag * Math.sin(t * 7) * 0.05
            p.smile += 0.5 + flag
            p.jaw += flag * 0.7
            lids(p, 0, flag * 0.6)
            brows(p, flag * 0.7, 0)
            p.blush += flag * 0.5
            m.voice(0.14, 'ask', 0.3)
            m.voice(0.48, 'happy', 1.1)
            m.voice(0.7, 'happy', 0.8)
        },
    },
    /** All of its legs at once, in front of it and over each other. It will take a while to sort this out. */
    guard: {
        lengthS: 1.9,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.02, 0.12, 0.76, 0.9, u)
            const jolt = hold(0.36, 0.4, 0.44, 0.58, u)
            const sorts = hold(0.78, 0.84, 0.92, 1, u)
            p.crouch += on * 0.3
            paw(p, 1, -on * 0.52, on * 0.4, on * 0.14)
            paw(p, -1, -on * 0.52, on * 0.32, on * 0.22)
            p.wide -= on * 0.24
            p.shiver += jolt
            p.squash += jolt * 0.12
            lids(p, on * 0.5 + jolt * 0.4, on * 0.3)
            p.gazeY -= sorts * 0.35
            p.gazeOn += sorts
            p.headR += sorts * side * 0.3
            m.voice(0.08, 'yelp', 0.3)
            m.voice(0.8, 'ask', 0.4)
        },
    },
    /** One long thread. It winds it in, and it is a little rounder than before. */
    eat: {
        lengthS: 3.4,
        beat: 0.26,
        play: (m) => {
            const { pose: p, u, t } = m
            const down = hold(0.05, 0.18, 0.3, 0.42, u)
            const winds = hold(0.3, 0.4, 0.74, 0.82, u)
            p.bow += down
            p.jaw += down * (0.25 + 0.2 * Math.sin(t * 20)) + winds * 0.08
            knits(p, winds, t)
            p.headR += winds * Math.sin(t * 8.5) * 0.16
            p.puff += winds * 0.8 + arc(0.78, 0.96, u) * 0.6
            p.gazeY -= winds * 0.3
            p.gazeOn += winds
            const glad = rise(0.8, 0.88, u)
            p.smile += glad
            lids(p, winds * 0.2, glad * 0.6)
            p.blush += glad * 0.5
            m.voice(0.2, 'munch', 0.5)
            m.voice(0.42, 'munch', 0.4)
            m.voice(0.54, 'munch', 0.4)
            m.voice(0.66, 'munch', 0.4)
            m.voice(0.86, 'happy', 0.6)
        },
    },
    /** It knits, looks at what it made, and is very pleased with it. Then it winds it in again. */
    play: {
        lengthS: 3.6,
        beat: 0.7,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const works = hold(0.04, 0.12, 0.56, 0.64, u)
            const shows = hold(0.64, 0.7, 0.88, 0.97, u)
            knits(p, works, t)
            p.trunk += rise(0.06, 0.62, u) - rise(0.9, 0.98, u)
            p.headP += works * 0.12
            p.gazeY -= works * 0.35
            p.gazeOn += works
            p.tongue += works * 0.5
            p.headR += works * Math.sin(t * 5) * 0.08
            paw(p, side, shows * 0.1, shows * 0.62, shows * 0.34)
            p.crouch -= shows * 0.3
            p.smile += 0.4 + shows
            p.jaw += shows * 0.4
            brows(p, shows * 0.8, 0)
            m.voice(0.14, 'ask', 0.4)
            m.voice(0.4, 'ask', 0.3)
            m.voice(0.68, 'happy', 1)
        },
    },
}

/** A ball of wool on six long legs, each in a sock of its own. Everything has a place, and it knows which. */
export const spindle: Plan = {
    build,
    addParts: wool,
    moves: MOVES,
    manner: {
        ...WALK,
        speedM: 0.95,
        turnRadS: 2.8,
        duty: 0.6,
        travel: 0.5,
        lift: 0.26,
        bob: 0.022,
        waddle: 0.035,
        nod: 0.03,
        hips: 1,
        headTurnRad: 0.5,
        bow: { crouch: 0.95, pitch: 0.4, neck: 0, head: 0.5 },
        scratch: 'foot',
        mien: { angle: -0.2, browL: 0.3, browR: 0.3, smile: 0.25, lidL: -0.12, lidR: -0.12, pupil: 0.2 },
    },
    figure: {
        wide: 1,
        under: [0, -0.95, 0.3],
        lie: [0, -0.6, -0.8],
        frontFirst: true,
        face: { snout: 0.42, eyes: 1.34, up: 0.05, horns: 0.6, ears: 0.6, jaw: 0.5, grin: 0.8 },
    },
}

const PAIRS = ['fore', 'mid', 'hind'] as const

/** How the wool is wound, and how it stands on its wires. */
interface Skein {
    size: readonly [wide: number, high: number, deep: number]
    legs: number
    out: number
}

const SKEINS: readonly Skein[] = [
    { size: [1, 0.96, 0.97], legs: 1, out: 1 },
    // Wide, as it was in the shop. It goes low, like a crab.
    { size: [1.34, 0.8, 0.9], legs: 0.66, out: 1.3 },
    // Wound on a bobbin, on its toes.
    { size: [0.82, 1.5, 0.84], legs: 1.1, out: 0.8 },
    // A small one on very long wires. It sees over things.
    { size: [0.68, 0.68, 0.68], legs: 1.6, out: 1.1 },
]

function build({ looks, life, b, root, fat, stubby }: Made): Bones {
    const { shape } = looks
    const { baby, old } = life
    const { clay } = b
    const R = 0.41 * vary(shape.bulk, 0.36) * vary(shape.head, 0.16) * fat ** 0.7 * (1 + baby * 0.2)
    const { size, legs, out: far } = kindOf(looks, 'skein', SKEINS)
    const [wide, tall, deep] = size
    const high = 0.66 * legs * vary(shape.legs, 0.4) * stubby * (1 - old * 0.08)
    const y = high + R * 0.35 * tall
    const pelvis = b.joint('pelvis', root, v3(0, y - R * 0.25, -R * 0.08))
    const spine = b.joint('spine-1', pelvis, v3(0, y - R * 0.1, -R * 0.04))
    const chest = b.joint('chest', spine, v3(0, y, 0))
    const skull = v3(0, y, 0)
    const head = b.joint('head', chest, skull)
    const at = b.joints.map((j) => j.at)
    clay.ball(skull, R * wide, R * tall, R * deep, { bone: head })
    const r = 0.026
    const out = 0.62 * far * vary(shape.length, 0.4) * lerp(1, 0.72, baby)
    for (const side of SIDES) {
        for (const [i, pair] of PAIRS.entries()) {
            const turn = [0.98, 1.72, 2.5][i]
            const way = v3(Math.sin(turn) * side, 0, Math.cos(turn))
            const knee = v3(0, y + R * lerp(0.8, 1.3, shape.legs), 0).addScaledVector(way, R * 0.74 + out * 0.6)
            b.limb(
                {
                    name: `${pair}-${handed(side)}`,
                    kind: 'leg',
                    side,
                    front: pair === 'fore',
                    // Three stand while three go.
                    phase: ((i % 2 === 0 ? 0 : 0.5) + (side > 0 ? 0 : 0.5) + i * 0.03) % 1,
                    parent: chest,
                    style: 'hoof',
                    drawn: true,
                },
                v3(0, y - R * 0.18, 0).addScaledVector(way, R * 0.8),
                knee,
                v3(0, 0.05, 0).addScaledVector(way, R * 0.8 + out),
                [r, r, r],
                { wide: r, long: r, high: r, toes: 0 },
            )
        }
    }
    // The end of the thread. It has never found where this one starts.
    const from = v3(0, y - R * 0.3, -R * 0.94)
    const thread = chainOf(b, 'skirt-0', head, [
        from,
        from.clone().add(v3(0.03, -y * 0.3, -R * 0.4)),
        from.clone().add(v3(-0.03, -y * 0.55, -R * 0.62)),
        from.clone().add(v3(0.05, -from.y + 0.05, -R * 0.8)),
    ])
    // Its work, before it. It has no size until there is some.
    const work = b.joint('work', head, v3(0, y - R * 0.62, R * 1.02))
    return {
        ...NO_SKIRT,
        skirts: [thread],
        hinges: [{ joint: work, channel: 'trunk', from: 0.04, to: 1, axis: 'size', by: 1 }],
        pelvis,
        spine: [spine],
        chest,
        neck: [],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, y - R * 0.2, -R * 0.9), dir: v3(0, 0, -1) },
        backRay: (t, across) => ({
            from: v3(across * R * 0.8, y + Math.cos(lerp(0.2, 2, t)) * 2, -Math.sin(lerp(0.2, 2, t)) * 2),
            dir: v3(-across * 0.1, -Math.cos(lerp(0.2, 2, t)), Math.sin(lerp(0.2, 2, t))),
        }),
        path: [at[pelvis], at[chest], v3(0, y + R * 0.6, 0)],
        torsoM: R * 0.8,
    }
}

/** A stick of wood in the wool, from the middle of it out. Returns the end of it. */
function needle(kit: Kit, dir: Vector3, foot: Vector3, long: number, thick = 0.045): Vector3 {
    const { head, skin, painter, frame } = kit
    const R = head.radius
    const wood = blend(painter.paints.horn, new Color('#c98f52'), 0.4)
    const tip = foot.clone().addScaledVector(dir, long)
    tube(
        skin,
        [foot, foot.clone().lerp(tip, 0.5), tip],
        segments(kit, 7, 5),
        () => [R * thick, R * thick],
        (t) => ({ color: tone(wood, lerp(0.8, 1.08, t)), hold: holdOne(frame.head), gloss: 0.4 }),
    )
    return tip
}

const longOf = ({ head, looks, life }: Kit): number =>
    head.radius * lerp(1.9, 2.5, looks.shape.neck) * lerp(1, 0.62, life.baby)

/** Two needles through the top of it. */
function twoNeedles(kit: Kit, cross = 0.62): Vector3[] {
    const { head, painter, frame } = kit
    const { center, radius: R } = head
    return SIDES.map((side) => {
        const dir = v3(side * cross, 0.8, -0.16 - side * 0.12).normalize()
        const foot = center
            .clone()
            .addScaledVector(dir, -R * 0.2)
            .add(v3(-side * R * 0.18, R * 0.2, -R * 0.16))
        const tip = needle(kit, dir, foot, longOf(kit))
        bead(kit, tip, R * 0.13, side > 0 ? painter.paints.accent : painter.paints.mark, holdOne(frame.head))
        return tip
    })
}

/** What can be in the wool. */
const WORK: readonly ((kit: Kit) => void)[] = [
    (kit) => void twoNeedles(kit),
    // Two needles, and between them the start of something. It has been the start for years.
    (kit) => {
        const { head, skin, painter, frame, looks } = kit
        const { paints } = painter
        const { center, radius: R } = head
        const [left, right] = twoNeedles(kit, 0.5).map((tip) => tip.clone().lerp(center, 0.12))
        const [rows, cols] = [segments(kit, 14, 8), segments(kit, 14, 8)]
        sheet(skin, rows, cols * 2, true, (i, j) => {
            const back = j >= cols
            const u = back ? 2 - j / cols : j / cols
            const t = i / rows
            const low = left.clone().lerp(center, 0.5).lerp(right.clone().lerp(center, 0.5), u)
            const p = left
                .clone()
                .lerp(right, u)
                .lerp(low, t)
                .add(v3(0, -Math.sin(u * Math.PI) * R * 0.16, (back ? -0.03 : 0.03) * R))
            const row = Math.floor(t * 6 + looks.seed) % 3
            const knit = 0.9 + 0.12 * Math.sin(u * 50) * Math.sin(t * 40)
            return {
                at: p,
                color: tone([paints.accent, paints.belly, paints.mark][row], knit),
                hold: holdOne(frame.head),
            }
        })
    },
    // One hook, as large as a walking stick.
    (kit) => {
        const { head, skin, painter, frame, looks } = kit
        const { center, radius: R } = head
        const side = looks.seed % 2 === 0 ? 1 : -1
        const top = longOf(kit) * 1.25
        const spots = [
            [0, 0.2],
            [0.18, 0.6],
            [0.36, 0.86],
            [0.42, 1.02],
            [0.24, 1.12],
            [0.06, 1.02],
            [0.08, 0.92],
        ].map(([x, y]) => center.clone().add(v3(side * x * top, y * top, -R * 0.2)))
        const wood = blend(painter.paints.accent, new Color('#c98f52'), 0.25)
        tube(
            skin,
            curve(spots, segments(kit, 26, 14)),
            segments(kit, 9, 6),
            () => [R * 0.085, R * 0.085],
            (t) => ({ color: tone(wood, lerp(0.8, 1.1, t)), hold: holdOne(frame.head), gloss: 0.5 }),
        )
    },
    // Pins. Somebody needed a place for them.
    (kit) => {
        const { head, painter, frame, life } = kit
        const { paints } = painter
        const { center, radius: R } = head
        const heads = [paints.accent, paints.mark, paints.belly, new Color('#e8b04a')]
        const count = 9
        for (let k = 0; k < count; k++) {
            const a = k * 2.4
            const out = 0.95 * Math.sqrt((k + 0.4) / count)
            const dir = v3(Math.sin(a) * out, 1, Math.cos(a) * out * 0.8 - 0.35).normalize()
            const long = R * (1.45 + 0.28 * Math.sin(k * 5)) * lerp(1, 0.88, life.baby)
            bead(kit, needle(kit, dir, center, long, 0.026), R * 0.115, nth(heads, k % 4), holdOne(frame.head))
        }
    },
]

/** The wool, the needles, the legs, and six socks that do not match. It would like them to match. */
function wool(kit: Kit): void {
    const { looks, frame, head, painter, rng, b, skin } = kit
    const { paints } = painter
    const { seed } = looks
    const { center, radius: R } = head
    const at = b.joints.map((j) => j.at)
    const own = holdOne(frame.head)
    const yarn = (k: number): Color =>
        looks.pattern === 'stripes' && k % 3 === 0
            ? paints.mark
            : tone(
                  blend(paints.base, looks.pattern === 'dapple' ? paints.mark : paints.belly, (k % 4) * 0.12),
                  0.9 + (k % 5) * 0.05,
              )

    // Wound around and around, each loop on its own tilt. The face stays free.
    const loops = segments(kit, 22, 12)
    const steps = segments(kit, 34, 18)
    for (let k = 0; k < loops; k++) {
        const pole = v3(Math.sin(k * 2.4) * 0.9, Math.cos(k * 1.3) * 0.8, Math.sin(k * 0.9 + 1) * 0.7).normalize()
        const u = v3(0.3, 0.2, 1).cross(pole).normalize()
        const w = pole.clone().cross(u)
        const high = rng.range(-0.5, 0.5)
        const wide = Math.sqrt(1 - high * high)
        const thick = R * rng.range(0.095, 0.13)
        const run: Vector3[][] = [[]]
        for (let i = 0; i <= steps; i++) {
            const a = (i / steps) * Math.PI * 2
            const n = pole
                .clone()
                .multiplyScalar(high)
                .addScaledVector(u, Math.cos(a) * wide)
                .addScaledVector(w, Math.sin(a) * wide)
            const bare = n.z > 0 && Math.hypot(n.x / 0.84, (n.y + 0.06) / 0.72) < 1
            if (bare) {
                run.push([])
            } else {
                nth(run, run.length - 1).push(b.clay.skin(center, n, R * 2).addScaledVector(n, thick * 0.35))
            }
        }
        const color = yarn(k)
        for (const part of run) {
            if (part.length < 3) {
                continue
            }
            tube(
                skin,
                part,
                segments(kit, 5, 4),
                (t) => {
                    const end = smoothstep(0, 0.06, t) * smoothstep(1, 0.94, t)
                    return [thick * (0.3 + 0.7 * end), thick * (0.3 + 0.7 * end)]
                },
                (t, angle) => ({ color: tone(color, 0.9 + 0.13 * Math.sin(angle * 2 + t * 90)), hold: own }),
            )
        }
    }

    // What somebody left in it when they went to put the kettle on.
    kindOf(looks, 'needles', WORK)(kit)

    // What it knits. Each piece starts well, and then it finds another color.
    const work = b.joints.findIndex((j) => j.name === 'work')
    const hung = nth(at, work)
    const [down, wide] = [segments(kit, 16, 9), segments(kit, 12, 7)]
    sheet(skin, down, wide * 2, true, (i, j) => {
        const back = j >= wide
        const x = (back ? 2 - j / wide : j / wide) * 2 - 1
        const t = i / down
        const row = Math.floor(t * 5 + (seed % 3)) % 3
        const ply = 0.9 + 0.13 * Math.sin(x * 24) * Math.sin(t * 44)
        return {
            at: hung
                .clone()
                .add(
                    v3(
                        x * R * lerp(0.36, 0.44, t) + Math.sin(t * 5) * R * 0.05,
                        -t * R * 0.95,
                        Math.sin(t * 4 + x) * R * 0.05 + (back ? -0.02 : 0.02),
                    ),
                ),
            color: tone([paints.accent, paints.belly, paints.mark][row], ply),
            hold: holdOne(work),
        }
    })

    // The loose end.
    const [chain] = frame.skirts
    const path = chain.map((j) => nth(at, j))
    const last = nth(path, path.length - 1)
    tube(
        skin,
        curve([...path, last.clone().add(v3(-0.05, last.y * -0.62 + 0.02, -R * 0.35))], segments(kit, 18, 10)),
        5,
        () => [R * 0.055, R * 0.055],
        (t, angle) => ({
            color: tone(paints.base, 0.86 + 0.14 * Math.sin(angle * 2 + t * 50)),
            hold: holdAlong(chain, t),
        }),
    )

    // Legs of twisted wire, and the socks.
    const wire = blend(paints.dark, paints.mark, 0.3)
    const wools = [paints.accent, paints.mark, paints.belly, paints.base, new Color('#e8b04a'), new Color('#5a8fb0')]
    for (const [i, limb] of b.limbs.entries()) {
        const { hip, knee, ankle, upper, lower, foot } = limb
        const inside = hip.clone().lerp(center, 0.4)
        const leg = [
            ...curve([inside, hip], 3),
            ...curve([hip.clone().lerp(knee, 0.12), knee, knee.clone().lerp(ankle, 0.1)], 8),
            ankle,
        ]
        const whole = inside.distanceTo(hip) + limb.hip.distanceTo(knee)
        const bend = whole / (whole + knee.distanceTo(ankle))
        const joints = leg.map((p) => p.distanceTo(ankle) < knee.distanceTo(ankle) * 0.97)
        tube(
            skin,
            leg,
            segments(kit, 6, 5),
            (t) => {
                const knot = 1 + 0.5 * smoothstep(0.07, 0, Math.abs(t - bend))
                return [0.021 * knot, 0.021 * knot]
            },
            (t) => ({
                color: tone(wire, 0.92 + 0.14 * Math.sin(t * 60)),
                hold: holdTwo(upper, lower, joints[Math.min(leg.length - 1, Math.round(t * (leg.length - 1)))] ? 1 : 0),
            }),
        )
        // Every sock is another sock.
        const main = wools[(seed + i * 5) % wools.length]
        const trim = wools[(seed + i * 5 + 2 + (i % 2)) % wools.length]
        const kind = (seed + i) % 4
        const up = [0.34, 0.5, 0.26, 0.42][(seed + i * 3) % 4]
        const top = ankle.clone().lerp(knee, up)
        const ahead = v3(ankle.x, 0, ankle.z)
            .normalize()
            .lerp(v3(0, 0, 1), 0.55)
            .normalize()
        const heel = ankle.clone().add(v3(0, -0.012, 0))
        const toe = heel.clone().addScaledVector(ahead, 0.13).setY(0.045)
        const sock = curve([top, ankle.clone().lerp(knee, 0.12), heel, toe], segments(kit, 15, 9))
        tube(
            skin,
            sock,
            segments(kit, 9, 6),
            (t) => {
                const cuff = smoothstep(0.12, 0.06, t)
                const end = Math.sqrt(Math.max(0.05, 1 - smoothstep(0.88, 1.01, t) ** 2))
                const r = (lerp(0.046, 0.06, smoothstep(0.5, 0.8, t)) + cuff * 0.016) * end
                return [r, r]
            },
            (t, angle) => {
                const ring = Math.sin(t * 34) > 0 ? 1 : 0
                const mark = [
                    ring,
                    t > 0.84 || t < 0.12 ? 1 : 0,
                    Math.sin(t * 30) * Math.cos(angle * 3) > 0.3 ? 1 : 0,
                    smoothstep(0.4, 0.6, t),
                ][kind]
                return {
                    color: tone(blend(main, trim, clamp01(mark)), 0.88 + 0.13 * Math.cos(angle * 5)),
                    hold: holdTwo(lower, foot, smoothstep(0.5, 0.75, t)),
                }
            },
        )
    }
}
