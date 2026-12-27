import { lerp } from '../../core/rng.ts'
import { SIDES, v3, vary } from '../frame.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, handed } from '../plan.ts'

/** Upright on short legs, with a belly and long arms. */
export const lump: Plan = {
    build,
    manner: {
        ...WALK,
        upright: true,
        speedM: 0.7,
        turnRadS: 2.6,
        duty: 0.58,
        travel: 0.95,
        lift: 0.45,
        bob: 0.025,
        waddle: 0.17,
        nod: 0.02,
        twist: 0.12,
        hips: 0.45,
        headTurnRad: 0.85,
        bow: { crouch: 0.35, pitch: 0.85, neck: 0.75, head: 0.5 },
        sitFeet: 0.55,
        arms: 'swing',
        scratch: 'hand',
        reach: 1.4,
    },
    figure: {
        wide: 1.04,
        under: [0, -0.25, 0.97],
        lie: [0, -1, -0.2],
        frontFirst: true,
    },
}

function build({ looks, life, b, root, fat, paunch, lean, bigHead, stubby }: Made): Bones {
    const { shape } = looks
    const { baby, old } = life
    const { clay } = b
    const B = 0.41 * vary(shape.bulk, 0.4) * fat
    const leg = 0.17 * vary(shape.legs, 0.8) * stubby
    const tall = B * 1.62 * vary(shape.length, 0.4) * (1 - baby * 0.3)
    const R = 0.355 * bigHead
    const pelvis = b.joint('pelvis', root, v3(0, leg + B * 0.62, -0.02))
    const spine = b.joint('spine-1', pelvis, v3(0, leg + B * 0.62 + tall * 0.3, 0))
    const chest = b.joint('chest', spine, v3(0, leg + B * 0.62 + tall * 0.66, -0.03 + old * 0.03))
    const top = b.joints[chest].at
    const skull = v3(0, top.y + B * 0.3 + R * (0.5 + 0.3 * shape.neck) - old * 0.05, 0.08 + old * 0.08)
    const n1 = b.joint('neck-1', chest, v3(0, top.y + B * 0.3, old * 0.04))
    const head = b.joint('head', n1, v3(0, skull.y - R * 0.55, skull.z - R * 0.15))
    const at = b.joints.map((j) => j.at)
    clay.ball(at[pelvis], B * 0.95, B * 0.85, B * 0.9, { bone: pelvis })
    clay.cone(at[pelvis], at[spine], B * 0.9, B * 0.92, { bone: [pelvis, spine], k: 0.16 })
    clay.cone(at[spine], at[chest], B * 0.9, B * 0.7, { bone: [spine, chest], k: 0.16, stretch: [1.05, 1, 0.94] })
    clay.ball(v3(0, leg + B * (0.8 - 0.08 * old), B * 0.2), B * paunch, B * 0.92 * paunch, B * 0.92 * paunch, {
        bone: [pelvis, spine],
        region: 'belly',
        k: 0.14,
    })
    clay.cone(at[chest], v3(0, skull.y - R * 0.3, skull.z - R * 0.15), B * 0.66, R * 0.66, {
        bone: [chest, n1],
        k: 0.14,
    })
    const r = 0.098 * lean * vary(shape.bulk, 0.4)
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
            v3(B * 0.5 * side, leg + B * 0.24, 0.02),
            v3(B * 0.62 * side, leg * 0.7 + 0.02, 0.07),
            v3(B * 0.64 * side, 0.08, 0.03),
            [r * 1.75, r * 1.35, r * 1.2],
            { wide: r * 1.45, long: r * 1.9, high: r * 0.95, toes: 3, out: 0.28 },
        )
        // Held a little away from the sides: two cells of the mesh or more, so that a hand never melts into a hip.
        const low = Math.max(leg + 0.16, 0.3, top.y - (0.44 + shape.legs * 0.12) * (1 - baby * 0.3))
        const flank = B * Math.max(1, paunch)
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
            v3(B * 0.72 * side, top.y + 0.02, 0),
            v3((flank + r + 0.1) * side, lerp(top.y, low, 0.5), -0.01),
            v3((flank + r * 1.15 + 0.17) * side, low, 0.1),
            [r * 1.25, r * 0.98, r * 0.95],
            { wide: r * 1.05, long: r * 1.35, high: r, toes: 3 },
        )
    }
    return {
        ...NO_SKIRT,
        pelvis,
        spine: [spine],
        chest,
        neck: [n1],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, leg + B * 0.45, -B * 0.85), dir: v3(0, 0.1, -1) },
        backRay: (t, across) => ({
            from: v3(across * B * 1.1, lerp(top.y + B * 0.5, leg + B * 0.7, t) + 0.5, -2),
            dir: v3(-across * 0.12, -0.27, 1),
        }),
        path: [at[pelvis], at[spine], at[chest], skull],
        torsoM: B,
    }
}
