import type { Vector3 } from 'three'
import { Color } from 'three'

import { clamp01, lerp, smoothstep } from '../../core/rng.ts'
import { brows, fierce, lids } from '../acting.ts'
import type { Hinge } from '../frame.ts'
import { SIDES, kindOf, nth, v3, vary } from '../frame.ts'
import { bead, chainOf, feeler, stalk } from '../growths.ts'
import { blend, holdAlong, holdOne, sheet, tone, tube } from '../mesh-buffer.ts'
import type { Kit } from '../parts.ts'
import { curve, segments } from '../parts.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { WALK, over } from '../plan.ts'
import type { Pose } from '../pose.ts'
import { arc, hold, rise } from '../pose.ts'

/** Inside: 1 has its face in the doorway, and with the door shut nobody is home. */
function inside(p: Pose, on: number, shut: number): void {
    p.tuck += on
    p.reach -= shut * 0.9
    p.flare -= shut
}

const MOVES: Plan['moves'] = {
    /** It looks out once more, leaves the door open a little, and the chimney snores. */
    nap: {
        lengthS: 4,
        beat: 0.6,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, t } = m
            const lie = rise(0.24, 0.5, u)
            const slow = Math.sin(t * 1.7)
            inside(p, lie, lie * 0.45)
            p.jaw += arc(0.06, 0.22, u) * 0.9 + lie * Math.max(0, slow) * 0.16
            p.headP += lie * 0.2
            p.bow += lie * 0.15
            lids(p, 0.4 * rise(0.02, 0.2, u) + lie * 0.8, lie * 0.7)
            p.puff += lie * slow
            p.squash += lie * (0.02 + slow * 0.025)
            p.smile += lie * 0.4
            m.voice(0.1, 'sigh', 0.6)
            m.voice(0.62, 'snore', 0.6)
            m.voice(0.95, 'snore', 0.6)
        },
    },
    /** A house does not fall over. The rest of it does, chin first, and the door swings. */
    fall: {
        lengthS: 2.7,
        beat: 0.42,
        staysS: 5,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const sway = hold(0.02, 0.12, 0.28, 0.38, u)
            const down = rise(0.28, 0.42, u) ** 2
            const lies = rise(0.4, 0.47, u)
            p.roll += sway * Math.sin(t * 8) * 0.14 * side + down * side * 0.1
            p.headR += sway * Math.sin(t * 8) * 0.4 * side + down * side * 0.75
            p.headP -= sway * 0.3
            p.bow += down * 1.15
            p.squash += hold(0.4, 0.44, 0.5, 0.64, u) * 0.18
            p.flare -= arc(0.44, 0.6, u) * 0.6 + arc(0.62, 0.8, u) * 0.35
            lids(p, 0.3 + lies * 0.8, lies * 0.4)
            brows(p, 0.4, -0.8)
            p.jaw += 0.15 + lies * 0.2
            p.tongue += lies
            p.puff += lies * Math.sin(t * 2.4) * 0.6
            p.smile -= 0.5 - lies * 0.5
            m.voice(0.08, 'ask', 0.4)
            m.voice(0.3, 'yelp', 0.6)
            m.thud(0.42, -1, 0.8)
            m.voice(0.62, 'sigh', 0.7)
        },
    },
    /** In, and the door shuts. Then it opens a little, to see whether you are still there. */
    guard: {
        lengthS: 2.2,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.02, 0.12, 0.88, 1, u)
            const shut = hold(0.1, 0.18, 0.58, 0.64, u)
            const jolt = hold(0.34, 0.38, 0.42, 0.6, u)
            const peep = hold(0.62, 0.68, 0.8, 0.86, u)
            inside(p, on, shut)
            p.shiftZ -= jolt * 0.05
            p.squash += jolt * 0.08
            p.roll += Math.sin(m.t * 40) * jolt * 0.05
            p.headR += peep * side * 0.3
            p.gazeX -= peep * side * 0.3
            p.gazeOn += peep
            brows(p, peep * 0.8, -0.4 * peep)
            m.voice(0.06, 'yelp', 0.4)
            m.thud(0.16, -1, 0.35)
            m.voice(0.68, 'ask', 0.5)
        },
    },
    cower: {
        lengthS: 2.8,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u } = m
            const on = hold(0.02, 0.1, 0.86, 1, u)
            inside(p, on, hold(0.08, 0.14, 0.7, 0.8, u))
            p.shiver += on * 1.4
            brows(p, on * 0.6, -on)
            lids(p, -0.3 * on, 0)
            p.smile -= on
            m.voice(0.04, 'yelp', 0.6)
            m.thud(0.13, -1, 0.3)
        },
    },
    /** All of the house goes up, and comes down on whoever it is. */
    slam: {
        lengthS: 2,
        beat: 0.56,
        play: (m) => {
            const { pose: p, u, big } = m
            const up = hold(0.05, 0.32, 0.46, 0.55, u)
            const down = hold(0.54, 0.58, 0.72, 0.9, u)
            p.pitch -= up * 0.75 * big
            p.headP += up * 0.5
            p.hop += arc(0.42, 0.57, u) * 0.16
            p.squash += down * 0.2 - up * 0.06
            p.puff += up
            fierce(p, hold(0.03, 0.14, 0.8, 1, u))
            p.jaw += up * 0.6
            m.voice(0.2, 'roar', 0.9)
            m.thud(0.57, -1, 1)
        },
    },
    /** It runs at you with the whole house. This takes a moment. */
    rush: {
        lengthS: 2,
        beat: 0.52,
        play: (m) => {
            const { pose: p, u, big } = m
            const back = hold(0.03, 0.24, 0.32, 0.4, u)
            const go = rise(0.34, 0.52, u) - rise(0.66, 0.94, u)
            inside(p, hold(0.24, 0.34, 0.6, 0.72, u), hold(0.28, 0.36, 0.56, 0.62, u))
            p.hopZ += go * 0.85 * big - back * 0.1
            p.pitch += go * 0.12 - back * 0.1
            p.squash += hold(0.5, 0.54, 0.58, 0.7, u) * 0.14
            fierce(p, hold(0.02, 0.1, 0.3, 0.4, u))
            m.voice(0.1, 'roar', 0.6)
            m.thud(0.53, -1, 0.9)
        },
    },
    /** Supper goes in through the door. The house chews. */
    eat: {
        lengthS: 3.8,
        beat: 0.18,
        play: (m) => {
            const { pose: p, u, t } = m
            const down = hold(0.03, 0.14, 0.2, 0.26, u)
            const home = hold(0.24, 0.34, 0.72, 0.8, u)
            const chews = hold(0.38, 0.42, 0.66, 0.7, u)
            p.bow += down
            p.jaw += down * 0.6 + hold(0.2, 0.22, 0.3, 0.34, u) * 0.25
            inside(p, home, hold(0.32, 0.38, 0.68, 0.74, u))
            p.squash += chews * Math.max(0, Math.sin(t * 15)) * 0.07
            p.roll += chews * Math.sin(t * 7.5) * 0.035
            const glad = rise(0.8, 0.9, u)
            p.smile += glad
            p.tongue += arc(0.84, 1, u) * 0.8
            p.blush += glad * 0.5
            lids(p, 0, glad * 0.6)
            m.voice(0.16, 'munch', 0.7)
            m.thud(0.37, -1, 0.25)
            m.voice(0.44, 'munch', 0.7)
            m.voice(0.54, 'munch', 0.8)
            m.voice(0.64, 'munch', 0.7)
            m.voice(0.86, 'happy', 0.7)
        },
    },
    /** Nobody. Nobody. Somebody! It never gets old, and it is a hundred. */
    play: {
        lengthS: 3.6,
        beat: 0.72,
        play: (m) => {
            const { pose: p, u, side } = m
            const home = hold(0.05, 0.14, 0.6, 0.66, u)
            const peep = hold(0.32, 0.37, 0.44, 0.49, u)
            const boo = hold(0.64, 0.7, 0.86, 0.96, u)
            inside(p, home, hold(0.12, 0.18, 0.6, 0.64, u) - peep * 0.7)
            p.headR += peep * side * 0.35
            p.gazeX += peep * side * 0.4
            p.gazeOn += peep
            p.reach += boo * 0.9
            p.jaw += boo * 0.8
            p.smile += 0.7 + boo
            p.hop += arc(0.64, 0.76, u) * 0.14
            p.roll += Math.sin(m.t * 13) * boo * 0.07
            lids(p, -0.5 * boo, 0)
            brows(p, boo * 0.9, -0.3)
            m.voice(0.36, 'ask', 0.4)
            m.voice(0.66, 'happy', 1)
            m.thud(0.76, -1, 0.6)
        },
    },
}

/** A slug that has done well for itself: a thatched cottage on its back, a crooked chimney, and a door that shuts. */
export const lodge: Plan = {
    build,
    addParts: cottage,
    moves: MOVES,
    manner: {
        ...WALK,
        gait: 'slide',
        speedM: 0.5,
        turnRadS: 1.7,
        travel: 1,
        bob: 0,
        waddle: 0,
        nod: 0,
        hips: 0.6,
        headTurnRad: 1.1,
        bow: { crouch: 0, pitch: 0, neck: 1.2, head: 0.45 },
        rears: 0.16,
        scratch: 'hand',
        mien: { lidL: 0.1, lidR: 0.1, smile: 0.2, browL: 0.1, browR: 0.1 },
        tuck: { limbs: 0, head: [-0.2, -0.35], small: 0.34, sink: 0, curl: [0, 0], draw: 0.86 },
    },
    figure: {
        wide: 1,
        under: [0, -0.7, 0.75],
        lie: [0, -0.1, -1],
        face: { snout: 0.75, eyes: 1.05, up: 0.12, horns: 0.5, ears: 0.6 },
    },
}

/** What somebody built there. The first three numbers are parts of the plan's own size. */
interface Home {
    wide: number
    wall: number
    roof: number
    /** How far the roof reaches at each height, from 1 at the wall to 0 at its point. */
    fall: (up: number) => number
    /** How far its point leans back. */
    lean: number
    /** Coats of straw. With one it is not straw. */
    tiers: number
    cover: 'straw' | 'turf' | 'cloth' | 'cap'
}

const HOMES: readonly Home[] = [
    // A cottage. This is what the others wanted to be.
    {
        wide: 1,
        wall: 1,
        roof: 1,
        fall: (up) => (1 - up) ** 0.86 * (1 + 0.16 * Math.sin(up * Math.PI * 1.1)),
        lean: 1,
        tiers: 3,
        cover: 'straw',
    },
    // A tower, for one who likes to see who is coming.
    { wide: 0.74, wall: 1.9, roof: 1.25, fall: (up) => (1 - up) ** 1.1 * 1.08, lean: 0.5, tiers: 4, cover: 'straw' },
    // A mound with grass on it. It came with the hill.
    {
        wide: 1.14,
        wall: 0.86,
        roof: 0.72,
        fall: (up) => Math.sqrt(1 - up * up) * 0.88,
        lean: 0,
        tiers: 1,
        cover: 'turf',
    },
    // A tent. It says that it is on holiday.
    {
        wide: 1.02,
        wall: 0.8,
        roof: 1.45,
        fall: (up) => 0.12 * (1 - up) + 0.86 * (1 - up) ** 2.1,
        lean: 0.25,
        tiers: 1,
        cover: 'cloth',
    },
    // A mushroom. The rent is low.
    {
        wide: 0.84,
        wall: 1.25,
        roof: 0.74,
        fall: (up) => Math.sqrt(1 - up * up) * 1.34,
        lean: 0.3,
        tiers: 1,
        cover: 'cap',
    },
]

/** Where the house is, for the body and for the builder. */
interface House {
    at: Vector3
    wide: number
    wall: number
    roof: number
    home: Home
}

function houseOf({ looks, life }: Pick<Made, 'looks' | 'life'>, low: number): House {
    const { shape } = looks
    const home = kindOf(looks, 'home', HOMES)
    return {
        at: v3(0, low, -0.12),
        wide: 0.42 * home.wide * vary(shape.bulk, 0.3) * lerp(1, 0.82, life.baby),
        wall: 0.34 * home.wall * vary(shape.legs, 0.5) * lerp(1, 0.8, life.baby),
        roof: 0.66 * home.roof * vary(shape.length, 0.6) * lerp(1, 0.55, life.baby),
        home,
    }
}

function build(made: Made): Bones {
    const { looks, life, b, root, fat, paunch, bigHead } = made
    const { shape } = looks
    const { baby, old } = life
    const { clay } = b
    const B = 0.2 * fat ** 0.6
    const R = 0.25 * bigHead
    const house = houseOf(made, B * 1.25)
    const long = 0.62 * vary(shape.neck, 0.2)
    const pelvis = b.joint('pelvis', root, v3(0, B * 0.7, -0.3))
    const spine = b.joint('spine-1', pelvis, v3(0, B * 0.75, house.at.z))
    const chest = b.joint('chest', spine, v3(0, B * 0.8, long * 0.62))
    const neck = 0.4 * vary(shape.neck, 0.7) * (1 - baby * 0.3)
    const n1 = b.joint('neck-1', chest, v3(0, B * 1.1 + neck * 0.2, long * 0.86))
    const skull = v3(0, B * 1.2 + neck + R * 0.4 - old * 0.04, long * 1.08 + R * 0.1)
    const head = b.joint('head', n1, v3(0, skull.y - R * 0.5, skull.z - R * 0.2))
    const at = b.joints.map((j) => j.at)
    const flat: [number, number, number] = [1.35, 0.8, 1]
    clay.cone(v3(0, B * 0.12, -0.94 * vary(shape.length, 0.3)), at[pelvis], B * 0.12, B * 0.95, {
        bone: pelvis,
        k: 0.05,
        stretch: flat,
    })
    clay.cone(at[pelvis], at[spine], B * 0.95, B * 1.08, { bone: [pelvis, spine], k: 0.05, stretch: flat })
    clay.cone(at[spine], at[chest], B * 1.08, B * 0.98, { bone: [spine, chest], k: 0.06, stretch: flat })
    // The edge of its foot goes ahead of it.
    clay.ball(v3(0, B * 0.34, long * 0.78), B * 1.25, B * 0.36, B * 1.15, { bone: chest, k: 0.05 })
    clay.ball(v3(0, B * 0.8, long * 0.66), B * 1.02 * paunch, B * 0.8, B * 0.95, {
        bone: chest,
        region: 'belly',
        k: 0.08,
    })
    clay.cone(at[chest], at[n1], B * 0.92, B * 0.74, { bone: [chest, n1], k: 0.08 })
    clay.cone(at[n1], v3(0, skull.y - R * 0.35, skull.z - R * 0.15), B * 0.74, R * 0.58, { bone: [n1, head], k: 0.09 })
    // The house sits on it as a hat does, and comes along a little later than it does.
    const [base] = chainOf(b, 'skirt-0', spine, [house.at, house.at.clone().add(v3(0, house.wall, -0.01))])
    const door = b.joint('door', base, doorAt(house))
    const top = chimneyTop(house, looks.seed)
    const smoke = chainOf(b, 'skirt-1', base, smokeOf(top, house))
    const feelers = SIDES.map((side, i) => {
        const from = skull.clone().add(v3(side * R * 0.36, R * 0.78, R * 0.05))
        return chainOf(
            b,
            `skirt-${i + 2}`,
            head,
            stalk(from, v3(side * 0.85, 0, 0.5).normalize(), R * 1.25, 0.34, 0.16, 2),
        )
    })
    const hinges: Hinge[] = [{ joint: door, channel: 'flare', from: -0.25, to: -0.9, axis: 'y', by: OPEN }]
    return {
        skirts: [[base], smoke, ...feelers],
        skirtRing: { center: house.at, radius: house.wide, fall: house.wall },
        hinges,
        pelvis,
        spine: [spine],
        chest,
        neck: [n1],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, B * 0.5, -0.8), dir: v3(0, 0.1, -1) },
        backRay: over(long * 0.6, -0.4, B),
        path: [at[pelvis], at[spine], at[chest], at[n1], skull],
        torsoM: B * 1.1,
    }
}

/** Radians that the door stands open. */
const OPEN = 2.1
const DOOR = { wide: 0.5, high: 0.98 }
/** A door is as high as the cottage is, and no higher in a tower. */
const doorHigh = ({ wall, home }: House): number => (wall * DOOR.high) / Math.max(1, home.wall)

function doorAt({ at, wide, wall }: House): Vector3 {
    return v3(-wide * DOOR.wide, at.y + wall * 0.02, at.z + wide * 0.9)
}

function chimneyTop({ at, wide, wall, roof }: House, seed: number): Vector3 {
    const side = seed % 2 === 0 ? 1 : -1
    return at.clone().add(v3(side * wide * 0.86, wall + roof * 0.98, -wide * 0.34))
}

function smokeOf(top: Vector3, { wide }: House): Vector3[] {
    return [0.04, 0.34, 0.72, 1.1].map((up, i) =>
        top.clone().add(v3(i % 2 === 0 ? 0 : wide * 0.12, up * wide, -i * i * wide * 0.05)),
    )
}

/** 1 inside the arch of the door. `a` is the way around the wall, and `y` the part of the height of the door. */
function doorway(a: number, y: number): number {
    const x = Math.sin(a) / DOOR.wide
    return Math.cos(a) > 0 ? smoothstep(1.06, 0.94, Math.hypot(x, Math.max(0, y - 0.45) / 0.55)) : 0
}

/** The color of a roof that is not straw. `a` is the way around it, and `s` the way up. */
function roofing({ painter }: Kit, cover: Home['cover'], main: Color, a: number, s: number): Color {
    const { paints } = painter
    if (cover === 'cloth') {
        return blend(paints.belly, main, smoothstep(-0.12, 0.12, Math.sin(a * 7)))
    }
    if (cover === 'cap') {
        return tone(main, lerp(0.86, 1.08, s))
    }
    const grass = tone(main, 0.92 + 0.2 * Math.sin(a * 23 + s * 31) * Math.sin(a * 9 - s * 40))
    const daisy = Math.sin(a * 9 + 1) * Math.sin(s * 19 + a * 3)
    return blend(grass, new Color('#fff3d6'), smoothstep(0.9, 0.96, daisy))
}

/** The cottage: walls, a door, windows, a roof of straw, and a chimney that somebody built on a slope. */
function cottage(kit: Kit): void {
    const { looks, life, painter, rng, skin, frame, b, head } = kit
    const { paints } = painter
    const { seed } = looks
    const at = b.joints.map((j) => j.at)
    const [walls, smoke, ...feelers] = frame.skirts
    const base = nth(walls, 0)
    const house = houseOf({ looks, life }, nth(at, base).y)
    const { wide, wall, roof, home } = house
    const from = nth(at, base)
    const stuck = holdOne(base)
    const R = head.radius
    const straw = blend(new Color(['#d9a94e', '#c98d45', '#b9a05a', '#d8b878'][seed % 4]), paints.accent, 0.12)
    const plaster = blend(new Color('#f4e6cc'), paints.belly, 0.3)
    const beam = blend(new Color('#6b4630'), paints.dark, 0.25)
    const paint = blend(paints.accent, paints.mark, 0.15)
    const side = seed % 2 === 0 ? 1 : -1

    // Round walls that lean out a little. The doorway is dark, and goes in.
    const rows = segments(kit, 7, 5)
    const cols = segments(kit, 48, 28)
    sheet(skin, rows + 1, cols, true, (i, j) => {
        const t = Math.min(1, i / rows)
        const a = (j / cols) * Math.PI * 2
        const r = i > rows ? wide * 0.1 : wide * (0.86 + 0.12 * t + 0.05 * Math.sin(t * Math.PI))
        const hole = i > rows ? 0 : doorway(a, (t * wall) / doorHigh(house))
        const post = smoothstep(0.93, 0.99, Math.abs(Math.cos(a * 3 + 0.5))) * (1 - hole)
        const foot = smoothstep(0.16, 0.05, t)
        const p = from
            .clone()
            .add(v3(Math.sin(a) * r * (1 - hole * 0.18), t * wall, Math.cos(a) * r * (1 - hole * 0.55)))
        const c = blend(blend(plaster, beam, Math.max(post, foot * 0.8)), new Color('#1d1210'), hole)
        return { at: p, color: tone(c, lerp(0.86, 1.04, t)), hold: stuck }
    })

    // The roof: coats of straw, each with a ragged hem, and a point that leans back. Or something else that keeps rain out.
    const lean = lerp(0.1, 0.42, (seed % 13) / 13) * home.lean
    const { tiers, cover } = home
    const thatch = cover === 'straw'
    const top0 = {
        straw,
        turf: new Color('#7d9a45'),
        cloth: paint,
        cap: blend(paints.accent, new Color('#c94f3a'), 0.35),
    }[cover]
    for (let k = 0; k < tiers; k++) {
        const low = k / tiers
        const high = Math.min(1, low + 1.68 / tiers)
        const n = segments(kit, 9, 6)
        const m = segments(kit, 60, 32)
        const turn = rng.range(0, 1)
        const shade = lerp(0.9, 1.1, k / Math.max(1, tiers - 1))
        sheet(skin, n + 2, m, true, (i, j) => {
            // From under the eaves, round the hem, and up to the top.
            const under = i < 2
            const t = under ? 0 : (i - 2) / n
            const a = (j / m) * Math.PI * 2
            const s = lerp(low, high, t)
            const bell = home.fall(s)
            const rag = (thatch ? 1 : 0.35) * (Math.sin(a * 17 + turn * 9) * 0.5 + Math.sin(a * 31 + turn * 5) * 0.5)
            const hem = smoothstep(0.35, 0, t)
            const r =
                wide * (0.03 + 1.36 * bell + 0.15 * hem) * (1 + rag * (0.012 + hem * 0.03)) -
                (i === 0 ? wide * 0.32 : 0)
            // Over the door the straw goes up like a brow.
            const brow = k === 0 ? smoothstep(0.75, 1, Math.cos(a)) * hem * wall * 0.26 : 0
            const y = wall * 0.93 + roof * s - hem * 0.07 + brow + rag * 0.03 * hem - (under ? 0.012 : 0)
            const p = from
                .clone()
                .add(
                    v3(
                        Math.sin(a) * r + side * lean * roof * 0.25 * s * s,
                        y,
                        Math.cos(a) * r - lean * roof * 0.8 * s ** 2.2,
                    ),
                )
            const stalks = 0.5 + 0.5 * Math.sin(a * 46 + Math.sin(s * 14 + k) * 1.4)
            const wet = life.old * smoothstep(0.5, 1, Math.sin(a * 2.3 + k * 1.9) * 0.5 + 0.5)
            if (!thatch) {
                return { at: p, color: under ? tone(top0, 0.5) : roofing(kit, cover, top0, a, s), hold: stuck }
            }
            const c = blend(
                tone(
                    straw,
                    shade * lerp(0.72, 1.16, stalks) * lerp(1, 0.8, smoothstep(0.75, 1, t)) * (under ? 0.45 : 1),
                ),
                new Color('#6f8a45'),
                wet * 0.75,
            )
            return { at: p, color: c, hold: stuck, wind: under ? 0 : hem * 0.12 }
        })
    }
    // A knot of another yarn holds the point. A mound has none.
    const point = from.clone().add(v3(side * lean * roof * 0.25, wall * 0.93 + roof, -lean * roof * 0.8))
    if (cover !== 'turf' && cover !== 'cap') {
        bead(kit, point, wide * 0.1, thatch ? paint : paints.belly, stuck)
    }

    // Spots of felt, sewn on, the larger ones lower down.
    const spots = cover === 'cap' ? 11 : 0
    for (let k = 0; k < spots; k++) {
        const s = 0.12 + 0.8 * (k / spots)
        const a = k * 2.4 + seed
        const r = wide * (0.03 + 1.36 * home.fall(s))
        const size = wide * lerp(0.2, 0.12, s)
        const p = v3(
            Math.sin(a) * (r - size * 0.5) + side * lean * roof * 0.25 * s * s,
            wall * 0.93 + roof * s - size * 0.4,
            Math.cos(a) * (r - size * 0.5) - lean * roof * 0.8 * s ** 2.2,
        )
        bead(kit, p.add(from), size, new Color('#fff6e6'), stuck)
    }

    // Windows with a lamp behind them. How many is up to the word.
    const windows = 1 + (seed % 3)
    for (let k = 0; k < windows; k++) {
        const a = [side * -1.45, side * 1.3, Math.PI + 0.25][k]
        const n = v3(Math.sin(a), 0, Math.cos(a))
        const middle = from
            .clone()
            .addScaledVector(n, wide * 0.99)
            .add(v3(0, wall * 0.52, 0))
        const across = v3(n.z, 0, -n.x)
        const size = wall * 0.25
        const rings = [0, 0.7, 0.78, 1.1, 1.25, 1.3]
        const lift = [0.012, 0.01, 0.034, 0.04, 0.026, -0.01]
        sheet(skin, rings.length - 1, segments(kit, 18, 10), true, (i, j) => {
            const w = -(j / segments(kit, 18, 10)) * Math.PI * 2
            const r = size * rings[rings.length - 1 - i]
            const pane = i >= rings.length - 2
            const cross = pane && Math.min(Math.abs(Math.sin(w)), Math.abs(Math.cos(w))) < 0.2 && i < rings.length - 1
            return {
                at: middle
                    .clone()
                    .addScaledVector(across, Math.sin(w) * r)
                    .add(v3(0, Math.cos(w) * r, 0))
                    .addScaledVector(n, lift[rings.length - 1 - i]),
                color: pane && !cross ? new Color('#ffc75e') : paint,
                hold: stuck,
                gloss: pane ? 0.6 : 0,
            }
        })
    }

    // The door. It stands open against the wall until it is wanted.
    const hinge = b.joints.findIndex((j) => j.name === 'door')
    const swing = OPEN
    const hung = nth(at, hinge)
    const n = segments(kit, 7, 5)
    const m = segments(kit, 14, 8)
    sheet(skin, n, m * 2, true, (i, k) => {
        const j = (m * 2 - k) % (m * 2)
        const back = j >= m
        const u = back ? 2 - j / m : j / m
        const x = u * 2 - 1
        const t = 1 - i / n
        const arch = Math.sqrt(Math.max(0, 1 - x * x))
        const y = t * doorHigh(house) * (0.5 + 0.5 * arch)
        // It is made open: turned about its hinge by as much as `hinges` turns it back.
        const out = u * wide * DOOR.wide * 2
        const deep = back ? -0.012 : 0.02
        const p = hung
            .clone()
            .add(
                v3(Math.cos(swing) * out + Math.sin(swing) * deep, y, -Math.sin(-swing) * out + Math.cos(swing) * deep),
            )
        const board = smoothstep(0.86, 1, Math.abs(Math.cos(x * 4.2)))
        const knob = Math.hypot(x - 0.6, (t - 0.45) * 1.6) < 0.2 ? 1 : 0
        return { at: p, color: blend(tone(paint, 1 - board * 0.35), straw, knob), hold: holdOne(hinge) }
    })

    // The chimney. Its builder had no level.
    const top = chimneyTop(house, seed)
    const brick = blend(new Color('#b5583f'), paints.mark, 0.2)
    const foot = top.clone().add(v3(-side * wide * 0.3, -roof * 0.82, wide * 0.1))
    const crook = foot
        .clone()
        .lerp(top, 0.5)
        .add(v3(side * wide * 0.2, -roof * 0.06, 0))
    tube(
        skin,
        curve([foot, crook, top.clone().add(v3(0, -0.03, 0)), top], segments(kit, 9, 7)),
        segments(kit, 9, 6),
        (t) => {
            const r = wide * (t > 0.82 ? 0.23 : 0.16)
            return [r, r]
        },
        (t, angle) => ({
            color:
                t > 0.97
                    ? new Color('#1d1210')
                    : tone(brick, (Math.floor(t * 9) + Math.floor((angle / Math.PI) * 4)) % 2 === 0 ? 1.08 : 0.82),
            hold: stuck,
        }),
    )
    // Smoke of combed wool.
    const wool = blend(new Color('#f6f1ea'), paints.belly, 0.2)
    const puffs = smokeOf(top, house)
    for (const [k, puff] of puffs.entries()) {
        const share = k / (puffs.length - 1)
        for (const [dx, dy, r] of [
            [0, 0, 1],
            [0.8, 0.25, 0.68],
            [-0.7, 0.4, 0.6],
        ]) {
            const size = wide * lerp(0.1, 0.24, share) * (1 - life.baby * 0.3)
            bead(kit, puff.clone().add(v3(dx * size, dy * size, 0)), size * r, wool, holdAlong(smoke, share))
        }
    }
    // Straw steps down its back, for whoever comes to see it.
    const steps = 3
    for (let k = 0; k < steps; k++) {
        const z = from.z - wide * (0.98 + k * 0.3)
        const y = b.clay.hit(v3(0, 2, z), v3(0, -1, 0), 4).y
        const w = wide * (0.42 - k * 0.07)
        const plank = [v3(-w, y + 0.012, z), v3(0, y + 0.03, z), v3(w, y + 0.012, z)]
        tube(
            skin,
            plank,
            segments(kit, 7, 5),
            () => [wide * 0.1, wide * 0.055],
            (t) => ({ color: tone(k % 2 === 0 ? straw : beam, lerp(0.85, 1.05, t)), hold: holdOne(frame.pelvis) }),
        )
    }

    // Feelers, with a ball of felt on each. One of them always hears something else.
    for (const [i, chain] of feelers.entries()) {
        const points = chain.map((j) => nth(at, j))
        const [first, second] = points
        const end = second.clone().add(
            second
                .clone()
                .sub(first)
                .multiplyScalar(clamp01(0.75 + i * 0.12)),
        )
        feeler(kit, chain, [first.clone().lerp(head.center, 0.2), ...points, end], {
            thick: R * 0.075,
            ball: R * 0.17,
            comb: 0,
            stem: paints.base,
            tip: paints.accent,
        })
    }
}
