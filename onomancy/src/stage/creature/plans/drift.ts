import { lerp } from '../../core/rng.ts'
import { addSkirt } from '../back.ts'
import { SIDES, v3, vary } from '../frame.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { WALK, handed } from '../plan.ts'

/** No legs. It floats, and its skirts trail behind it. */
export const drift: Plan = {
    build,
    addParts: addSkirt,
    manner: {
        ...WALK,
        upright: true,
        speedM: 0.85,
        turnRadS: 2.4,
        travel: 1,
        bob: 0,
        waddle: 0.09,
        nod: 0,
        hips: 0.65,
        headTurnRad: 0.8,
        bow: { crouch: 0.9, pitch: 0.55, neck: 0.5, head: 0.5 },
        gait: 'swim',
        airborne: true,
        scratch: 'hand',
    },
    figure: {
        wide: 1.08,
        under: [0, -0.3, 0.95],
        lie: [0, -1, -0.12],
        frontFirst: true,
    },
}

function build({ looks, life, b, root, fat, paunch, lean }: Made): Bones {
    const { shape } = looks
    const { baby, old } = life
    const { clay } = b
    const R = 0.42 * vary(shape.head, 0.26) * (1 + baby * 0.24)
    const B = 0.34 * vary(shape.bulk, 0.4) * fat
    const fall = 0.5 * vary(shape.length, 0.6) * (1 - baby * 0.4)
    const y = 0.4 + shape.legs * 0.16 - baby * 0.1 + fall
    const pelvis = b.joint('pelvis', root, v3(0, y + 0.02, -0.03))
    const spine = b.joint('spine-1', pelvis, v3(0, y + 0.11, -0.03))
    const chest = b.joint('chest', spine, v3(0, y + 0.22 + 0.06 * shape.neck, -0.02))
    const skull = v3(0, y + 0.3 + 0.12 * shape.neck + R * 0.6 - old * 0.03, 0.02)
    const n1 = b.joint('neck-1', chest, v3(0, skull.y - R * 0.75, -0.01))
    const head = b.joint('head', n1, v3(0, skull.y - R * 0.5, skull.z - R * 0.1))
    const at = b.joints.map((j) => j.at)
    clay.ball(v3(0, y + 0.06, -0.02), B * 1.06, B * 0.62, B * 1.02, { bone: pelvis })
    clay.cone(at[pelvis], at[chest], B * 0.86, B * 0.72, { bone: [pelvis, chest], k: 0.1 })
    clay.ball(v3(0, y + 0.1, B * 0.2), B * 0.9 * paunch, B * 0.7 * paunch, B * 0.86 * paunch, {
        bone: [pelvis, spine],
        region: 'belly',
        k: 0.1,
    })
    clay.cone(at[chest], v3(0, skull.y - R * 0.3, skull.z), B * 0.7, R * 0.66, { bone: [chest, n1], k: 0.1 })
    const r = 0.066 * lean
    for (const side of SIDES) {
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
            v3(B * 0.72 * side, at[chest].y, 0.06),
            v3(B * 1.18 * side, at[chest].y - 0.1, 0.1),
            v3(B * 1.2 * side, at[chest].y - 0.13, 0.23),
            [r * 1.2, r, r * 0.95],
            { wide: r, long: r * 1.15, high: r, toes: 3 },
        )
    }
    const skirts: number[][] = []
    const count = 8
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2
        const chain: number[] = []
        let parent = pelvis
        for (let j = 0; j < 3; j++) {
            const t = j / 3
            const wide = B * (0.86 + 0.5 * t)
            parent = b.joint(
                `skirt-${i}-${j}`,
                parent,
                v3(Math.sin(a) * wide, y + 0.04 - fall * t, Math.cos(a) * wide - 0.02 - 0.1 * t * t),
            )
            chain.push(parent)
        }
        skirts.push(chain)
    }
    return {
        pelvis,
        spine: [spine],
        chest,
        neck: [n1],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, y + 0.05, -B), dir: v3(0, -0.2, -1) },
        hoverM: y + 0.04 - fall,
        skirts,
        skirtRing: { center: v3(0, y + 0.04, -0.02), radius: B, fall },
        backRay: (t, across) => {
            // Over the top of the bell and down behind it.
            const a = lerp(0.35, 1.5, t)
            const from = v3(across * R * 1.3, skull.y + Math.cos(a) * 2, skull.z - Math.sin(a) * 2)
            return {
                from,
                dir: skull
                    .clone()
                    .sub(from)
                    .setX(-across * R * 0.9),
            }
        },
        path: [at[pelvis], at[chest], skull],
        torsoM: B,
    }
}
