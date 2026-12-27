import { SIDES, v3, vary } from '../frame.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, handed, over } from '../plan.ts'

/** All mouth, squatting on big forearms. */
export const gawp: Plan = {
    build,
    manner: {
        ...WALK,
        speedM: 0.8,
        turnRadS: 2.4,
        duty: 0.56,
        travel: 0.8,
        lift: 0.4,
        bob: 0.05,
        waddle: 0.02,
        nod: 0.13,
        bounds: true,
        hips: 0.7,
        headTurnRad: 0.32,
        bow: { crouch: 0.75, pitch: 0.3, neck: 0, head: 0.42 },
        scratch: 'hand',
    },
    figure: {
        wide: 1.2,
        under: [0, -0.94, 0.34],
        lie: [0, -0.7, -1],
        face: { snout: 0.42, eyes: 0.88, up: 0.38, ears: 0.62, horns: 0.75, jaw: 0.62, grin: 1.15 },
    },
}

function build({ looks, life, b, root, paunch, lean, stubby }: Made): Bones {
    const { shape } = looks
    const { baby, girth } = life
    const { clay } = b
    const R = 0.55 * vary(shape.bulk, 0.22) * vary(shape.head, 0.14) * (1 + 0.1 * girth) * (1 + baby * 0.12)
    const leg = 0.12 * vary(shape.legs, 0.8) * stubby
    const L = R * 0.66 * vary(shape.length, 0.5) * (1 - baby * 0.3)
    const y = leg + R * 0.6
    const w = R * 0.7
    const pelvis = b.joint('pelvis', root, v3(0, y * 0.86, -L * 1.15))
    const spine = b.joint('spine-1', pelvis, v3(0, y * 0.95, -L * 0.75))
    const chest = b.joint('chest', spine, v3(0, y, -L * 0.35))
    const skull = v3(0, leg + R * 0.98, L * 0.28)
    const head = b.joint('head', chest, v3(0, skull.y - R * 0.12, skull.z - R * 0.42))
    const at = b.joints.map((j) => j.at)
    clay.ball(at[pelvis], w * 0.9, w * 0.84, w * 0.86, { bone: pelvis })
    clay.cone(at[pelvis], at[chest], w * 0.92, w * 1.05, { bone: [pelvis, chest], k: 0.2 })
    clay.ball(v3(0, y * 0.72, -L * 0.7), w * paunch, w * 0.72 * paunch, w * paunch, {
        bone: spine,
        region: 'belly',
        k: 0.16,
    })
    const arm = R * 0.21 * lean
    for (const side of SIDES) {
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
            v3(R * 0.88 * side, leg + R * 0.86, -L * 0.05),
            v3(R * 1.34 * side, leg + R * 0.42, -0.02),
            v3(R * 1.2 * side, 0.1, R * 0.36),
            [arm * 1.25, arm, arm * 0.95],
            { wide: arm * 1.22, long: arm * 1.25, high: arm * 0.75, toes: 3, out: 0.1 },
        )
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
            v3(w * 0.62 * side, y * 0.62, -L * 1.25),
            v3(w * 0.98 * side, y * 0.45, -L * 0.95),
            v3(w * 0.95 * side, 0.07, -L * 1.15),
            [arm * 1.15, arm * 0.85, arm * 0.7],
            { wide: arm * 0.85, long: arm * 1.25, high: arm * 0.55, toes: 3, out: 0.5 },
        )
    }
    return {
        ...NO_SKIRT,
        pelvis,
        spine: [spine],
        chest,
        neck: [],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, y * 0.95, -L * 1.15 - w * 0.72), dir: v3(0, 0.35, -1) },
        backRay: over(-L * 0.35, -L * 1.5, w),
        path: [at[pelvis], at[chest], skull],
        torsoM: w,
    }
}
