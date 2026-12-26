import type { Scene } from 'three'

import { createRng } from '@cutaway/core'

import { bend, east, grade, heading, north } from './course.ts'
import { BLADE, Batch, BODY, CLOTH, Paint, WIND, MARK } from './paint.ts'
import type { Point } from './paint.ts'
import { surfaceHeight } from './road.ts'

const NIGHT = 0x292038
const ROSE = 0xf53352
const SUN = 0xffbe44
const LINEN = 0xffedd3
const CYAN = 0x30d8c6
const both = [-1, 1]
const bunting = [ROSE, SUN, LINEN, CYAN, 0x6356bd]

/** A lathe with a hard sunlit rim and a second color for alternating panels. */
function canopy(a: Paint, profile: number[][], n: number, palette: number[], striped = false): void {
    for (let i = 0; i < n; i++) {
        const ring = (height: number, r: number, t: number): Point => [
            r * Math.cos((t * 2 * Math.PI) / n),
            height,
            r * Math.sin((t * 2 * Math.PI) / n),
        ]
        for (let k = 1; k < profile.length; k++) {
            const [y = 0, r = 0] = profile[k - 1] ?? []
            const [h = 0, w = 0] = profile[k] ?? []
            const c = palette[Math.floor((i * palette.length) / n)] ?? 0
            const pale = striped && (i % 2 === 0 || k === 2 || k === 5)
            a.quad(c, ring(y, r, i), ring(y, r, i + 1), ring(h, w, i + 1), ring(h, w, i), pale ? 0 : BODY)
        }
    }
}

function tree(tall: boolean): Paint {
    const a = new Paint()
    a.box(0, -0.7, 0, 0.35, 10, 0.34, 0x3b2436)
    const p = tall
        ? [
              [1.25, 0.5],
              [2.1, 1],
              [4, 1.06],
              [8.3, 0.56],
              [10, 0],
          ]
        : [
              [3, 0.7],
              [3.7, 3.1],
              [4.9, 3.42],
              [5.65, 2.5],
              [6, 0.82],
              [6, 0],
          ]
    canopy(a, p, 7, [0x4c3246, 0x36283e, 0x252339, 0x30263c, 0x73424b, 0xf4974e, 0xa4503d])
    return a
}

// At the next ridge the narrow side facets are already subpixel.
function silhouette(tall: boolean): Paint {
    const a = new Paint()
    const w = tall ? 1 : 3.3
    const y = tall ? 1.36 : 3.3
    const top = tall ? 10 : 6
    a.quad(0x382339, [-0.16, -4, 0], [0.16, -4, 0], [0.16, 4, 0], [-0.16, 4, 0])
    a.quad(0x39273f, [-w * 0.58, y, 0], [w * 0.62, y, 0], [w, 4.4, 0], [-w, 4.4, 0], BODY)
    a.quad(0x41273e, [-w, 4.4, 0], [w, 4.4, 0], [w * 0.55, top - 0.88, 0], [-w * 0.55, top - 0.88, 0], BODY)
    a.tri(0x5c3546, [-w * 0.55, top - 0.88, 0], [w * 0.55, top - 0.88, 0], [0, top, 0], BODY)
    return a
}

function balloon(): Paint {
    const a = new Paint()
    canopy(
        a,
        [
            [2, 0.8],
            [3, 1.5],
            [6, 3.7],
            [9, 4.6],
            [11, 4.4],
            [13, 3.3],
            [14, 1.8],
            [14.2, 0],
        ],
        16,
        [0xffc67e, 0xee926e, 0xd78678, 0xb46969, 0xeba575, 0xfff0aa, 0xfff6ce, 0xffe397],
        true,
    )
    a.box(0, 0.31, 0, 1, 0.95, 1, NIGHT, 0xffaf43)
    for (const d of both) {
        a.box(d * 0.48, 1.4, 0, 0.064, 1.7, 0.064, NIGHT)
    }
    return a
}

function banner(): Paint {
    const a = new Paint()
    a.box(0, 3.38, 0, 0.081, 6.88, 0.081, NIGHT)
    a.quad(0xffffff, [0, 2.23, 0], [1.14, 2.94, 0], [1.14, 6.72, 0], [0, 6.92, 0], CLOTH)
    for (let j = 0; j < 3; j++) {
        const y = j * 0.49 + 3.36
        for (const z of [-0.017, 0.017]) {
            a.quad(0xfff0cf, [0, y, z], [1.14, y + 0.45, z], [1.14, y + 0.68, z], [0, y + 0.23, z], MARK)
        }
    }
    return a
}

function stand(): Paint {
    const a = new Paint()
    const rng = createRng(529)
    a.box(3, 0.94, 0, 5.8, 2.3, 15.94, 0x563449, 0x251f38)
    a.quad(NIGHT, [0, 1.55, -8], [0, 1.55, 8], [6, 4.3, 8], [6, 4.3, -8])
    for (let j = 0; j < 6; j++) {
        const x = 0.54 + j * 0.97
        for (let i = 0; i < 22; i++) {
            const body = bunting[rng.int(bunting.length)] ?? SUN
            const z = -7.55 + i * 0.709 + rng.range(-0.1, 0.1)
            const y = 2.26 + j * 0.444 + rng.range(-0.22, 0.14)
            const skin = rng.chance(0.6) ? 0xf8a676 : 0x874652
            a.quad(body, [x, y - 1, z - 0.17], [x, y - 1, z + 0.17], [x, y - 0.22, z + 0.27], [x, y - 0.22, z - 0.27])
            a.quad(
                skin,
                [x, y - 0.27, z - 0.133],
                [x, y - 0.27, z + 0.133],
                [x, y + 0.02, z + 0.13],
                [x, y + 0.02, z - 0.13],
            )
            if (rng.chance(0.39)) {
                a.tri(LINEN, [x, y - 0.42, z - 0.2], [x, y - 0.33, z], [x, y + 0.42, z - 0.4], WIND)
            }
        }
    }
    for (const d of both) {
        a.box(4.9, 3.7, 7.87 * d, 0.12, 7, 0.135, NIGHT)
        a.box(0.7, 3.7, 7.87 * d, 0.11, 7, 0.135, NIGHT)
    }
    a.box(2.4, 7.1, 0, 7.7, 0.3, 16.1, NIGHT, 0xff824e)
    a.box(-1.46, 7.03, 0, 0.1, 0.39, 16.1, 0xf34140, 0xffc774)
    return a
}

function rail(): Paint {
    const a = new Paint()
    a.box(0, 0.478, 0, 0.365, 1.022, 6.33, 0xc24961, 0xff7664, BODY)
    a.box(0, 1, 0, 0.385, 0.087, 6.33, LINEN)
    a.box(0, 0.154, 0, 0.39, 0.19, 6.33, NIGHT)
    for (let i = 0; i < 3; i++) {
        const z = i * 0.64 - 0.8
        for (const d of both) {
            const x = d * 0.21
            a.quad(LINEN, [x, 0.26, z], [x, 0.96, z + 0.35], [x, 0.96, z + 0.79], [x, 0.26, z + 0.44])
        }
    }
    return a
}

function chevron(): Paint {
    const a = new Paint()
    a.box(0, 0.8, 0, 0.124, 2.2, 0.124, NIGHT)
    a.box(0, 2.22, 0, 2, 2, 0.12, 0x231c2f)
    a.quad(SUN, [-0.8, 3.08, 0.07], [-0.05, 3.08, 0.07], [0.8, 2.22, 0.07], [0.05, 2.22, 0.07], BODY)
    a.quad(SUN, [-0.8, 1.36, 0.07], [-0.05, 1.36, 0.07], [0.8, 2.22, 0.07], [0.05, 2.22, 0.07], BODY)
    a.quad(SUN, [-0.8, 3.08, -0.1], [-0.05, 3.08, -0.1], [0.8, 2.22, -0.1], [0.05, 2.22, -0.1])
    a.quad(SUN, [-0.8, 1.36, -0.1], [-0.05, 1.36, -0.1], [0.8, 2.22, -0.1], [0.05, 2.22, -0.1])
    return a
}

function windmill(): Paint {
    const a = new Paint()
    a.box(0, 11, 0, 1.06, 31, 1.06, 0x764159, LINEN)
    a.box(0, 26, 0, 2, 2, 3.8, 0xf29d84, LINEN)
    a.box(0, 26, 2.35, 1.4, 1.4, 1, ROSE, LINEN)
    for (let j = 0; j < 3; j++) {
        const turn = (j * Math.PI * 2) / 3
        const radial = (u: number, v: number): Point => [
            u * Math.cos(turn) - v * Math.sin(turn),
            u * Math.sin(turn) + v * Math.cos(turn),
            2,
        ]
        a.quad(LINEN, radial(-0.36, 0), radial(0.78, 3.7), radial(0.03, 15), radial(-0.61, 15), BLADE)
        a.quad(ROSE, radial(-0.61, 15), radial(0.03, 15), radial(-0.12, 17), radial(-0.66, 17), BLADE)
    }
    return a
}

function bridge(): Paint {
    const a = new Paint()
    for (const d of both) {
        const x = d * 12
        a.box(x, 3.6, 0, 1.44, 8.9, 1.5, NIGHT, ROSE)
        a.box(x, 4, 0.775, 0.7, 7, 0.075, ROSE)
        a.box(x, 3, 0.85, 0.19, 5, 0.09, LINEN)
    }
    a.box(0, 7.75, 0, 25.5, 2.26, 1.66, NIGHT, 0xff7f58)
    a.box(0, 6.61, 0.61, 25.5, 0.17, 0.58, LINEN)
    a.box(0, 8.87, 0.85, 25.5, 0.23, 0.3, ROSE)
    for (let j = 0; j < 25; j++) {
        const x = j - 12
        a.box(x, j % 2 ? 7.33 : 8.23, 0.86, 0.97, 0.91, 0.14, Math.abs(x) < 6 ? SUN : LINEN)
    }
    return a
}

function grass(): Paint {
    const a = new Paint()
    const rng = createRng(127)
    for (let i = 0; i < 54; i++) {
        const z = rng.range(-2.85, 2.85)
        const x = rng.range(-1.05, 1.05)
        const h = rng.range(0.085, 0.35)
        const color = i % 5 === 0 ? 0xff654e : i % 3 ? 0xfab83a : 0xffe472
        a.tri(color, [x - 0.07, -0.05, z], [x + 0.1, -0.05, z], [x + 0.13, h, z])
    }
    return a
}

interface Prop {
    s: number
    x: number
    y: number
    z: number
    yaw: number
    slope: number
    size: number
    color: number
    batch: Batch
}

/** Place the scenery once. A short sorted window supplies each frame. */
export function festival(scene: Scene, mask: CanvasRenderingContext2D): (distanceM: number) => void {
    const crowd = new Batch(scene, 'grandstand', stand(), 18)
    const cypress = new Batch(scene, 'spires', tree(true), 980)
    const pine = new Batch(scene, 'umbrella', tree(false), 980)
    const flag = new Batch(scene, 'pennants', banner(), 260)
    const envelope = new Batch(scene, 'balloons', balloon(), 42)
    const barrier = new Batch(scene, 'fence', rail(), 270)
    const arrow = new Batch(scene, 'hairpin', chevron(), 110)
    const spire = new Batch(scene, 'ridge-spires', silhouette(true), 980)
    const shade = new Batch(scene, 'ridge-pines', silhouette(false), 980)
    const field = new Batch(scene, 'goldenrod', grass(), 68)
    const mill = new Batch(scene, 'rotors', windmill(), 16)
    const arch = new Batch(scene, 'checkerboard', bridge(), 2)
    const all = [arch, mill, field, crowd, cypress, pine, flag, envelope, barrier, arrow, spire, shade]
    const props: Prop[] = []
    const rng = createRng(145)
    function plant(batch: Batch, s: number, l: number, color = 0xffffff, size = 1, yaw = 0, lift = 0): void {
        const a = heading(s)
        // One static shadow map in track coordinates. The four strips sit side by side.
        if (batch === cypress || batch === pine || batch === flag) {
            const reach = (batch === flag ? 16 : batch === pine ? 21 : 30) * size
            const angle = 0.36 - a
            const u = Math.floor(s / 4800) * 256 + 128 + l
            const v = (s % 4800) * 0.85 + 8
            const dx = reach * Math.sin(angle)
            const dy = reach * Math.cos(angle) * 0.85
            const w = batch === flag ? 0.56 : batch === pine ? size * 3 : size * 1.55
            mask.beginPath()
            mask.moveTo(u - 0.25, v)
            mask.lineTo(u - dx * 0.6 - w, v - dy * 0.6)
            mask.lineTo(u - dx, v - dy)
            mask.lineTo(u - dx * 0.6 + w, v - dy * 0.6)
            mask.lineTo(u + 0.25, v)
            mask.fill()
        }
        props.push({
            s,
            x: east(s) + l * Math.cos(a),
            z: north(s) + l * Math.sin(a),
            y: surfaceHeight(s, l) + lift,
            yaw: yaw + a,
            slope: batch === crowd ? grade(s) * Math.sign(l) : batch === barrier || batch === field ? grade(s) : 0,
            size,
            color,
            batch,
        })
    }

    mask.fillStyle = '#111'
    for (let s = 0; s < 19000; s += 6) {
        const stage = s % 1320
        const turn = bend(s)
        for (const d of both) {
            if (Math.sin(s * 0.086 + d) > 0.04) {
                plant(field, s, 9.62 * d)
            }
            if (stage < 108 || Math.abs(turn) > 0.0021 || stage > 1194) {
                plant(barrier, s, 10.96 * d, s % 24 < 12 ? 0xffffff : 0x733f99)
            }
            if (stage < 96 || (stage > 672 && stage < 735)) {
                plant(flag, s, 11.72 * d, bunting[(s / 6 + 1) % 5], 1, d < 0 ? Math.PI - 0.25 : -0.25)
            } else if (s % 24 === 0 && turn * d < -0.0032) {
                plant(arrow, s, 12.55 * d, 0xffffff, 1, d > 0 ? Math.PI : 0)
            }
            for (let k = 0; k < 3; k++) {
                const l = d * rng.range(k ? 25 : 14, k ? 98 : 32)
                const clearing = Math.cos(s * 0.032 + l * 0.043)
                if (clearing > 0.07 || (stage < 113 && Math.abs(l) < 37)) {
                    continue
                }
                plant(
                    rng.chance(0.65) ? cypress : pine,
                    s + rng.range(-3, 3),
                    l,
                    rng.chance(0.2) ? 0xfbb166 : 0xffffff,
                    rng.range(0.56, 1.76),
                )
            }
        }
        if (s % 216 === 0) {
            const d = s % 432 === 0 ? -1 : 1
            plant(envelope, s + 239, d * 102, bunting[(s / 216) % 5], 1.9, 0, 33 + rng.range(0, 30))
            plant(envelope, s + 312, d * 58, SUN, 1.18, 0, 31)
        }
    }
    for (let s = 0; s < 19000; s += 1320) {
        for (let i = 0; i < 5; i++) {
            plant(crowd, s + 12 + 16 * i, -14.5, 0xffffff, 1, Math.PI)
            plant(crowd, s + 650 + 16 * i, 14.5)
        }
    }
    for (let s = 920; s < 19000; s += 2388) {
        for (let j = 0; j < 6; j++) {
            plant(
                mill,
                s + j * 69,
                (s % 4776 === 920 ? 1 : -1) * (62 + 17 * Math.cos(j)),
                0xffffff,
                0.94 + 0.15 * Math.sin(j),
            )
        }
    }
    for (let s = 2028; s < 19000; s += 2640) {
        plant(arch, s, 0)
    }
    props.sort((a, b) => a.s - b.s)
    let first = 0
    return (distanceM: number) => {
        const cx = east(distanceM)
        // A restart may advance a tick before the next render.
        if ((props[first]?.s ?? 0) > distanceM) {
            first = 0
        }
        while ((props[first]?.s ?? Infinity) < distanceM - 60) {
            first++
        }
        for (let i = first; i < props.length; i++) {
            const p = props[i]
            if (!p || p.s > distanceM + 700) {
                break
            }
            const ds = p.s - distanceM
            if (p.batch === field && ds > 91) {
                continue
            }
            if ((p.batch === crowd || p.batch === barrier || p.batch === flag) && ds > 390) {
                continue
            }
            if (p.batch !== envelope && Math.abs(p.x - cx) > ds * 2 + 60) {
                continue
            }
            let batch = p.batch
            if (ds > 114) {
                if (batch === cypress) {
                    batch = spire
                }
                if (batch === pine) {
                    batch = shade
                }
            }
            batch.put(p.x, p.y, p.z, p.yaw, p.slope, p.color, p.size)
        }
        for (const batch of all) {
            batch.draw()
        }
    }
}
