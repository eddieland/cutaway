import type { Vector3 } from 'three'
import { Color } from 'three'

import { clamp01, lerp, smoothstep } from '../../core/rng.ts'
import { both, brows, fierce, lids } from '../acting.ts'
import type { WingPlan } from '../frame.ts'
import { SIDES, kindOf, nth, v3, vary } from '../frame.ts'
import { bead, chainOf, feeler, stalk } from '../growths.ts'
import { blend, holdTwo, sheet, tone } from '../mesh-buffer.ts'
import type { Kit } from '../parts.ts'
import { segments } from '../parts.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, handed } from '../plan.ts'
import { arc, hold, rise } from '../pose.ts'

const MOVES: Plan['moves'] = {
    /** On its back, with its wings flat on the ground, as in a glass case. But it snores. */
    fall: {
        lengthS: 2.7,
        beat: 0.42,
        staysS: 5,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const sway = hold(0.02, 0.12, 0.26, 0.36, u)
            const down = rise(0.26, 0.42, u) ** 2
            const lies = rise(0.4, 0.46, u)
            p.roll += sway * Math.sin(t * 9) * 0.18 * side
            p.flap += sway * 0.8
            p.tipPitch -= down * 1.46 - arc(0.42, 0.54, u) * 0.12
            p.hop += arc(0.42, 0.54, u) * 0.05
            p.squash += hold(0.4, 0.44, 0.48, 0.6, u) * 0.14
            // One foot gives a last kick.
            const kick = arc(0.6, 0.68, u) + arc(0.7, 0.76, u) * 0.6
            p.hindLz += lies * 0.2 + (side > 0 ? kick * 0.5 : 0)
            p.hindRz += lies * 0.2 + (side > 0 ? 0 : kick * 0.5)
            p.headR += lies * side * 0.3
            lids(p, 0.3 + lies * 0.8, lies * 0.4)
            brows(p, 0.4, -0.8)
            p.jaw += 0.15 + lies * (0.15 + Math.max(0, Math.sin(t * 2.4)) * 0.15)
            p.tongue += lies
            p.puff += lies * Math.sin(t * 2.4) * 0.5
            m.voice(0.08, 'ask', 0.4)
            m.voice(0.3, 'yelp', 0.6)
            m.voice(0.62, 'sigh', 0.6)
            m.thud(0.42, -1, 0.5)
        },
    },
    /** It pulls its wings round itself like a blanket that is too short. */
    nap: {
        lengthS: 3.6,
        beat: 0.5,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const lie = rise(0.2, 0.5, u)
            const slow = Math.sin(t * 1.9)
            p.sit += lie
            both(p, 0, -lie * 0.25, lie * 1.5)
            p.headP += lie * 0.42
            p.headR += lie * side * 0.25
            lids(p, 0.5 * rise(0.02, 0.2, u) + lie * 0.7, lie * 0.6)
            p.jaw += arc(0.06, 0.2, u) * 0.8 + lie * Math.max(0, slow) * 0.12
            p.puff += lie * slow * 0.7
            p.smile += lie * 0.5
            m.voice(0.1, 'sigh', 0.5)
            m.voice(0.6, 'snore', 0.4)
            m.voice(0.95, 'snore', 0.4)
        },
    },
    /** Straight at it, and into it. It says sorry, and does it again. */
    rush: {
        lengthS: 2.2,
        beat: 0.36,
        play: (m) => {
            const { pose: p, u, big } = m
            const up = hold(0.02, 0.16, 0.78, 0.92, u)
            const one = arc(0.18, 0.5, u)
            const two = arc(0.54, 0.8, u)
            p.flap += up * 1.2
            p.hop += up * 0.34 + (one + two) * 0.06
            p.hopZ += (one * 0.95 + two * 0.85) * big
            p.pitch += (one + two) * 0.4 - arc(0.36, 0.52, u) * 0.8
            const hit = hold(0.33, 0.35, 0.37, 0.46, u) + hold(0.65, 0.67, 0.69, 0.78, u)
            p.squash += hit * 0.18
            fierce(p, hold(0.04, 0.14, 0.32, 0.36, u))
            // Sorry.
            brows(p, arc(0.4, 0.56, u) * 0.9, -arc(0.4, 0.56, u))
            m.voice(0.08, 'roar', 0.5)
            m.thud(0.35, -1, 0.5)
            m.voice(0.44, 'ask', 0.6)
            m.thud(0.67, -1, 0.5)
            m.voice(0.86, 'grumble', 0.4)
        },
    },
    /** The wings shut in front of it. If it cannot see you, you are gone. */
    guard: {
        lengthS: 1.8,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u } = m
            const on = hold(0.02, 0.12, 0.8, 1, u)
            const jolt = hold(0.36, 0.4, 0.44, 0.6, u)
            const peep = hold(0.62, 0.67, 0.74, 0.8, u)
            both(p, 0, on * 0.1, on * 1.8 - peep * 0.7)
            p.crouch += on * 0.5
            p.headP += on * 0.3
            p.shiftZ -= jolt * 0.07
            p.shiver += jolt
            lids(p, on * 0.8 - peep * 1.1, on * 0.3)
            m.voice(0.08, 'yelp', 0.3)
        },
    },
    /** Round and round a lamp that only it can see. */
    play: {
        lengthS: 3.6,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side } = m
            const up = hold(0.06, 0.2, 0.8, 0.92, u)
            const around = rise(0.1, 0.86, u)
            const a = around * Math.PI * 4 * side
            p.flap += up * 1.1
            p.hop += up * (0.3 + Math.sin(a * 1.5) * 0.08)
            p.hopX += Math.sin(a) * 0.36 * up
            p.hopZ += (Math.cos(a) - 1) * 0.36 * up
            p.spin += around >= 1 ? 0 : a
            p.roll -= side * up * 0.24
            p.headP -= up * 0.3
            p.smile += 1
            p.jaw += up * 0.4
            p.pupil += up * 0.4
            lids(p, -0.4 * up, 0)
            m.voice(0.08, 'ask', 0.6)
            m.voice(0.3, 'happy', 0.8)
            m.voice(0.62, 'happy', 1)
            m.thud(0.92, -1, 0.3)
        },
    },
    /** It tastes with its feet first. Then it falls in. */
    eat: {
        lengthS: 3.2,
        beat: 0.36,
        play: (m) => {
            const { pose: p, u, t } = m
            const taps = hold(0.06, 0.1, 0.22, 0.28, u)
            p.hindLz += Math.max(0, Math.sin(t * 14)) * taps * 0.6
            p.hindRz += Math.max(0, -Math.sin(t * 14)) * taps * 0.6
            const down = hold(0.26, 0.36, 0.66, 0.76, u)
            const bites = hold(0.36, 0.4, 0.6, 0.66, u) * Math.max(0, Math.sin(t * 19))
            p.bow += down
            p.jaw += bites * 0.6
            both(p, 0, down * 0.7, -down * 0.2)
            p.flap += hold(0.38, 0.42, 0.5, 0.58, u) * 0.4 + arc(0.86, 1, u) * 0.6
            const glad = rise(0.76, 0.86, u)
            p.smile += glad
            p.tongue += arc(0.78, 0.96, u) * 0.9
            lids(p, 0, glad * 0.7)
            p.blush += glad * 0.6
            m.voice(0.1, 'ask', 0.4)
            m.voice(0.4, 'munch', 0.6)
            m.voice(0.5, 'munch', 0.6)
            m.voice(0.6, 'munch', 0.6)
            m.voice(0.86, 'happy', 0.7)
        },
    },
}

/** Small and round, with four crumpled wings of cloth. It loves the lamp, and the lamp is always further than it looks. */
export const flutter: Plan = {
    build,
    addParts: wings,
    moves: MOVES,
    manner: {
        ...WALK,
        gait: 'flit',
        airborne: true,
        upright: true,
        speedM: 1.05,
        turnRadS: 3.4,
        travel: 0.6,
        bob: 0.04,
        waddle: 0.12,
        nod: 0.02,
        hips: 0.7,
        headTurnRad: 0.9,
        bow: { crouch: 0.9, pitch: 0.7, neck: 0.5, head: 0.5 },
        sitFeet: 0.9,
        scratch: 'hand',
        // It looks a little up, in case somebody lights something.
        mien: { headP: -0.06, browL: 0.25, browR: 0.25, angle: -0.35, pupil: 0.18, lidL: -0.08, lidR: -0.08 },
    },
    figure: {
        wide: 1.04,
        under: [0, -0.3, 0.95],
        lie: [0, -1, -0.12],
        frontFirst: true,
        face: { snout: 0.5, eyes: 1.18, up: 0.04, apart: 0.05, horns: 0.6, ears: 0.6, jaw: 0.5 },
    },
}

function build({ looks, life, b, root, fat, paunch, lean, stubby, bigHead }: Made): Bones {
    const { shape } = looks
    const { baby } = life
    const { clay } = b
    const R = 0.27 * bigHead
    const B = 0.31 * vary(shape.bulk, 0.44) * fat
    const leg = 0.13 * vary(shape.legs, 0.8) * stubby
    const y = leg + B * 0.95
    const pelvis = b.joint('pelvis', root, v3(0, y - B * 0.3, -0.02))
    const spine = b.joint('spine-1', pelvis, v3(0, y, -0.02))
    const chest = b.joint('chest', spine, v3(0, y + B * 0.45, -0.02))
    const skull = v3(0, y + B * 0.6 + R * 0.62 + 0.05 * shape.neck, 0.03)
    const n1 = b.joint('neck-1', chest, v3(0, y + B * 0.8, -0.01))
    const head = b.joint('head', n1, v3(0, skull.y - R * 0.55, skull.z - R * 0.1))
    const at = b.joints.map((j) => j.at)
    clay.ball(v3(0, y, 0), B * 1.06, B * 0.96, B * 0.98, { bone: [pelvis, spine] })
    clay.ball(v3(0, y - B * 0.1, B * 0.2), B * 0.86 * paunch, B * 0.86, B * 0.84 * paunch, {
        bone: spine,
        region: 'belly',
        k: 0.08,
    })
    clay.cone(at[chest], v3(0, skull.y - R * 0.4, skull.z), B * 0.66, R * 0.62, { bone: [chest, n1], k: 0.08 })
    const r = 0.052 * lean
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
            v3(B * 0.42 * side, y - B * 0.62, 0.02),
            v3(B * 0.46 * side, leg * 0.6 + 0.03, 0.07),
            v3(B * 0.44 * side, 0.05, 0.03),
            [r * 1.3, r, r * 0.95],
            { wide: r * 1.45, long: r * 2, high: r, toes: 3, out: 0.35 },
        )
    }
    // Four wings with air between the upper and the lower ones.
    const grown = lerp(1, 0.62, baby)
    const plans: WingPlan[] = []
    for (const side of SIDES) {
        for (const low of [false, true]) {
            const from = v3(side * B * 0.42, y + B * (low ? 0.12 : 0.52), -B * 0.72)
            const { along, long } = wingLine(looks, side, low, grown)
            const hung = b.joint(`wing-${handed(side)}-${low ? 'low' : 'high'}`, chest, from)
            const tip = b.joint(
                `${low ? 'low' : 'high'}-tip-${handed(side)}`,
                hung,
                from.clone().addScaledVector(along, long * 0.5),
            )
            plans.push({ side, low, joints: [hung, tip] })
        }
    }
    const skirts = SIDES.map((side, i) => {
        const from = skull.clone().add(v3(side * R * 0.34, R * 0.8, R * 0.1))
        return chainOf(
            b,
            `skirt-${i}`,
            head,
            stalk(from, v3(side * 0.9, 0, 0.42).normalize(), R * 1.5 * lerp(1, 0.6, baby), 0.5, 0.3),
        )
    })
    return {
        ...NO_SKIRT,
        skirts,
        wings: plans,
        pelvis,
        spine: [spine],
        chest,
        neck: [n1],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, y - B * 0.2, -B * 0.9), dir: v3(0, 0, -1) },
        backRay: (t, across) => ({
            from: v3(across * B * 1.2, lerp(at[chest].y, y - B * 0.4, t), -3),
            dir: v3(-across * 0.2, 0, 1),
        }),
        path: [at[pelvis], at[chest], skull],
        torsoM: B,
    }
}

/** How a wing is cut: how long the upper and the lower one are, how wide they open, and where the edge is. */
interface Cut {
    long: [high: number, low: number]
    spread: [high: number, low: number]
    /** `q` goes from -1, the lower side of the wing, to 1. */
    edge: (q: number, low: boolean) => number
}

const bump = (q: number, at: number, wide: number): number => Math.exp(-(((q - at) / wide) ** 2))

const CUTS: readonly Cut[] = [
    // Fans.
    { long: [1, 1], spread: [0.74, 0.62], edge: (q, low) => (1 - 0.22 * q * q) * (low ? 1 : 1 + 0.1 * q) },
    // Long tails on the lower ones. It steps on them.
    {
        long: [0.96, 0.92],
        spread: [0.7, 0.62],
        edge: (q, low) => (low ? 0.72 + 1.05 * bump(q, -0.3, 0.2) : 0.94 - 0.2 * q * q),
    },
    // As round as plates.
    { long: [0.9, 0.98], spread: [0.98, 0.9], edge: (q) => Math.cos(q * 1.32) ** 0.42 },
    // Points, like a kite that somebody let go of.
    {
        long: [1.12, 0.86],
        spread: [0.8, 0.5],
        edge: (q, low) => (low ? 0.8 + 0.3 * bump(q, 0, 0.4) : 0.56 + 0.56 * bump(q, 0.62, 0.36)),
    },
]

/** The middle of a wing at rest: out, up or down, and a little back. */
function wingLine(looks: Kit['looks'], side: 1 | -1, low: boolean, grown: number): { along: Vector3; long: number } {
    const rad = low ? -0.5 : 0.52
    // One of the upper ones came out of the cocoon a good deal better than the other.
    const best = !low && side === (looks.seed % 2 === 0 ? 1 : -1)
    return {
        along: v3(side * Math.cos(rad) * 0.86, Math.sin(rad), -0.42 * Math.cos(rad)).normalize(),
        long:
            (low ? 0.46 : best ? 0.9 : 0.74) *
            kindOf(looks, 'wings', CUTS).long[low ? 1 : 0] *
            vary(looks.shape.length, 0.4) *
            grown,
    }
}

/** Wings that were folded too small for too long, a ruff, and two combs for smelling lamps. */
function wings(kit: Kit): void {
    const { looks, life, frame, head, painter, rng, b, skin } = kit
    const { paints } = painter
    const { seed, shape } = looks
    const at = b.joints.map((j) => j.at)
    const grown = lerp(1, 0.62, life.baby)
    const cloth = blend(paints.accent, paints.base, 0.25)
    const inner = blend(paints.belly, paints.accent, 0.2)
    const rows = segments(kit, 15, 8)
    const cols = segments(kit, 24, 12)
    const cut = kindOf(looks, 'wings', CUTS)
    const scallops = 3 + (seed % 4)
    const style = (seed >>> 2) % 4
    const patched = rng.chance(0.5)
    const nibbled = life.old
    for (const { side, low, joints } of frame.wings ?? []) {
        const from = nth(at, joints[0])
        const { along, long } = wingLine(looks, side, low, grown)
        // The wing lies in a plane through the body's own up.
        const normal = along
            .clone()
            .cross(v3(0, 1, 0))
            .normalize()
            .multiplyScalar(-side)
        const up = normal.clone().cross(along).multiplyScalar(side).normalize()
        if (up.y < 0) {
            up.multiplyScalar(-1)
        }
        const spread = cut.spread[low ? 1 : 0]
        const folds = 5 + (seed % 3)
        // Its left and its right are not the same, because nobody ironed them.
        const odd = side * 0.7 + (low ? 1.9 : 0)
        const patch = patched && side === (seed % 2 === 0 ? 1 : -1) && !low
        sheet(skin, rows, cols * 2, true, (i, j) => {
            const back = j >= cols
            const q = (back ? 2 - j / cols : j / cols) * 2 - 1
            const f = i / rows
            const a = q * spread
            const edge =
                cut.edge(q, low) +
                0.055 * Math.cos(q * Math.PI * scallops) +
                nibbled * 0.07 * Math.sin(q * 23 + odd * 5)
            const reach = long * f * edge
            const crumple =
                Math.sin(q * folds + f * 6 + odd * 3) * 0.05 + Math.sin(q * folds * 1.9 - f * 9 + odd) * 0.028
            const lift = crumple * f * (0.6 + 0.4 * f) * long * 1.5
            const thick = (back ? -1 : 1) * 0.011 * (1 - 0.6 * f) * (Math.abs(q) > 0.99 || i === rows ? 0.2 : 1)
            const p = from
                .clone()
                .addScaledVector(along, Math.cos(a) * reach)
                .addScaledVector(up, Math.sin(a) * reach)
                .addScaledVector(normal, lift + thick)
            const vein = smoothstep(0.9, 1, Math.abs(Math.cos(q * Math.PI * scallops * 0.5))) * smoothstep(1, 0.6, f)
            const hem = smoothstep(0.84, 0.9, f)
            const x = q * spread * 1.5
            const eye = Math.hypot((f - 0.6) * 2.1, x - 0.06)
            let c = blend(paints.base, cloth, smoothstep(0.1, 0.45, f))
            if (style === 0) {
                c = blend(c, inner, smoothstep(0.42, 0.36, eye))
                c = blend(c, paints.dark, smoothstep(0.26, 0.2, eye))
                c = blend(c, inner, smoothstep(0.09, 0.05, eye))
            } else if (style === 1) {
                c = blend(c, inner, smoothstep(0.1, 0.5, Math.sin(f * 17)) * 0.85)
            } else if (style === 2) {
                c = blend(c, paints.mark, smoothstep(0.2, 0.5, Math.sin(f * 15 + q * 2) * Math.sin(q * 7)))
            } else {
                c = blend(c, inner, smoothstep(0.35, 0.75, f) * 0.8)
            }
            c = blend(c, paints.mark, hem * 0.8)
            c = blend(c, paints.dark, vein * 0.3)
            if (patch) {
                const [px, py] = [(f - 0.55) / 0.17, (q - 0.45) / 0.3]
                const m = Math.max(Math.abs(px), Math.abs(py))
                if (m < 1) {
                    const weave = (Math.floor((px + 1) * 3) + Math.floor((py + 1) * 3)) % 2
                    c = m > 0.8 ? tone(paints.dark, 1.2) : tone(paints.belly, 0.86 + weave * 0.2)
                }
            }
            return {
                at: p,
                color: tone(c, lerp(0.82, 1.05, clamp01(0.5 + crumple * 6)) * (back ? 0.8 : 1)),
                hold: holdTwo(joints[0], joints[1], smoothstep(0.3, 0.75, f)),
                wind: f * 0.12,
            }
        })
    }

    // Combs.
    for (const chain of frame.skirts) {
        const points = chain.map((j) => nth(at, j))
        const last = nth(points, points.length - 1)
        const end = last.clone().add(last.clone().sub(nth(points, points.length - 2)))
        feeler(kit, chain, [...points, end], {
            thick: head.radius * 0.05,
            ball: 0,
            comb: head.radius * lerp(0.2, 0.42, 1 - shape.round),
            stem: paints.dark,
            tip: blend(paints.accent, new Color('#fff2d8'), 0.25),
        })
    }
    // A ruff of felt balls, as if it had dressed for something.
    const balls = segments(kit, 13, 8)
    const neck = nth(at, frame.neck[0])
    for (let k = 0; k < balls; k++) {
        const a = (k / balls) * Math.PI * 2
        const r = frame.torsoM * 0.78
        const p = neck.clone().add(v3(Math.sin(a) * r, -0.02 - Math.cos(a) * 0.035, Math.cos(a) * r))
        bead(kit, p, frame.torsoM * 0.21, k % 2 === 0 ? paints.belly : inner, holdTwo(frame.chest, frame.neck[0], 0.4))
    }
}
