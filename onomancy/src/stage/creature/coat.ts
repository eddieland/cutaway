import type { Vector3 } from 'three'
import { Color, Vector3 as V3 } from 'three'

import { clamp01, lerp, smoothstep } from '../core/rng.ts'
import type { CoatId } from '../looks/looks.ts'
import { nth } from './frame.ts'
import { MeshBuffer, blend, sheet, tone } from './mesh-buffer.ts'
import type { Skin } from './mesher.ts'
import type { Kit } from './parts.ts'
import { segments } from './parts.ts'
import type { Hold } from './skinning.ts'
import { newHold } from './skinning.ts'
import { tuft } from './tufts.ts'

/** What it wears: fur in shells and locks, feathers, or plates that overlap. */

/** Length of the coat, in the grown animal's meters. */
export const FUR_M: Record<CoatId, number> = {
    plush: 0.042,
    shaggy: 0.05,
    downy: 0.03,
    slick: 0,
    plated: 0,
    felt: 0.013,
}

export function groomAt(kit: Kit, p: Vector3, n: Vector3, hold: Hold, out: V3): V3 {
    const { head } = kit
    const { region } = hold
    const lie = kit.frame.figure.lie
    const face = region.head + region.muzzle
    const limb = region.limb + region.foot
    out.set(lie[0], lie[1], lie[2])
    out.multiplyScalar(1 - face - limb)
    // Away from the nose on the face, and down on the legs.
    const nose = head.nose.at
    const d = Math.hypot(p.x - nose.x, p.y - nose.y, p.z - nose.z) + 1e-4
    out.x += (face * (p.x - nose.x)) / d
    out.y += (face * (p.y - nose.y)) / d - 0.25 * face - limb
    out.z += (face * (p.z - nose.z - 0.1)) / d - 0.25 * limb
    out.addScaledVector(n, -out.dot(n))
    return out.lengthSq() < 1e-6 ? out.set(0, -1, 0) : out.normalize()
}

/** The same skin again and again, a little further out each time: the shader cuts hairs out of it. */
export function addShells(kit: Kit, from: { skin: Skin; hold: Hold[] }, extra: MeshBuffer, layers: number): MeshBuffer {
    const { painter, looks, life } = kit
    const out = new MeshBuffer(true)
    const long = FUR_M[looks.coat] * (1 + life.baby * 0.3)
    const color = new Color()
    const p = new V3()
    const n = new V3()
    const g = new V3()
    const at = new V3()
    const emit = (
        count: number,
        index: number[],
        read: (i: number) => { fur: number; hold: Hold; blush: number; grey: number; mark: number[] },
    ): void => {
        const map = new Int32Array(count).fill(-1)
        const rows: {
            p: V3
            n: V3
            g: V3
            color: Color
            mark: number[]
            fur: number
            hold: Hold
            blush: number
            grey: number
        }[] = []
        const lengths = new Float32Array(count)
        const seen = Array.from({ length: count }, (_, i) => {
            const r = read(i)
            lengths[i] = r.fur
            return { ...r, p: p.clone(), n: n.clone(), color: color.clone() }
        })
        const kept: number[] = []
        for (let t = 0; t < index.length; t += 3) {
            const corners = [0, 1, 2].map((c) => nth(index, t + c))
            if (corners.every((i) => lengths[i] < 0.1)) {
                continue
            }
            for (const i of corners) {
                if (map[i] < 0) {
                    map[i] = rows.length
                    const s = nth(seen, i)
                    rows.push({ ...s, g: groomAt(kit, s.p, s.n, s.hold, g).clone() })
                }
                kept.push(map[i])
            }
        }
        for (let layer = 1; layer <= layers; layer++) {
            const h = layer / layers
            const first = out.count
            for (const r of rows) {
                const length = long * r.fur
                at.copy(r.p)
                    .addScaledVector(r.n, length * h * 0.92 + 0.0015)
                    .addScaledVector(r.g, length * h * h * 0.75)
                at.y = Math.max(at.y, 0.003)
                out.add(at, r.n, r.color, r.hold, r.blush, r.grey, 0, 0)
                // Where the coat is short its hairs are thinner too.
                out.mark.push(...r.mark)
                // Squeezed along the lie of the coat, so that its noise comes out as streaks that run with it.
                const squeeze = r.p.dot(r.g) * 0.7
                out.root.push(
                    r.p.x - r.g.x * squeeze,
                    r.p.y - r.g.y * squeeze,
                    r.p.z - r.g.z * squeeze,
                    r.fur < 0.08 ? 1.6 : h,
                )
            }
            for (const i of kept) {
                out.index.push(first + i)
            }
        }
    }
    const { skin, hold: holds } = from
    emit(skin.position.length / 3, skin.index, (i) => {
        p.fromArray(skin.position, i * 3)
        n.fromArray(skin.normal, i * 3)
        painter.at(p, n, holds[i].region, color, 1)
        shade(kit, p, n, color)
        const mark = [color.r, color.g, color.b, painter.lastField]
        painter.at(p, n, holds[i].region, color, 0)
        shade(kit, p, n, color)
        return {
            fur: painter.furAt(p, holds[i].region),
            hold: holds[i],
            blush: painter.blushAt(p),
            grey: painter.greyAt(p, holds[i].region),
            mark,
        }
    })
    emit(extra.count, extra.index, (i) => {
        p.fromArray(extra.position, i * 3)
        n.fromArray(extra.normal, i * 3)
        color.fromArray(extra.color, i * 3)
        const hold = newHold()
        for (let k = 0; k < 4; k++) {
            hold.bone[k] = extra.bone[i * 4 + k]
            hold.share[k] = extra.share[i * 4 + k]
        }
        hold.region.body = 1
        return { fur: extra.mask[i * 4 + 3] * 0.8, hold, blush: 0, grey: 0.1, mark: [0, 0, 0, 0] }
    })
    return out
}

/** Darkens creases with a plum shade: how open the skin is, looked up in the clay itself. */
export function shade(kit: Kit, p: Vector3, n: Vector3, color: Color, deep = 1): void {
    const { clay } = kit.b
    let open = 0
    for (const h of [0.03, 0.08, 0.17]) {
        const d = clay.distance(p.x + n.x * h, p.y + n.y * h, p.z + n.z * h)
        open += clamp01(d / h)
    }
    // The ground is under everything.
    const floor = smoothstep(-0.05, 0.3, p.y) * 0.3 + 0.7
    const light = 1 - deep * (1 - clamp01(open / 3) ** 1.15 * (n.y < -0.2 ? floor : 1))
    color.r *= lerp(0.42, 1, light)
    color.g *= lerp(0.3, 1, light)
    color.b *= lerp(0.38, 1, light)
}

interface Spot {
    p: V3
    n: V3
    hold: Hold
}

/** Points over the skin, never closer together than `gap` says. */
function scatter(kit: Kit, skin: Skin, holds: Hold[], tries: number, gap: (p: V3, hold: Hold) => number): Spot[] {
    const { rng } = kit
    const area: number[] = []
    let total = 0
    const a = new V3()
    const b = new V3()
    const c = new V3()
    const u = new V3()
    for (let t = 0; t < skin.index.length; t += 3) {
        a.fromArray(skin.position, skin.index[t] * 3)
        b.fromArray(skin.position, skin.index[t + 1] * 3)
        c.fromArray(skin.position, skin.index[t + 2] * 3)
        total += u.subVectors(b, a).cross(c.clone().sub(a)).length()
        area.push(total)
    }
    const cellM = 0.05
    const grid = new Map<string, Spot[]>()
    const out: Spot[] = []
    for (let k = 0; k < tries; k++) {
        const want = rng.next() * total
        let lo = 0
        let hi = area.length - 1
        while (lo < hi) {
            const mid = (lo + hi) >> 1
            if (area[mid] < want) {
                lo = mid + 1
            } else {
                hi = mid
            }
        }
        let [s, t] = [rng.next(), rng.next()]
        if (s + t > 1) {
            s = 1 - s
            t = 1 - t
        }
        const [i0, i1, i2] = [skin.index[lo * 3], skin.index[lo * 3 + 1], skin.index[lo * 3 + 2]]
        const mixed = (list: number[]): V3 =>
            a
                .fromArray(list, i0 * 3)
                .multiplyScalar(1 - s - t)
                .addScaledVector(b.fromArray(list, i1 * 3), s)
                .addScaledVector(c.fromArray(list, i2 * 3), t)
                .clone()
        const p = mixed(skin.position)
        const hold = nth(holds, s > 0.5 ? i1 : t > 0.5 ? i2 : i0)
        const room = gap(p, hold)
        if (room <= 0) {
            continue
        }
        const reach = Math.ceil(room / cellM)
        const [x, y, z] = [p.x, p.y, p.z].map((q) => Math.floor(q / cellM))
        let free = true
        for (let i = -reach; i <= reach && free; i++) {
            for (let j = -reach; j <= reach && free; j++) {
                for (let l = -reach; l <= reach && free; l++) {
                    const others = grid.get(`${x + i},${y + j},${z + l}`)
                    free = !others?.some((o) => o.p.distanceToSquared(p) < room * room)
                }
            }
        }
        if (!free) {
            continue
        }
        const spot = { p, n: mixed(skin.normal).normalize(), hold }
        const key = `${x},${y},${z}`
        const cellSpots = grid.get(key)
        if (cellSpots) {
            cellSpots.push(spot)
        } else {
            grid.set(key, [spot])
        }
        out.push(spot)
    }
    return out
}

/** Locks for the shaggy, a ruff for the plush, feathers for the downy and plates for the plated. */
export function addCoat(kit: Kit, skin: Skin, holds: Hold[]): void {
    const { looks, painter, tufts, hard, rng, frame, head, life, detail } = kit
    const { paints } = painter
    if (looks.coat === 'slick' || looks.coat === 'felt') {
        return
    }
    const color = new Color()
    const groom = new V3()
    const colorOf = (s: Spot): Color => {
        painter.at(s.p, s.n, s.hold.region, color)
        shade(kit, s.p, s.n, color)
        return color
    }
    const chest = nth(frame.path, frame.path.length - 2)
    const ruffAt = (p: V3): number =>
        1 - smoothstep(0.5, 1.15, p.distanceTo(chest) / (frame.torsoM + head.radius * 0.4))
    const cheekAt = (p: V3): number => {
        const side = Math.abs(p.x - head.center.x) / (head.radius * head.wide)
        const y = (p.y - head.center.y) / head.radius
        const z = (p.z - head.center.z) / head.radius
        return (
            smoothstep(0.62, 0.85, side) *
            smoothstep(-0.85, -0.5, y) *
            (1 - smoothstep(-0.1, 0.25, y)) *
            smoothstep(-0.5, -0.1, z) *
            (1 - smoothstep(0.35, 0.6, z))
        )
    }
    const many = 0.35 + 0.65 * detail
    if (looks.coat === 'plush' || looks.coat === 'shaggy') {
        const shaggy = looks.coat === 'shaggy'
        const spots = scatter(kit, skin, holds, Math.round(2600 * many), (p, hold) => {
            const fur = painter.furAt(p, hold.region)
            const bush = Math.max(ruffAt(p) * (hold.region.head > 0.5 ? 0 : 1), cheekAt(p) * hold.region.head)
            const crown = smoothstep(0.75, 0.95, (p.y - head.center.y) / head.radius) * hold.region.head
            const want = shaggy ? fur * (0.75 + bush * 0.3) : Math.max(bush * 1.1 - 0.35, crown * 0.7 - 0.2) * fur
            return want < 0.3 ? 0 : lerp(0.09, 0.058, clamp01(want)) / Math.sqrt(many)
        })
        for (const s of spots) {
            const c = colorOf(s)
            groomAt(kit, s.p, s.n, s.hold, groom)
            groom.x += rng.range(-0.25, 0.25)
            groom.z += rng.range(-0.25, 0.25)
            const fur = painter.furAt(s.p, s.hold.region)
            const bush = Math.max(ruffAt(s.p), cheekAt(s.p) * s.hold.region.head)
            const long = (shaggy ? 0.11 : 0.085) * (0.6 + fur * 0.5 + bush * 0.55) * rng.range(0.75, 1.25)
            tuft(tufts, s.p, s.n, groom, long, long * (shaggy ? 0.23 : 0.2), tone(c, 0.8), tone(c, 1.18), s.hold, {
                lift: shaggy ? 0.42 : 0.5,
                droop: 0.35 + life.old * 0.25,
                blush: painter.blushAt(s.p),
                grey: painter.greyAt(s.p, s.hold.region),
            })
        }
        return
    }
    if (looks.coat === 'downy') {
        const spots = scatter(kit, skin, holds, Math.round(3600 * many), (p, hold) => {
            const fur = painter.furAt(p, hold.region)
            const face = hold.region.head + hold.region.muzzle
            return fur < 0.35 ? 0 : lerp(0.078, 0.054, face) / Math.sqrt(many)
        })
        for (const s of spots) {
            const c = colorOf(s)
            groomAt(kit, s.p, s.n, s.hold, groom)
            const face = clamp01(s.hold.region.head + s.hold.region.muzzle)
            const long = lerp(0.128, 0.072, face) * rng.range(0.85, 1.15) * (1 + 0.35 * ruffAt(s.p) * (1 - face))
            const pale = rng.chance(0.12) ? blend(c, paints.belly, 0.4) : tone(c, 1.1)
            tuft(tufts, s.p, s.n, groom, long, long * 0.3, tone(c, 0.82), pale, s.hold, {
                lift: 0.3,
                droop: 0.12,
                waist: 0.62,
                blunt: 1,
                ridge: 0.16,
                wind: 0.4,
                rows: 3,
                hairy: 0.6,
                blush: painter.blushAt(s.p),
                grey: painter.greyAt(s.p, s.hold.region),
            })
        }
        return
    }
    // Plates: big ones down the back that overlap toward the tail, small ones on the brow and the legs.
    const under = (s: V3): number => (kit.frame.figure.frontFirst ? s.z : -s.y)
    const spots = scatter(kit, skin, holds, Math.round(2600 * many), (p, hold) => {
        const face = hold.region.head + hold.region.muzzle + hold.region.beak
        const limb = hold.region.limb + hold.region.foot
        const fur = painter.furAt(p, hold.region)
        if (fur < 0.32 || limb > 0.5) {
            return 0
        }
        return lerp(lerp(0.15, 0.085, limb), 0.085, face) / Math.sqrt(many)
    }).filter(
        (s) =>
            under(s.n) < 0.42 &&
            !(s.hold.region.head > 0.5 && s.p.z > head.center.z + head.radius * 0.55 && s.p.y < head.center.y),
    )
    for (const s of spots) {
        const c = colorOf(s).clone()
        groomAt(kit, s.p, s.n, s.hold, groom)
        const face = clamp01(s.hold.region.head + s.hold.region.muzzle)
        const limb = clamp01(s.hold.region.limb + s.hold.region.foot)
        const size = lerp(lerp(0.155, 0.088, limb), 0.082, face) * rng.range(0.9, 1.12)
        const right = groom.clone().cross(s.n).normalize()
        const horned = blend(c, paints.horn, 0.1)
        const chipped = life.old > 0.2 && rng.chance(0.16 * life.old + 0.03)
        const rows = segments(kit, 4, 3)
        // A shield with a raised keel and a thick lower edge that catches the light.
        sheet(hard, rows, 6, false, (i, j) => {
            const t = i / rows
            const s1 = 1 - (j / 6) * 2
            const width =
                size * 0.72 * Math.sqrt(Math.max(0, 1 - Math.max(0, t * 1.25 - 0.35) ** 2.4)) * (0.78 + 0.22 * t)
            const long = size * (t * 1.75 - 0.6) * (chipped ? 0.8 : 1) - size * 0.2 * s1 * s1 * t
            const last = i === rows
            const rise = last ? -0.05 : 0.06 + 0.2 * t + 0.12 * (1 - Math.abs(s1)) - 0.16 * s1 ** 4
            const at = s.p
                .clone()
                .addScaledVector(groom, last ? long - size * 0.25 : long)
                .addScaledVector(right, s1 * width)
                .addScaledVector(s.n, size * rise)
            return {
                at,
                color: last ? tone(horned, 0.45) : tone(horned, 0.6 + 0.6 * t + 0.12 * (1 - Math.abs(s1))),
                hold: s.hold,
                gloss: last ? 0 : 0.7,
                blush: painter.blushAt(s.p) * 0.6,
                grey: painter.greyAt(s.p, s.hold.region) * 0.6,
            }
        })
    }
}
