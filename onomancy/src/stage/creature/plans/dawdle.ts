import { SIDES, nth, v3, vary } from '../frame.ts'
import type { Bones, Made, Plan } from '../plan.ts'
import { NO_SKIRT, WALK, handed, over } from '../plan.ts'

/** Long and low, on six short legs. */
export const dawdle: Plan = {
    build,
    manner: {
        ...WALK,
        speedM: 0.6,
        turnRadS: 2,
        duty: 0.64,
        travel: 0.95,
        lift: 0.4,
        bob: 0.012,
        waddle: 0.05,
        nod: 0.03,
        wave: 0.11,
        hips: 0.2,
        headTurnRad: 0.9,
        bow: { crouch: 0.2, pitch: 0.12, neck: 0.75, head: 0.7 },
        scratch: 'hand',
    },
    figure: {
        wide: 1.05,
        under: [0, -0.96, 0.28],
        lie: [0, -0.45, -1],
    },
}

function build({ looks, life, b, root, fat, paunch, lean, bigHead }: Made): Bones {
    const { shape } = looks
    const { baby, old } = life
    const { clay } = b
    const B = 0.25 * vary(shape.bulk, 0.4) * fat
    const L = 1.45 * vary(shape.length, 0.55) * (1 - baby * 0.38)
    const leg = 0.13 * vary(shape.legs, 0.8) * (1 - baby * 0.3)
    const R = 0.345 * bigHead
    const y = leg + B * 0.88
    const back = -L * 0.6
    const line = (t: number): ReturnType<typeof v3> =>
        v3(0, y + Math.sin(t * Math.PI * 2 + 0.6) * 0.035 - old * 0.03 * Math.sin(t * Math.PI), back + L * t)
    const pelvis = b.joint('pelvis', root, line(0))
    const s1 = b.joint('spine-1', pelvis, line(0.27))
    const s2 = b.joint('spine-2', s1, line(0.52))
    const s3 = b.joint('spine-3', s2, line(0.77))
    const chest = b.joint('chest', s3, line(1))
    const top = b.joints[chest].at
    const n1 = b.joint('neck-1', chest, v3(0, top.y + B * 0.45, top.z + 0.12))
    const skull = v3(0, top.y + 0.2 + 0.32 * shape.neck + R * 0.35 - old * 0.06, top.z + 0.2 + R * 0.3)
    const head = b.joint('head', n1, v3(0, skull.y - R * 0.4, skull.z - R * 0.45))
    const chain = [pelvis, s1, s2, s3, chest]
    const wide = [0.82, 0.98, 1.04, 1, 0.96]
    const at = b.joints.map((j) => j.at)
    for (let i = 0; i < 4; i++) {
        clay.cone(nth(at, chain[i]), nth(at, chain[i + 1]), B * wide[i], B * wide[i + 1], {
            bone: [chain[i], chain[i + 1]],
            k: 0.12,
        })
    }
    // Rolls: it is a long thing and it has more skin than it needs.
    for (let i = 0; i < 4; i++) {
        const middle = nth(at, chain[i])
            .clone()
            .lerp(nth(at, chain[i + 1]), 0.5)
        middle.y -= B * 0.16
        clay.ball(middle, B * paunch, B * 0.9 * paunch, L * 0.15, {
            bone: [chain[i], chain[i + 1]],
            region: 'belly',
            k: 0.05,
        })
    }
    clay.cone(at[chest], at[n1], B * 0.98, B * 0.86, { bone: [chest, n1], k: 0.12 })
    clay.cone(at[n1], v3(0, skull.y - R * 0.25, skull.z - R * 0.2), B * 0.84, R * 0.6, { bone: n1, k: 0.12 })
    const r = 0.082 * lean
    const rows = [
        { tag: 'hind', bone: pelvis, dz: 0.02 },
        { tag: 'mid', bone: s2, dz: 0 },
        { tag: 'fore', bone: chest, dz: -0.03 },
    ]
    for (const side of SIDES) {
        for (const [i, { tag, bone, dz }] of rows.entries()) {
            const z = at[bone].z + dz
            const x = B * 0.72 * side
            b.limb(
                {
                    name: `${tag}-${handed(side)}`,
                    kind: 'leg',
                    side,
                    front: i === 2,
                    phase: (i * 0.34 + (side > 0 ? 0 : 0.5)) % 1,
                    parent: bone,
                    style: 'paw',
                },
                v3(x * 0.95, y - B * 0.35, z),
                v3(x * 1.38, leg * 0.75 + 0.03, z + 0.03),
                v3(x * 1.4, 0.06, z + 0.01),
                [r * 1.35, r * 1.05, r * 0.9],
                { wide: r * 1.08, long: r * 1.2, high: r * 0.7, toes: 3, out: 0.4 },
            )
        }
    }
    return {
        ...NO_SKIRT,
        pelvis,
        spine: [s1, s2, s3],
        chest,
        neck: [n1],
        head,
        skull,
        skullM: R,
        rump: { at: v3(0, y + B * 0.1, back - B * 0.65), dir: v3(0, 0.25, -1) },
        backRay: over(at[chest].z - 0.02, back - B * 0.4, B),
        path: [...chain.map((j) => at[j]), at[n1], skull],
        torsoM: B,
    }
}
