import { lerp } from '../../core/rng.ts'
import { SIDES, v3, vary } from '../frame.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, handed } from '../plan.ts'

/** A person as a doll: a big head right on the shoulders, a body like a pear, short legs, and hands like mittens. */
export const folk: Plan = {
    build,
    manner: {
        ...WALK,
        upright: true,
        speedM: 1.05,
        turnRadS: 3,
        duty: 0.58,
        travel: 0.8,
        lift: 0.3,
        bob: 0.014,
        waddle: 0.05,
        nod: 0.015,
        twist: 0.1,
        hips: 0.45,
        headTurnRad: 1,
        bow: { crouch: 0.3, pitch: 0.85, neck: 0.75, head: 0.5 },
        sitFeet: 0.55,
        arms: 'swing',
        scratch: 'hand',
    },
    figure: {
        wide: 0.94,
        under: [0, -0.25, 0.97],
        lie: [0, -1, -0.2],
        // `frontFirst` is not set. It is for coats and manes, and clothes cover those.
        face: { jaw: 0.27 },
    },
}

function build({ looks, b, root, fat, paunch, lean, bigHead }: Made): Bones {
    const { shape } = looks
    const { clay } = b
    const B = 0.2 * vary(shape.bulk, 0.9) * fat
    const leg = 0.3 * vary(shape.legs, 0.5)
    const tall = 0.38 * vary(shape.length, 0.4)
    const R = 0.27 * bigHead
    const hips = leg + 0.06
    const top = hips + tall
    const pelvis = b.joint('pelvis', root, v3(0, hips, 0))
    const spine = b.joint('spine-1', pelvis, v3(0, hips + tall * 0.34, 0.005))
    const chest = b.joint('chest', spine, v3(0, hips + tall * 0.7, -0.005))
    const skull = v3(0, top + 0.08 * shape.neck + R * 0.7, 0.03)
    const n1 = b.joint('neck-1', chest, v3(0, top - 0.01, -0.005))
    const head = b.joint('head', n1, v3(0, skull.y - R * 0.75, 0.01))
    const at = b.joints.map((j) => j.at)
    clay.ball(v3(0, hips + 0.02, 0), B * 1.12, 0.15, B * 0.98, { bone: pelvis })
    clay.cone(at[pelvis], at[spine], B, B * 0.92, { bone: [pelvis, spine], k: 0.08, stretch: [1.06, 1, 0.94] })
    clay.cone(at[spine], at[chest], B * 0.92, B * 0.72, { bone: [spine, chest], k: 0.08, stretch: [1.06, 1, 0.94] })
    clay.ball(v3(0, hips + tall * 0.24, B * 0.2), B * 0.98 * paunch, tall * 0.4, B * 0.9 * paunch, {
        bone: [pelvis, spine],
        region: 'belly',
        k: 0.08,
    })
    clay.cone(v3(-B * 0.5, top - 0.07, -0.005), v3(B * 0.5, top - 0.07, -0.005), 0.075, 0.075, {
        bone: chest,
        k: 0.07,
    })
    clay.cone(v3(0, top - 0.04, -0.005), v3(0, skull.y - R * 0.5, 0.01), 0.09, 0.09, { bone: [chest, n1], k: 0.035 })
    const r = 0.066 * lean * vary(shape.bulk, 0.5)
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
            v3(B * 0.5 * side, hips - 0.02, 0),
            v3(B * 0.54 * side, leg * 0.6, 0.02),
            v3(B * 0.56 * side, 0.085, 0),
            [r * 1.45, r * 1.25, r * 1.2],
            { wide: r * 1.3, long: r * 1.85, high: r * 1.1, toes: 0, out: 0.2 },
        )
        const arm = b.limb(
            {
                name: `arm-${handed(side)}`,
                kind: 'arm',
                side,
                front: true,
                phase: side > 0 ? 0.5 : 0,
                parent: chest,
                style: 'hand',
            },
            v3(B * 0.78 * side, top - 0.085, -0.005),
            v3((B * 0.78 + 0.16) * side, top - 0.185, -0.015),
            v3((B * 0.78 + 0.24) * side, top - 0.295, 0.05),
            [r * 0.98, r * 0.92, r * 0.86],
            { wide: r * 1.1, long: r * 1.15, high: r * 1.15, toes: 0 },
        )
        // A thumb, so that a hand can hold things and point at others.
        const palm = v3((B * 0.78 + 0.24) * side, top - 0.31, 0.065)
        clay.cone(palm, palm.clone().add(v3(-0.05 * side, -0.006, 0.05)), r * 0.42, r * 0.36, {
            bone: arm.foot,
            region: 'foot',
            k: 0.02,
        })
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
        rump: { at: v3(0, hips, -B), dir: v3(0, 0.1, -1) },
        backRay: (t, across) => ({ from: v3(across * B, lerp(top, hips, t), -2), dir: v3(0, 0, 1) }),
        path: [at[pelvis], at[spine], at[chest], skull],
        torsoM: B,
    }
}
