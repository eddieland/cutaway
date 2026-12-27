import type { Vector3 } from 'three'
import { Color } from 'three'

import { clamp01, lerp, smoothstep } from '../core/rng.ts'
import type { Dress, Looks } from '../looks/looks.ts'
import type { Frame, Life } from './frame.ts'
import { nth } from './frame.ts'
import type { HeadPlan } from './head.ts'
import type { Region } from './sdf.ts'
import { blots, noise3 } from './sdf.ts'

export interface Paints {
    base: Color
    belly: Color
    mark: Color
    accent: Color
    /** Skin where there is no fur: nose, lids, toes. */
    skin: Color
    /** The inside of an ear or a mouth. */
    flesh: Color
    dark: Color
    grey: Color
    horn: Color
}

/** Where a person's clothes start and end. */
interface Wear {
    shirt: Color
    over: Color
    legs: Color
    boots: Color
    collarY: number
    waistY: number
    bootY: number
    cuffY: number
    /** How far from the middle an arm is, above the belt and below it. */
    armX: number
    handX: number
    vest: (p: Vector3) => number
}

/** Where one piece of clothing ends and the next begins, in meters above the ground. The model and the paint share it. */
export function edgesOf(dress: Dress, frame: Frame): { top: number; cuffY: number; bootY: number } {
    const [hips, , chest] = frame.path
    const top = chest.y + (chest.y - hips.y) * 0.43
    return { top, cuffY: top - lerp(0.3, 0.17, dress.rolled), bootY: 0.155 }
}

function wearOf(dress: Dress, frame: Frame): Wear {
    const B = frame.torsoM
    const [hips] = frame.path
    const { top, cuffY, bootY } = edgesOf(dress, frame)
    /** How round the lower corner of an armhole is, in meters. */
    const round = 0.08
    return {
        shirt: new Color(dress.shirt),
        over: new Color(dress.over),
        legs: new Color(dress.legs),
        boots: new Color(dress.boots),
        collarY: top + 0.012,
        waistY: hips.y + 0.03,
        bootY,
        cuffY,
        armX: B * 0.7,
        handX: B * 0.95 + 0.07,
        vest: (p) => {
            // Open in front, and wider toward the neck.
            const open = 0.022 + 0.11 * smoothstep(hips.y + 0.12, top, p.y)
            const gap = p.z > 0 ? (Math.abs(p.x) - open) / 0.06 : 1
            // The armhole is a curve through the shoulder. A curve keeps its edge when the arm goes up.
            const inX = Math.max(0, B * 0.72 + round - Math.abs(p.x))
            const inY = Math.max(0, top - 0.22 + round - p.y)
            return Math.min(ramp(gap, 1), ramp(Math.hypot(inX, inY) - round, 0.05))
        },
    }
}

/** 0 to 1 across `width`, one half where `x` is 0. */
const ramp = (x: number, width: number): number => clamp01(x / width + 0.5)

/** Colors for any point of the animal, decided by where it is, which way it faces, and the pattern of its coat. */
export class Painter {
    readonly paints: Paints
    private readonly looks: Looks
    private readonly frame: Frame
    private readonly head: HeadPlan
    private readonly life: Life
    private readonly salt: number
    private readonly under: [number, number, number]
    private readonly hipM: number
    private readonly mix = new Color()
    /** The marking field at the last point asked about. */
    lastField = 0
    private readonly wear: Wear | null

    constructor(looks: Looks, frame: Frame, head: HeadPlan, life: Life) {
        this.looks = looks
        this.frame = frame
        this.head = head
        this.life = life
        this.salt = looks.seed % 9973
        this.under = frame.figure.under
        this.hipM = frame.figure.paleHips ? head.center.y * 0.72 : 0
        this.wear = looks.dress ? wearOf(looks.dress, frame) : null
        const { palette } = looks
        const base = new Color(palette.base)
        const belly = new Color(palette.belly)
        const mark = new Color(palette.mark)
        const accent = new Color(palette.accent)
        const flesh = new Color('#d9606a').lerp(base, 0.22)
        const dark = mark.clone().multiplyScalar(0.42).lerp(new Color('#1c1018'), 0.35)
        // Puppies are paler and softer in color than what they grow into.
        base.lerp(belly, life.baby * 0.16)
        mark.lerp(base, life.baby * 0.18)
        this.paints = {
            base,
            belly,
            mark,
            accent,
            skin: mark.clone().lerp(flesh, 0.35),
            flesh,
            dark,
            grey: new Color('#d9d2cc'),
            horn: belly.clone().lerp(new Color('#cdb48c'), 0.55),
        }
    }

    /** 0 at the tail end of the body to 1 at the skull. */
    along(p: Vector3): number {
        const { path } = this.frame
        let best = 1e9
        let at = 0
        let walked = 0
        let whole = 0
        for (let i = 0; i + 1 < path.length; i++) {
            const a = path[i]
            const b = path[i + 1]
            const length = a.distanceTo(b)
            const t = clamp01(
                ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y) + (p.z - a.z) * (b.z - a.z)) / (length * length),
            )
            const d = Math.hypot(p.x - a.x - (b.x - a.x) * t, p.y - a.y - (b.y - a.y) * t, p.z - a.z - (b.z - a.z) * t)
            if (d < best) {
                best = d
                at = walked + length * t
            }
            walked += length
            whole = walked
        }
        return at / whole
    }

    /**
     * How deep inside a marking this is: 0 well outside, 0.5 on its edge, 1 well inside, and below 0 for pale markings.
     * The ramp is wide on purpose. The shader finds the edge between the vertices, so it stays crisp on a coarse mesh.
     */
    private pattern(p: Vector3, n: Vector3, region: Record<Region, number>, under: number): number {
        const { looks, salt, head, frame } = this
        const amount = looks.patternAmount
        const s = salt * 0.137
        const wobble = noise3(p.x * 7 + s, p.y * 7, p.z * 7) - 0.5
        const onHead = region.head + region.muzzle
        const onLimb = region.limb + region.foot
        const cover = 1 - under * 0.85
        switch (looks.pattern) {
            case 'saddle': {
                const t = this.along(p)
                const span = smoothstep(0.02, 0.2, t) * (1 - smoothstep(0.62, 0.86, t))
                const top = n.y * 0.6 + (frame.figure.frontFirst ? -n.z * 0.7 : n.y * 0.25)
                const cap = ramp((p.y - head.center.y) / head.radius + wobble * 0.5 - 0.68, 0.35) * onHead
                return Math.max(ramp(top + wobble * 0.5 - 0.47 + amount * 0.55, 0.4) * span * (1 - onLimb), cap)
            }
            case 'spots': {
                const scale = 2.6 / frame.torsoM / 1.6
                const body = blots(p.x * scale + s, p.y * scale, p.z * scale, 0.35 + amount * 0.45, salt, 0.2, 0.5)
                const face = blots(
                    p.x * scale * 1.6,
                    p.y * scale * 1.6 + s,
                    p.z * scale * 1.6,
                    0.4,
                    salt + 9,
                    0.16,
                    0.42,
                )
                return ramp(lerp(body, face, onHead) + wobble * 0.14 - 0.06, 0.32) * cover
            }
            case 'stripes': {
                const { rings } = frame.figure
                if (rings !== undefined) {
                    const at = lerp(this.along(p), 0.5, onHead)
                    return ramp(Math.sin(at * rings * Math.PI * 2) - 0.1, 0.7) * (1 - onHead * 0.9)
                }
                const t = this.along(p)
                const wave = Math.sin(t * (24 + (salt % 5) * 4) + wobble * 3.4 + Math.abs(p.x) * 5)
                const brow = Math.sin((p.x / head.radius) * 11 + wobble * 1.5) * smoothstep(0.25, 0.6, n.y)
                const limb = Math.sin(p.y * 46 + wobble * 3)
                const w = lerp(lerp(wave, limb, onLimb), brow, onHead)
                const taper = lerp(0.95, 0.15, clamp01(0.35 + n.y * 0.5 + (1 - under) * 0.3)) - amount * 0.35
                return ramp(w - taper - 0.11, 0.8) * cover * (region.muzzle > 0.5 ? 0 : 1)
            }
            case 'mask': {
                let near = 9
                for (const eye of head.eyes) {
                    const dx = (p.x - eye.at.x) / 1.35
                    const dy = p.y - eye.at.y + 0.1 * eye.radius
                    near = Math.min(near, Math.hypot(dx, dy, (p.z - eye.at.z) * 0.6) / eye.radius)
                }
                const band = ramp(1.82 + amount * 0.7 - near - wobble * 0.9, 0.8)
                const low = ramp(0.13 - p.y - wobble * 0.05, 0.12)
                return Math.max(band * onHead, low * onLimb)
            }
            case 'dapple': {
                const scale = 4.6 / frame.torsoM / 1.6
                const spot = blots(p.x * scale, p.y * scale + s, p.z * scale, 0.5 + amount * 0.3, salt, 0.18, 0.36)
                // Pale flecks: a negative amount means the belly color.
                return -ramp(spot + wobble * 0.08 - 0.08, 0.34) * smoothstep(-0.35, 0.1, n.y) * (1 - onHead * 0.8)
            }
            case 'socks': {
                const line = 0.17 + amount * 0.14 + wobble * 0.05
                const sock = ramp(line - p.y, 0.12) * onLimb
                const blaze =
                    ramp(0.13 - Math.abs(p.x - head.center.x) / head.radius - wobble * 0.1, 0.24) *
                    smoothstep(0.1, 0.4, (p.z - head.center.z) / head.radius) *
                    onHead
                return blaze > sock ? -blaze : sock
            }
            case 'plain': {
                return 0
            }
        }
    }

    /** The color here. `field` is what `markAt` says; 1 paints it as if it were all marking, 0 as if there were none. */
    at(p: Vector3, n: Vector3, region: Record<Region, number>, out: Color, field?: number): Color {
        const { paints, looks, head, life, under, mix } = this
        const onLimb = region.limb + region.foot
        const onHead = region.head + region.muzzle
        const { radius, center } = head
        if (this.wear) {
            return this.clothed(this.wear, p, n, region, out, field)
        }
        const soft = noise3(p.x * 5, p.y * 5 + 3, p.z * 5) - 0.5
        out.copy(paints.base)
        // The light falls off the back into a deeper, richer version of the same color.
        const down = n.x * under[0] + n.y * under[1] + n.z * under[2]
        out.lerp(mix.copy(paints.mark), clamp01(0.16 + soft * 0.3) * smoothstep(-0.2, -0.9, down) * (1 - onHead * 0.5))
        const throat = -n.y * 0.92 + n.z * 0.3
        const pale =
            smoothstep(0.22, 0.56, down + soft * 0.35) * (1 - onLimb) * (1 - onHead) +
            smoothstep(0.25, 0.7, throat + soft * 0.3) * onHead +
            smoothstep(0.35, 0.8, -n.x * Math.sign(p.x)) * region.limb * 0.55 +
            (this.hipM > 0 ? smoothstep(this.hipM, this.hipM * 0.7, p.y) * region.limb : 0)
        out.lerp(paints.belly, clamp01(pale) * 0.9)
        out.lerp(paints.belly, region.muzzle * (looks.mouth === 'wide' || looks.mouth === 'tusks' ? 0.45 : 0.72))

        const mark = this.pattern(p, n, region, clamp01(pale))
        const inside = field ?? smoothstep(0.36, 0.64, Math.abs(mark))
        out.lerp(mark >= 0 ? paints.mark : paints.belly, inside * 0.92)
        this.lastField = Math.abs(mark)

        // Feet have been walked on. A bridge of darker fur runs from the nose up between the eyes.
        out.lerp(paints.mark, region.foot * 0.45 * (1 - smoothstep(0.02, 0.16, p.y)))
        if (onHead > 0.1 && region.beak < 0.5) {
            const side = Math.abs(p.x - center.x) / radius
            const bridge =
                (1 - smoothstep(0.1, 0.24, side)) *
                smoothstep(0.1, 0.35, (p.y - center.y) / radius + 0.2) *
                smoothstep(0.5, 0.8, (p.z - center.z) / radius)
            out.lerp(paints.mark, bridge * 0.4 * onHead)
        }
        out.lerp(paints.accent, region.beak * 0.96)
        if (region.beak > 0.3) {
            out.lerp(paints.dark, 0.5 * region.beak * smoothstep(0.75, 1.5, (p.z - center.z) / radius) * 0.6)
        }
        for (const eye of head.eyes) {
            const d = Math.hypot(p.x - eye.at.x, p.y - eye.at.y, p.z - eye.at.z) / eye.radius
            out.lerp(paints.dark, 0.62 * (1 - smoothstep(1.08, 1.42, d)))
        }
        if (life.old > 0) {
            const face = region.muzzle + 0.5 * region.head * smoothstep(0.2, 0.9, (p.z - center.z) / radius)
            out.lerp(paints.grey, clamp01(life.old * (face * 0.85 + (soft + 0.25) * 0.45)))
        }
        return out
    }

    /** A person: skin where there is skin, and cloth where there is cloth. */
    private clothed(
        wear: Wear,
        p: Vector3,
        n: Vector3,
        region: Record<Region, number>,
        out: Color,
        field?: number,
    ): Color {
        const { head, paints, mix } = this
        const { radius } = head
        const soft = noise3(p.x * 9, p.y * 9 + 3, p.z * 9) - 0.5
        const onLimb = region.limb + region.foot
        let mark = 0
        const other = mix
        if (region.head > 0.5 || (onLimb < 0.5 && p.y > wear.collarY)) {
            out.copy(paints.belly)
            // The sun gets to a nose and two ears.
            const ruddy = 1 - smoothstep(0.16, 0.24, head.nose.at.distanceTo(p) / radius)
            out.lerp(
                paints.flesh,
                0.03 + ruddy * 0.17 + soft * 0.03 + 0.14 * smoothstep(0.86, 1, Math.abs(p.x) / radius),
            )
            out.multiplyScalar(1 - 0.16 * smoothstep(-0.2, -0.95, n.y))
            for (const eye of head.eyes) {
                const d = Math.hypot(p.x - eye.at.x, p.y - eye.at.y, p.z - eye.at.z) / eye.radius
                out.lerp(paints.dark, 0.2 * (1 - smoothstep(1.02, 1.2, d)))
            }
            other.copy(out)
        } else if (onLimb > 0.5 && Math.abs(p.x) > (p.y < wear.waistY ? wear.handX : wear.armX)) {
            out.copy(wear.shirt)
            other.copy(paints.belly).lerp(paints.flesh, 0.06 + 0.12 * region.foot)
            mark = ramp((wear.cuffY - p.y) / 0.06, 1)
        } else if (p.y < wear.waistY) {
            out.copy(wear.legs)
            other.copy(wear.boots)
            mark = ramp((wear.bootY - p.y) / 0.06, 1)
        } else {
            out.copy(wear.shirt)
            other.copy(wear.over)
            mark = wear.vest(p)
        }
        out.lerp(other, field ?? smoothstep(0.36, 0.64, mark))
        this.lastField = mark
        return out.multiplyScalar(1 + soft * 0.1)
    }

    /** Where grey hairs come first, 0 to 1. */
    greyAt(p: Vector3, region: Record<Region, number>): number {
        const front = smoothstep(0.1, 1.1, (p.z - this.head.center.z) / this.head.radius)
        return clamp01(region.muzzle + region.head * (0.25 + 0.5 * front) + 0.12)
    }

    blushAt(p: Vector3): number {
        let most = 0
        for (const cheek of this.head.cheeks) {
            most = Math.max(most, 1 - smoothstep(0.1, 0.42, cheek.distanceTo(p) / this.head.radius))
        }
        return most
    }

    /** How long the coat is here, 0 to about 1.6, times the coat's own length. */
    furAt(p: Vector3, region: Record<Region, number>): number {
        const { head, frame } = this
        let fur = region.body + region.belly * 1.1 + region.head * 0.72 + region.muzzle * 0.3 + region.limb * 0.8
        fur += region.foot * 0.3
        fur *= 1 - region.beak
        for (const eye of head.eyes) {
            fur *= smoothstep(1.2, 1.75, eye.at.distanceTo(p) / eye.radius)
        }
        let lip = 9
        for (const at of head.mouth.lips) {
            lip = Math.min(lip, at.distanceTo(p))
        }
        fur *= smoothstep(0.06, 0.24, lip / head.radius)
        fur *= smoothstep(0.9, 1.7, head.nose.at.distanceTo(p) / head.nose.size)
        // A ruff behind the jaw and over the chest.
        const chest = nth(frame.path, frame.path.length - 2)
        const ruff = 1 - smoothstep(0.3, 1.1, Math.abs(p.distanceTo(chest) - frame.torsoM * 0.8) / frame.torsoM)
        return fur * (1 + 0.45 * ruff * (1 - region.limb - region.foot))
    }
}
