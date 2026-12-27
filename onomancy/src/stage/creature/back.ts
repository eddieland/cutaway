import type { Vector3 } from 'three'
import { Color } from 'three'

import { clamp01, lerp, smoothstep } from '../core/rng.ts'
import { v3 } from './frame.ts'
import { blend, holdTwo, sheet, tone, tube } from './mesh-buffer.ts'
import type { Kit } from './parts.ts'
import { curve, holdAt, onSkin, segments } from './parts.ts'
import { cell, noise3 } from './sdf.ts'
import type { Hold } from './skinning.ts'
import { tuft } from './tufts.ts'

/** What grows, sits or shines on a back, and the skirts of something that floats. */

interface Spot {
    at: Vector3
    normal: Vector3
    hold: Hold
    /** 0 at the front of the back to 1 at the rear. */
    t: number
    across: number
}

const spotOn = (kit: Kit, t: number, across: number): Spot => {
    // A ray far out to the side can miss a thin animal: come in until it does not.
    for (let s = across; ; s *= 0.6) {
        const ray = kit.frame.backRay(t, s)
        const { at, normal } = onSkin(kit, ray.from, ray.dir)
        if (Math.abs(kit.b.clay.distance(at.x, at.y, at.z)) < 0.01 || Math.abs(s) < 0.02) {
            return { at, normal, hold: holdAt(kit, at), t, across: s }
        }
    }
}

const shuffled = (kit: Kit, count: number, spread: number, front = 0.02, rear = 0.95): Spot[] =>
    Array.from({ length: count }, (_, i) =>
        spotOn(kit, lerp(front, rear, (i + kit.rng.range(0.1, 0.9)) / count), kit.rng.range(-spread, spread)),
    )

/** Two directions along the skin. */
function axes(normal: Vector3): { right: Vector3; ahead: Vector3 } {
    const right = v3(0, 1, 0.001).cross(normal)
    if (right.lengthSq() < 0.05) {
        right.set(1, 0, 0).addScaledVector(normal, -normal.x)
    }
    right.normalize()
    return { right, ahead: right.clone().cross(normal) }
}

export function addBack(kit: Kit): void {
    const { looks, life } = kit
    const grown = lerp(0.42, 1, smoothstep(0, 0.6, life.age))
    switch (looks.back) {
        case 'none': {
            return
        }
        case 'moss': {
            moss(kit, grown)
            return
        }
        case 'caps': {
            caps(kit, grown)
            return
        }
        case 'shell': {
            shell(kit)
            return
        }
        case 'quills': {
            quills(kit, grown)
            return
        }
        case 'stones': {
            stones(kit, grown)
            return
        }
        case 'crystals': {
            crystals(kit, grown)
            return
        }
        case 'blooms': {
            blooms(kit, grown)
            return
        }
        case 'fins': {
            fins(kit, grown)
            return
        }
        case 'mane': {
            mane(kit, grown)
        }
    }
}

/** A lumpy ball, flat side in the skin. */
function boulder(
    kit: Kit,
    spot: Spot,
    size: [number, number, number],
    sink: number,
    color: (up: number, noise: number) => Color,
    gloss: number,
    rough: number,
    salt: number,
): void {
    const rows = segments(kit, 9, 6)
    const cols = segments(kit, 12, 8)
    const { right, ahead } = axes(spot.normal)
    sheet(kit.hard, rows, cols, true, (i, j) => {
        const polar = (1 - i / rows) * Math.PI
        const a = (j / cols) * Math.PI * 2
        const d = [Math.sin(polar) * Math.cos(a), Math.cos(polar), Math.sin(polar) * Math.sin(a)] as const
        const n = noise3(d[0] * 1.9 + salt, d[1] * 1.9, d[2] * 1.9 + salt * 0.7)
        const lump = 1 + (n - 0.5) * rough
        const at = spot.at
            .clone()
            .addScaledVector(right, d[0] * size[0] * lump)
            .addScaledVector(ahead, d[2] * -size[2] * lump)
            .addScaledVector(spot.normal, d[1] * size[1] * lump + size[1] * sink)
        return { at, color: color(d[1], n), hold: spot.hold, gloss }
    })
}

function moss(kit: Kit, grown: number): void {
    const { rng, tufts, painter } = kit
    const greens = ['#5f8f3e', '#7fa63f', '#44762f', '#93b34a'].map((hex) => new Color(hex))
    const wide = 0.72
    const patches = shuffled(kit, segments(kit, 13, 7), wide)
    for (const [k, patch] of patches.entries()) {
        // A cushion of moss, then blades standing out of it.
        const s = rng.range(0.07, 0.13) * grown
        const green = greens[k % 4]
        boulder(
            kit,
            patch,
            [s * 1.25, s * 0.62, s * 1.15],
            0.05,
            (up, n) => tone(green, 0.45 + 0.4 * clamp01(up + 0.3) + (n - 0.5) * 0.7),
            0,
            0.7,
            k * 3.1,
        )
        const { right, ahead } = axes(patch.normal)
        const blades = segments(kit, 20, 9)
        for (let i = 0; i < blades; i++) {
            const a = i * 2.399
            const r = Math.sqrt((i + 0.5) / blades)
            const lean = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(ahead, Math.sin(a))
            const root = patch.at
                .clone()
                .addScaledVector(lean, r * s * 1.05)
                .addScaledVector(patch.normal, s * 0.6 * Math.sqrt(1 - r * r * 0.8))
            const n = patch.normal.clone().addScaledVector(lean, r).normalize()
            const c = greens[(i + k) % 4]
            tuft(tufts, root, n, lean, s * rng.range(0.4, 0.75), s * 0.13, tone(c, 0.7), tone(c, 1.35), patch.hold, {
                lift: 0.95,
                droop: 0.1,
                hairy: 0,
                rows: 2,
            })
        }
    }
    // A few sprouts that have come up on their own.
    for (const spot of shuffled(kit, 5, 0.4, 0.1, 0.8)) {
        sprout(kit, spot, rng.range(0.13, 0.22) * grown, greens[1], painter.paints.accent, rng.chance(0.5))
    }
}

/** A stem with two leaves, and sometimes a bud. */
function sprout(kit: Kit, spot: Spot, long: number, green: Color, accent: Color, bud: boolean): void {
    const { rng, tufts, skin } = kit
    const bow = v3(rng.range(-0.4, 0.4), 0, rng.range(-0.5, 0.1))
    const top = spot.at
        .clone()
        .addScaledVector(spot.normal, long)
        .addScaledVector(bow, long * 0.5)
    const path = curve(
        [
            spot.at.clone().addScaledVector(spot.normal, -0.01),
            spot.at
                .clone()
                .lerp(top, 0.5)
                .addScaledVector(bow, -long * 0.12),
            top,
        ],
        5,
    )
    tube(
        skin,
        path,
        5,
        (t) => [0.009 * (1.2 - t * 0.5), 0.009 * (1.2 - t * 0.5)],
        (t) => ({ color: tone(green, 0.6 + 0.4 * t), hold: spot.hold, wind: t }),
    )
    const { right } = axes(spot.normal)
    for (const side of [1, -1]) {
        const out = right.clone().multiplyScalar(side)
        tuft(tufts, top, spot.normal, out, long * 0.55, long * 0.17, tone(green, 0.8), tone(green, 1.4), spot.hold, {
            lift: 0.55,
            droop: 0.3,
            waist: 0.5,
            hairy: 0,
            ridge: -0.25,
        })
    }
    if (bud) {
        boulder(
            kit,
            { ...spot, at: top.clone().addScaledVector(spot.normal, 0.012) },
            [0.02, 0.028, 0.02],
            0,
            (up) => blend(accent, green, clamp01(-up)),
            0.2,
            0.1,
            2,
        )
    }
}

function caps(kit: Kit, grown: number): void {
    const { rng, hard, painter, skin, looks } = kit
    const { paints } = painter
    const cream = blend(paints.belly, new Color('#f7ead0'), 0.7)
    const top = looks.seed % 3 === 0 ? blend(paints.accent, new Color('#c8472e'), 0.4) : paints.accent
    const spots = shuffled(kit, segments(kit, 11, 7), 0.55)
    // One big one, with the rest around it.
    for (const [k, spot] of spots.entries()) {
        const size = (k === 3 ? 0.2 : rng.range(0.05, 0.12)) * grown
        const tall = size * rng.range(0.9, 1.7)
        const up = spot.normal
            .clone()
            .lerp(v3(0, 1, 0), 0.6)
            .add(v3(rng.range(-0.2, 0.2), 0, rng.range(-0.2, 0.2)))
            .normalize()
        const end = spot.at.clone().addScaledVector(up, tall)
        const bend = spot.at.clone().addScaledVector(spot.normal, tall * 0.5)
        const path = curve([spot.at.clone().addScaledVector(spot.normal, -0.02), bend, end], 6)
        tube(
            skin,
            path,
            segments(kit, 8, 5),
            (t) => {
                const a = size * (0.26 - 0.12 * Math.sin(t * Math.PI) + 0.08 * (1 - t))
                return [a, a]
            },
            (t) => ({ color: tone(cream, 0.6 + 0.35 * (1 - t)), hold: spot.hold }),
        )
        const { right, ahead } = axes(up)
        const rows = segments(kit, 9, 7)
        const cols = segments(kit, 14, 9)
        const flat = rng.range(0.55, 0.95)
        sheet(hard, rows, cols, true, (i, j) => {
            const t = i / rows
            const a = (j / cols) * Math.PI * 2
            // From the stem out along the gills, round the lip, and over the top.
            const under = t < 0.35
            const s = under ? t / 0.35 : 1 - (t - 0.35) / 0.65
            const wave = 1 + 0.07 * Math.sin(a * 3 + k) + 0.03 * Math.sin(a * 5)
            const r = size * (under ? 0.12 + 0.9 * s : Math.sin((s * Math.PI) / 2) * 1.02) * wave
            const h = under ? -0.06 - 0.2 * s * s : Math.cos((s * Math.PI) / 2) * flat - 0.26 * s ** 6
            const at = end
                .clone()
                .addScaledVector(right, Math.cos(a) * r)
                .addScaledVector(ahead, Math.sin(a) * r)
                .addScaledVector(up, h * size)
            const dot =
                cell(Math.round((a * 6) / Math.PI / Math.max(0.25, 1 - s * 0.2)), Math.floor(s * 4), k, 3) > 0.72
            const over = dot && s < 0.95 && !under ? cream : blend(top, paints.dark, 0.32 * s ** 3)
            const gill = tone(cream, 0.52 + 0.2 * Math.abs(Math.sin(a * 9)))
            return { at, color: under ? gill : over, hold: spot.hold, gloss: under ? 0 : 0.55 }
        })
    }
}

/** A dome of worn plates that it has been growing since it was small. */
function shell(kit: Kit): void {
    const { frame, hard, painter, looks, tufts, rng, life } = kit
    const { paints } = painter
    const rows = segments(kit, 22, 12)
    const cols = segments(kit, 30, 18)
    const color = blend(paints.mark, paints.accent, 0.18)
    const seam = blend(paints.dark, paints.mark, 0.25)
    const rim = blend(paints.horn, paints.accent, 0.25)
    const middle = spotOn(kit, 0.52, 0)
    const front = spotOn(kit, 0.06, 0)
    const rear = spotOn(kit, 0.98, 0)
    const long = front.at.distanceTo(rear.at) * 0.56
    const wide = frame.torsoM * 1.12
    const high = frame.torsoM * (0.5 + 0.35 * looks.shape.round) * lerp(0.6, 1, smoothstep(0, 0.6, life.age))
    const { right, ahead } = axes(middle.normal)
    const base = middle.at.clone().addScaledVector(middle.normal, -frame.torsoM * 0.42)
    const total = high + frame.torsoM * 0.42
    sheet(hard, rows, cols, true, (i, j) => {
        const a = (j / cols) * Math.PI * 2
        // Rows 0 to 3 are the rolled edge; the rest climb to the top.
        const lip = Math.min(1, i / 3)
        const s = i < 3 ? 1 : 1 - (i - 3) / (rows - 3)
        const polar = (s * Math.PI) / 2
        const x = Math.sin(polar) * Math.cos(a)
        const z = Math.sin(polar) * Math.sin(a)
        // Scutes: a ring of big ones around a spine of three, each domed, with a groove between.
        const v = z * 2.6
        const f = scute(x * 2.2, v)
        const swell = i < 3 ? 0 : 0.085 * smoothstep(0, 0.55, f.depth) * frame.torsoM
        const flare = i < 3 ? 1.03 + 0.07 * Math.sin(lip * Math.PI) : 1
        const at = base
            .clone()
            .addScaledVector(right, x * wide * flare)
            .addScaledVector(ahead, -z * long * flare)
            .addScaledVector(middle.normal, Math.cos(polar) * total * 0.98 + swell - (i < 3 ? (1 - lip) * 0.07 : 0))
        const ring = 0.86 + 0.14 * Math.sin(f.depth * 26)
        const plate = blend(color, rim, smoothstep(0.35, 0.95, f.depth) * 0.75)
        const c = i < 3 ? tone(rim, 0.55 + 0.4 * lip) : blend(seam, tone(plate, ring), smoothstep(0.02, 0.16, f.depth))
        return { at, color: c, hold: holdAt(kit, at), gloss: i < 3 ? 0.3 : 0.55 * smoothstep(0.05, 0.3, f.depth) }
    })
    // Something is growing in the seams.
    const green = new Color('#7fa63f')
    for (let k = 0; k < segments(kit, 16, 6); k++) {
        const spot = spotOn(kit, rng.range(0.05, 0.2) + (k % 2) * 0.75, rng.range(-0.8, 0.8))
        tuft(tufts, spot.at, spot.normal, v3(0, 0, -1), 0.09, 0.016, tone(green, 0.7), green, spot.hold, {
            lift: 0.9,
            hairy: 0,
        })
    }
}

/** Distance into the nearest plate of a hexagonal pattern: 0 on a seam, 1 in the middle. */
function scute(x: number, y: number): { depth: number } {
    const h = Math.sqrt(3)
    const fold = (px: number, py: number): number => {
        const ax = Math.abs(px - Math.round(px))
        const ay = Math.abs(py - h * Math.round(py / h))
        return Math.max(ax, ax * 0.5 + (ay * h) / 2)
    }
    const d = Math.min(fold(x, y), fold(x + 0.5, y + h / 2))
    return { depth: clamp01(1 - d / 0.5) }
}

function quills(kit: Kit, grown: number): void {
    const { rng, hard, painter } = kit
    const { paints } = painter
    const count = segments(kit, 46, 20)
    for (const spot of shuffled(kit, count, 0.75)) {
        const long =
            rng.range(0.16, 0.34) *
            grown *
            (1 - 0.35 * Math.abs(spot.across)) *
            (0.75 + 0.5 * Math.sin(spot.t * Math.PI))
        const back = v3(0, -0.15, -1)
        const dir = spot.normal
            .clone()
            .multiplyScalar(0.85)
            .addScaledVector(back, 0.75)
            .add(v3(rng.range(-0.12, 0.12), 0, 0))
            .normalize()
        const root = spot.at.clone().addScaledVector(spot.normal, -0.015)
        const mid = root
            .clone()
            .addScaledVector(dir, long * 0.55)
            .addScaledVector(spot.normal, long * 0.07)
        const tip = root.clone().addScaledVector(dir, long)
        const thick = 0.0135 * (0.7 + grown * 0.5)
        tube(
            hard,
            curve([root, mid, tip], 5),
            segments(kit, 5, 4),
            (t) => {
                const a = thick * (0.7 + 0.5 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)) * (1 - t ** 3 * 0.95)
                return [a, a]
            },
            (t) => {
                const band = Math.sin(t * 11 + 0.6) > 0.1
                const c =
                    t > 0.86
                        ? paints.dark
                        : band
                          ? blend(paints.belly, paints.horn, 0.3)
                          : blend(paints.mark, paints.dark, 0.35)
                return { color: tone(c, 0.7 + 0.35 * t), hold: spot.hold, gloss: 0.6 }
            },
        )
    }
}

function stones(kit: Kit, grown: number): void {
    const { rng, painter, frame } = kit
    const { paints } = painter
    const greys = ['#8d8a86', '#a59a8c', '#7a7f86', '#b3a58f'].map((hex) => blend(new Color(hex), paints.base, 0.16))
    const lichen = new Color('#b7b24e')
    const paint =
        (grey: Color, salt: number) =>
        (up: number, n: number): Color =>
            blend(
                tone(grey, 0.5 + 0.55 * clamp01(up * 0.6 + 0.5) + (n - 0.5) * 0.4),
                lichen,
                smoothstep(0.62, 0.7, n + up * 0.12 + (salt % 2) * 0.05) * 0.8,
            )
    for (const [k, spot] of shuffled(kit, 9, 0.65).entries()) {
        const s = rng.range(0.055, 0.12) * grown * (0.7 + frame.torsoM)
        boulder(kit, spot, [s * 1.25, s * 0.85, s], 0.25, paint(greys[k % 4], k), 0.15, 0.75, k * 5.3 + 1)
    }
    // Somebody has stacked a few of them.
    const base = spotOn(kit, 0.34, 0.03)
    const at = base.at.clone()
    let s = 0.155 * grown * (0.7 + frame.torsoM)
    for (let k = 0; k < 4; k++) {
        at.y += s * (k === 0 ? 0.28 : 0.5)
        const spot = {
            ...base,
            at: at.clone().add(v3(rng.range(-0.18, 0.18) * s, 0, rng.range(-0.18, 0.18) * s)),
            normal: v3(rng.range(-0.12, 0.12), 1, rng.range(-0.12, 0.12)).normalize(),
        }
        boulder(kit, spot, [s * 1.15, s * 0.6, s], 0, paint(greys[(k + 1) % 4], k + 3), 0.2, 0.42, k * 7.7 + 2)
        at.y += s * 0.42
        s *= 0.7
    }
}

function crystals(kit: Kit, grown: number): void {
    const { rng, hard, painter } = kit
    const { paints } = painter
    const clear = blend(paints.accent, new Color('#ffffff'), 0.25)
    const heart = blend(paints.accent, paints.mark, 0.45)
    const clusters = shuffled(kit, segments(kit, 6, 4), 0.35)
    for (const [k, spot] of clusters.entries()) {
        const { right, ahead } = axes(spot.normal)
        const main = (k === 2 ? 0.36 : rng.range(0.15, 0.26)) * grown
        for (let i = 0; i < 5; i++) {
            const a = i * 2.2 + k
            const off = i === 0 ? 0 : 1
            const lean = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(ahead, Math.sin(a))
            const dir = spot.normal
                .clone()
                .addScaledVector(lean, off * 0.55)
                .add(v3(0, 0.1, -0.3))
                .normalize()
            const long = main * (off ? rng.range(0.35, 0.7) : 1)
            const r = long * rng.range(0.15, 0.2) + 0.006
            const root = spot.at
                .clone()
                .addScaledVector(lean, off * main * 0.15)
                .addScaledVector(dir, -0.03)
            const sides = 6
            const u = dir
                .clone()
                .cross(v3(0.3, 0.1, 1))
                .normalize()
            const w = u.clone().cross(dir).normalize()
            const skew = rng.range(-0.35, 0.35)
            // Each face has its own corners, so that every edge is sharp.
            for (let f = 0; f < sides; f++) {
                const corner = (j: number, t: number): Vector3 => {
                    const b = ((f + j) / sides) * Math.PI * 2 + a
                    const at = t > 0.99 ? 0.02 : t > 0.7 ? 1 : 0.72
                    const h = t > 0.99 ? 1 : t > 0.7 ? 0.74 + skew * 0.16 * Math.cos(b) : t
                    return root
                        .clone()
                        .addScaledVector(dir, long * h)
                        .addScaledVector(u, Math.cos(b) * r * at)
                        .addScaledVector(w, -Math.sin(b) * r * at)
                }
                const glint = cell(f, i, k, 7)
                for (const [from, to] of [
                    [0, 0.8],
                    [0.8, 1],
                ]) {
                    sheet(hard, 1, 1, false, (row, col) => ({
                        at: corner(col, row === 0 ? from : to),
                        color: tone(
                            blend(heart, clear, row === 0 && from === 0 ? 0 : 0.6 + 0.4 * glint),
                            0.75 + 0.5 * glint,
                        ),
                        hold: spot.hold,
                        gloss: 1,
                    }))
                }
            }
        }
    }
}

function blooms(kit: Kit, grown: number): void {
    const { rng, painter, tufts } = kit
    const { paints } = painter
    const greens = ['#5f8f3e', '#7fa63f', '#44762f'].map((hex) => new Color(hex))
    const petals = [
        paints.accent,
        blend(paints.accent, new Color('#ffffff'), 0.55),
        blend(paints.belly, paints.accent, 0.3),
    ]
    const heart = new Color('#f4c542')
    for (const spot of shuffled(kit, segments(kit, 34, 14), 0.7)) {
        const { right, ahead } = axes(spot.normal)
        const a = rng.range(0, 6.3)
        const out = right.multiplyScalar(Math.cos(a)).addScaledVector(ahead, Math.sin(a))
        const g = greens[rng.int(0, 2)]
        const long = rng.range(0.08, 0.15) * grown
        tuft(tufts, spot.at, spot.normal, out, long, long * 0.28, tone(g, 0.6), tone(g, 1.3), spot.hold, {
            lift: 0.4,
            droop: 0.25,
            waist: 0.45,
            hairy: 0,
            ridge: -0.3,
        })
    }
    for (const [k, spot] of shuffled(kit, segments(kit, 13, 7), 0.55).entries()) {
        const size = (k === 4 ? 0.12 : rng.range(0.05, 0.085)) * grown
        const n = spot.normal
            .clone()
            .lerp(v3(0, 1, 0.35), 0.4)
            .add(v3(rng.range(-0.25, 0.25), 0, rng.range(-0.2, 0.3)))
            .normalize()
        const at = spot.at.clone().addScaledVector(spot.normal, size * 0.5)
        const { right, ahead } = axes(n)
        const color = petals[k % 3]
        const count = 5 + (k % 3)
        for (const ring of k === 4 ? [1, 0.62] : [1]) {
            for (let i = 0; i < count; i++) {
                const a = ((i + (ring < 1 ? 0.5 : 0)) / count) * Math.PI * 2 + k
                const out = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(ahead, Math.sin(a))
                tuft(
                    tufts,
                    at,
                    n,
                    out,
                    size * ring,
                    size * ring * 0.36,
                    tone(color, 0.62),
                    tone(color, 1.12),
                    spot.hold,
                    {
                        lift: 0.42 / ring,
                        droop: 0.12,
                        waist: 0.62,
                        blunt: 1,
                        hairy: 0,
                        ridge: -0.22,
                        wind: 0.7,
                    },
                )
            }
        }
        boulder(
            kit,
            { ...spot, at: at.clone().addScaledVector(n, size * 0.12), normal: n },
            [size * 0.24, size * 0.18, size * 0.24],
            0,
            (up, m) => tone(heart, 0.6 + 0.4 * up + (m - 0.5) * 0.5),
            0.1,
            0.3,
            k,
        )
    }
}

/** One sail down the whole back, held up by ribs, with a scalloped edge and a bite out of it. */
function fins(kit: Kit, grown: number): void {
    const { skin, painter, frame, rng } = kit
    const { paints } = painter
    const ribs = rng.int(6, 8)
    const cols = ribs * segments(kit, 5, 3)
    const rows = segments(kit, 7, 5)
    const tall = (0.2 + 0.24 * frame.torsoM) * grown * rng.range(0.85, 1.25)
    const peak = rng.range(0.3, 0.6)
    const line = Array.from({ length: cols + 1 }, (_, k) => spotOn(kit, 0.01 + (k / cols) * 0.95, 0))
    const bitten = rng.range(0.35, 0.8)
    const root = blend(paints.accent, paints.base, 0.35)
    const tip = blend(paints.accent, paints.mark, 0.35)
    for (const side of [1, -1]) {
        sheet(skin, rows, cols, false, (i, j) => {
            const h = i / rows
            const k = side > 0 ? j : cols - j
            const s = k / cols
            const here = line[k]
            const flow = line[Math.min(cols, k + 1)].at
                .clone()
                .sub(line[Math.max(0, k - 1)].at)
                .normalize()
            const across = here.normal.clone().cross(flow).normalize()
            const rib = Math.abs(Math.cos(s * ribs * Math.PI)) ** 6
            const crest =
                s < peak
                    ? Math.sin(((s / peak) * Math.PI) / 2) ** 0.8
                    : Math.cos((((s - peak) / (1 - peak)) * Math.PI) / 2) ** 0.7
            const scallop = 0.72 + 0.28 * Math.abs(Math.cos(s * ribs * Math.PI)) ** 0.8
            const bite = 1 - 0.5 * Math.max(0, 1 - Math.abs(s - bitten) / 0.035)
            const high = tall * (0.12 + 0.88 * crest) * scallop * bite
            const thick = (0.004 + 0.012 * rib) * (1 - h * 0.7) + 0.02 * (1 - h) ** 6
            const at = here.at
                .clone()
                .addScaledVector(here.normal, h * high - 0.025)
                .addScaledVector(flow, h * h * high * 0.55)
                .addScaledVector(across, -side * thick * (i === rows ? 0 : 1))
            const web = blend(root, tip, smoothstep(0.1, 0.9, h))
            const color = blend(tone(web, 0.82 + 0.3 * h), blend(paints.mark, paints.dark, 0.2), rib * 0.75)
            return { at, color, hold: here.hold, wind: h * 0.5 }
        })
    }
}

function mane(kit: Kit, grown: number): void {
    const { rng, tufts, painter, head, frame, looks } = kit
    const { paints } = painter
    const { frontFirst } = frame.figure
    const color = looks.seed % 2 === 0 ? paints.mark : blend(paints.accent, paints.mark, 0.2)
    const R = head.radius
    const lay = frontFirst ? v3(0, -1, -0.35) : v3(0, -0.35, -1)
    const lock = (at: Vector3, normal: Vector3, hold: Hold, long: number): void => {
        const c = tone(color, rng.range(0.8, 1.2))
        const flow = lay.clone().add(v3(normal.x * 1.1 + rng.range(-0.3, 0.3), normal.x === 0 ? 0 : -0.35, 0))
        tuft(tufts, at, normal, flow, long * rng.range(0.75, 1.2), long * 0.2, tone(c, 0.62), tone(c, 1.35), hold, {
            lift: 0.5,
            droop: 0.42,
            rows: 4,
            wind: 1.5,
        })
    }
    // Over the crown and down the back of the head, falling forward between the ears.
    const crown = segments(kit, 46, 20)
    for (let k = 0; k < crown; k++) {
        const s = rng.next()
        const turn = rng.range(-0.5, 0.5)
        const up = lerp(1, 2.75, s)
        const { at, normal } = head.anchor(turn * (0.4 + s), up)
        if (s < 0.18) {
            const c = tone(color, rng.range(0.85, 1.2))
            tuft(
                tufts,
                at,
                normal,
                v3(turn, -0.5, 1),
                R * 0.6 * grown,
                R * 0.08,
                tone(c, 0.7),
                tone(c, 1.3),
                holdAt(kit, at),
                {
                    lift: 0.75,
                    droop: 0.4,
                    rows: 4,
                },
            )
        } else {
            lock(at, normal, holdAt(kit, at), R * 0.62 * grown)
        }
    }
    const back = segments(kit, 96, 34)
    for (let k = 0; k < back; k++) {
        const t = (k / back) ** 1.3 * 0.75
        const spot = spotOn(kit, t, rng.bell() * 0.42)
        lock(spot.at, spot.normal, spot.hold, (0.12 + 0.28 * frame.torsoM) * (1.15 - t) * grown)
    }
}

/** Skirts: two ruffled layers that hang from the middle of a floating body, and ribbons under them. */
export function addSkirt(kit: Kit): void {
    const { frame, skin, painter, rng, looks } = kit
    const { skirts, skirtRing } = frame
    if (skirts.length === 0) {
        return
    }
    const { paints } = painter
    const { center, radius: B, fall } = skirtRing
    const count = skirts.length
    const bones = (a: number, t: number): Hold => {
        // Between two chains around, at one height: the nearest three of the four bones that are there.
        const f = ((a / (Math.PI * 2)) * count + count) % count
        const i = Math.floor(f) % count
        const share = f - Math.floor(f)
        const h = clamp01(t) * 3 - 0.4
        const j = Math.max(0, Math.min(2, Math.floor(h)))
        const down = clamp01(h - j)
        const next = Math.min(2, j + 1)
        const [x, y] = [skirts[i], skirts[(i + 1) % count]]
        return {
            ...holdTwo(x[j], y[j], share),
            bone: [x[j], y[j], x[next], y[next]],
            share: [(1 - share) * (1 - down), share * (1 - down), (1 - share) * down, share * down],
        }
    }
    const lobes = rng.int(5, 8)
    const pointed = looks.shape.round < 0.5
    const { base, belly, mark, accent } = paints
    const layer = (
        size: number,
        from: number,
        to: number,
        depth: number,
        color: (t: number, fold: number, a: number) => Color,
        turn: number,
    ): void => {
        const rows = segments(kit, 12, 7)
        const cols = segments(kit, 56, 32)
        // Down the outside, round the hem, and back up the inside.
        sheet(skin, rows * 2, cols, true, (i, j) => {
            const inside = i > rows
            const t = inside ? 2 - i / rows : i / rows
            const a = -(j / cols) * Math.PI * 2 + turn
            const wave = Math.cos(a * lobes)
            const fold = wave * smoothstep(0.15, 1, t)
            // Each lobe hangs lower than the gap beside it, and the back trails.
            const lobe = pointed
                ? 0.34 * (1 - Math.abs(Math.sin((a * lobes) / 2))) ** 1.2
                : 0.2 * Math.sqrt(0.5 + 0.5 * wave)
            const trail = 0.16 * (1 - Math.cos(a)) * 0.5
            const long = lerp(from, to, t) + (lobe + trail) * t * t * (to - from)
            const flare = lerp(0.8, 1.3, Math.sin(t * Math.PI * 0.55)) - 0.1 * t ** 6
            const r = B * size * (flare + fold * depth) - (inside ? 0.014 : 0)
            const at = v3(center.x + Math.sin(a) * r, center.y - fall * long, center.z + Math.cos(a) * r - 0.12 * t * t)
            const vein = 1 - 0.16 * smoothstep(0.9, 1, Math.abs(Math.cos((a * lobes) / 2))) * t
            const c = tone(color(t, fold, a), vein * lerp(0.84, 1.06, 0.5 + fold * 0.5))
            return {
                at,
                color: inside ? tone(blend(c, paints.dark, 0.5), 0.8) : c,
                hold: bones(a, long),
                wind: t * 0.5,
            }
        })
    }
    const glow = blend(accent, belly, 0.35)
    // The outer one starts as more of the same animal, pale in front and all, and only then turns into cloth.
    const outer = (t: number, fold: number, a: number): Color => {
        const front = smoothstep(0.45, 0.8, Math.cos(a)) * (1 - smoothstep(0.2, 0.75, t))
        const cloth = blend(blend(base, belly, front * 0.9), mark, smoothstep(0.35, 0.85, t) * 0.7)
        return blend(cloth, glow, smoothstep(0.82, 1, t + fold * 0.05) * 0.9)
    }
    layer(1, -0.42, 0.55, 0.05, outer, 0)
    layer(
        0.82,
        0.05,
        0.86,
        0.09,
        (t) => blend(blend(mark, base, 0.35), glow, smoothstep(0.25, 1, t) * 0.85),
        Math.PI / lobes,
    )
    // Ribbons that trail below everything.
    for (let k = 0; k < 6; k++) {
        const a = ((k + 0.5) / 6) * Math.PI * 2 + rng.range(-0.3, 0.3)
        const chain = skirts[Math.round((((a / (Math.PI * 2)) % 1) + 1) * count) % count]
        const r = B * 0.6
        const long = fall * rng.range(1.35, 1.9)
        const points = Array.from({ length: 5 }, (_, i) => {
            const t = i / 4
            return v3(
                Math.sin(a + t * 0.5) * r * (1 + t * 0.35) + Math.sin(t * 6 + k) * 0.05,
                center.y - 0.05 - Math.min(long, center.y - 0.1 - 0.03 * k) * t,
                center.z + Math.cos(a + t * 0.5) * r * (1 + t * 0.2) - 0.16 * t * t,
            )
        })
        tube(
            skin,
            curve(points, segments(kit, 14, 8)),
            6,
            (t) => {
                const w = 0.05 * (1 - t * 0.35) * (0.88 + 0.16 * Math.sin(t * 19 + k)) * Math.sqrt(1.02 - t ** 6)
                return [w, w * 0.8]
            },
            (t) => ({
                color: blend(blend(mark, base, 0.3), k % 2 === 0 ? accent : belly, smoothstep(0.3, 0.9, t)),
                hold: holdTwo(
                    chain[Math.min(2, Math.floor(t * 3))],
                    chain[Math.min(2, Math.floor(t * 3) + 1)],
                    (t * 3) % 1,
                ),
                wind: t,
            }),
        )
    }
}
