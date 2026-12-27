import type { Color, Vector3 } from 'three'

import { lerp, smoothstep } from '../core/rng.ts'
import type { Build } from './frame.ts'
import { nth, v3 } from './frame.ts'
import { blend, holdAlong, holdOne, tone, tube } from './mesh-buffer.ts'
import type { Kit } from './parts.ts'
import { curve, segments } from './parts.ts'

/** Parts that several plans grow in their own ways. Each one hangs from a chain of bones, and `trailing.ts` moves it. */

/** Bones along some points, for something that trails or stands up. The last point is where it ends, and has no bone. */
export function chainOf(b: Build, name: string, parent: number, points: readonly Vector3[]): number[] {
    let from = parent
    return points.slice(0, -1).map((point, i) => (from = b.joint(`${name}-${i}`, from, point)))
}

/** The points that a leaf or a feeler goes through, from its root out and up. `droop` bends its end down again. */
export function stalk(root: Vector3, out: Vector3, long: number, lean: number, droop: number, steps = 3): Vector3[] {
    return Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps
        return root
            .clone()
            .addScaledVector(out, long * (lean * t + droop * 0.55 * t * t))
            .add(v3(0, long * (t * Math.sqrt(Math.max(0.1, 1 - lean * lean)) - droop * 0.62 * t ** 3), 0))
    })
}

export type LeafShape = 'broad' | 'strap' | 'toothed' | 'round'

const WIDTH: Record<LeafShape, (t: number) => number> = {
    broad: (t) => Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) ** 0.75,
    strap: (t) => (0.55 + 0.2 * Math.sin(t * 5)) * smoothstep(1.02, 0.7, t),
    toothed: (t) => (0.3 + 0.75 * t) * smoothstep(1.02, 0.78, t) * (0.72 + 0.42 * Math.abs(((t * 6) % 1) - 0.35)),
    round: (t) => lerp(0.16, Math.sqrt(Math.max(0, 1 - ((t - 0.7) / 0.32) ** 2)), smoothstep(0.38, 0.55, t)),
}

/** One leaf of thick felt with a rib down its middle. `face` is the way its upper side looks. */
export function leaf(
    kit: Kit,
    chain: readonly number[],
    points: Vector3[],
    face: Vector3,
    o: { shape: LeafShape; wide: number; thick: number; root: Color; blade: Color; tip: Color; dry?: number },
): void {
    const dry = blend(kit.painter.paints.horn, kit.painter.paints.dark, 0.2)
    tube(
        kit.skin,
        curve(points, segments(kit, 16, 9)),
        segments(kit, 12, 8),
        (t) => [Math.max(0.006, o.wide * WIDTH[o.shape](t)), o.thick * lerp(1.5, 0.7, t)],
        (t, angle) => {
            const edge = Math.abs(Math.cos(angle))
            const under = Math.sin(angle) < 0
            const rib = smoothstep(0.3, 0, edge)
            const c = blend(
                blend(o.root, o.blade, smoothstep(0, 0.35, t)),
                o.tip,
                smoothstep(0.62, 1, t + edge * 0.1) * 0.8,
            )
            const worn = (o.dry ?? 0) * smoothstep(0.25, 0.9, t + edge * 0.35)
            return {
                color: tone(blend(blend(c, o.root, rib * 0.55), dry, worn), under ? 0.72 : lerp(0.86, 1.08, edge)),
                hold: holdAlong(chain, t * 1.05 - 0.05),
                wind: t * 0.5,
            }
        },
        face,
    )
}

/** A stalk with something at its end: a felt ball, or the comb of a moth. */
export function feeler(
    kit: Kit,
    chain: readonly number[],
    points: Vector3[],
    o: { thick: number; ball: number; comb: number; stem: Color; tip: Color },
): void {
    const line = curve(points, segments(kit, 14, 8))
    const end = nth(line, line.length - 1)
    tube(
        kit.skin,
        line,
        segments(kit, 7, 5),
        (t) => [o.thick * lerp(1.25, 0.8, t), o.thick * lerp(1.25, 0.8, t)],
        (t) => ({ color: blend(o.stem, o.tip, smoothstep(0.5, 1, t) * 0.7), hold: holdAlong(chain, t) }),
    )
    const last = holdOne(nth(chain, chain.length - 1))
    if (o.ball > 0) {
        bead(kit, end, o.ball, o.tip, last)
    }
    const teeth = o.comb > 0 ? segments(kit, 9, 6) : 0
    for (let k = 0; k < teeth; k++) {
        const t = 0.3 + (0.7 * k) / (teeth - 1)
        const at = line[Math.round(t * (line.length - 1))]
        const long = o.comb * Math.sin(Math.PI * (0.18 + 0.76 * ((t - 0.3) / 0.7)))
        for (const side of [1, -1]) {
            const tip = at.clone().add(v3(side * long, long * 0.5, 0))
            tube(
                kit.skin,
                [
                    at,
                    at
                        .clone()
                        .lerp(tip, 0.5)
                        .add(v3(0, -long * 0.06, 0)),
                    tip,
                ],
                4,
                (u) => [o.thick * lerp(0.8, 0.5, u), o.thick * lerp(0.8, 0.5, u)],
                () => ({ color: o.tip, hold: holdAlong(chain, t) }),
            )
        }
    }
}

/** A small felt ball. */
export function bead(kit: Kit, at: Vector3, radius: number, color: Color, hold: ReturnType<typeof holdOne>): void {
    const n = segments(kit, 7, 5)
    const path = Array.from({ length: n + 1 }, (_, i) =>
        at.clone().add(v3(0, -radius * Math.cos((Math.PI * (i + 0.02)) / (n + 0.04)), 0)),
    )
    tube(
        kit.skin,
        path,
        segments(kit, 10, 6),
        (t) => {
            const r = radius * Math.sqrt(Math.max(0.001, 1 - Math.cos(Math.PI * t) ** 2))
            return [r, r]
        },
        (t) => ({ color: tone(color, lerp(0.8, 1.08, t)), hold }),
    )
}
