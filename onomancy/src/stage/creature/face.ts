import type { BufferGeometry } from 'three'
import { BufferAttribute, Color, Vector3 } from 'three'

import { clamp01, lerp, smoothstep } from '../core/rng.ts'
import { v3, nth } from './frame.ts'
import type { EyeSpot } from './head.ts'
import { MeshBuffer, blend, holdOne, holdTwo, sheet, tone, tube } from './mesh-buffer.ts'
import type { Kit } from './parts.ts'
import { curve, holdAt, segments } from './parts.ts'
import { tuft } from './tufts.ts'

/** Everything on the face that is not skin: eyes, lids, lashes, brows, nose, lips, teeth and tongue. */

/** A point of an eyelid or eyeball: `turn` around the line between the corners, `side` from corner to corner. */
const onEye = (eye: EyeSpot, radius: number, turn: number, side: number): Vector3 =>
    v3(Math.sin(side), Math.cos(side) * Math.sin(turn), Math.cos(side) * Math.cos(turn))
        .multiplyScalar(radius)
        .applyQuaternion(eye.turn)
        .add(eye.at)

export function addEyes(kit: Kit, scale: number): BufferGeometry {
    const out = new MeshBuffer()
    const dirs: number[] = []
    const rights: number[] = []
    const ups: number[] = []
    const rests: number[] = []
    const white = new Color(1, 1, 1)
    const hold = holdOne(kit.frame.head)
    const around = segments(kit, 28, 14)
    const rings = segments(kit, 10, 6)
    for (const eye of kit.head.eyes) {
        const right = v3(1, 0, 0).applyQuaternion(eye.turn)
        const up = v3(0, 1, 0).applyQuaternion(eye.turn)
        const ahead = v3(0, 0, 1).applyQuaternion(eye.turn)
        // At rest it looks mostly where the animal looks, so that both irises face you from the front.
        const yaw = -Math.atan2(ahead.x, ahead.z) * 0.42
        const pitch = -Math.asin(ahead.y) * 0.6
        const local = v3(0, 0, 0)
        sheet(out, rings, around, true, (i, j) => {
            const polar = (1 - i / rings) * 1.95
            const angle = (j / around) * Math.PI * 2
            local.set(Math.cos(angle) * Math.sin(polar), Math.sin(angle) * Math.sin(polar), Math.cos(polar))
            dirs.push(local.x, local.y, local.z)
            rights.push(right.x, right.y, right.z)
            ups.push(up.x, up.y, up.z)
            rests.push(yaw, pitch, eye.side * 3 + 5)
            const at = local.clone().multiplyScalar(eye.radius).applyQuaternion(eye.turn).add(eye.at)
            return { at, color: white, hold }
        })
        // A sphere knows its own normals better than its triangles do.
        const first = out.count - (rings + 1) * around
        for (let i = first; i < out.count; i++) {
            const n = v3(dirs[i * 3], dirs[i * 3 + 1], dirs[i * 3 + 2]).applyQuaternion(eye.turn)
            out.normal.splice(i * 3, 3, n.x, n.y, n.z)
        }
    }
    const geometry = out.build(scale)
    geometry.setAttribute('aDir', new BufferAttribute(Float32Array.from(dirs), 3))
    geometry.setAttribute('aRight', new BufferAttribute(Float32Array.from(rights), 3))
    geometry.setAttribute('aUp', new BufferAttribute(Float32Array.from(ups), 3))
    geometry.setAttribute('aRest', new BufferAttribute(Float32Array.from(rests), 3))
    return geometry
}

/** Skin color near an eye, without its dark rim. */
function lidColor(kit: Kit, eye: EyeSpot): Color {
    const p = onEye(eye, eye.radius * 1.9, 1.1, 0)
    const n = p.clone().sub(eye.at).normalize()
    const color = kit.painter.at(p, n, holdAt(kit, p).region, new Color())
    return color.lerp(kit.painter.paints.skin, 0.3)
}

/** Fine skin from the ball out over the edge of its socket, where the clay's own mesh is too coarse to be clean. */
function addRim(kit: Kit, eye: EyeSpot): void {
    const { painter, skin, head } = kit
    const { clay } = head
    const r = eye.radius
    const around = segments(kit, 28, 16)
    const n = v3(0, 0, 0)
    const at = (angle: number, polar: number, out: number): Vector3 =>
        v3(Math.cos(angle) * Math.sin(polar), Math.sin(angle) * Math.sin(polar), Math.cos(polar))
            .multiplyScalar(out)
            .applyQuaternion(eye.turn)
            .add(eye.at)
    /** Where a ball this big comes out of the face, at this angle round the eye. */
    const edge = (angle: number, out: number): number => {
        let open = 0.5
        let shut = 2.2
        for (let k = 0; k < 11; k++) {
            const middle = (open + shut) / 2
            const p = at(angle, middle, out)
            if (clay.distance(p.x, p.y, p.z) > 0) {
                open = middle
            } else {
                shut = middle
            }
        }
        return (open + shut) / 2
    }
    // How far from the middle of the ball, how high above the face, and how much darker.
    const rows: [number, number, number][] = [
        [0.98, -0.05, 0.95],
        [1.05, 0, 0.85],
        [1.11, 0.03, 0.3],
        [1.21, 0.035, 0.08],
        [1.31, 0.012, 0],
        [1.42, -0.03, 0],
    ]
    const edges = Array.from({ length: around }, (_, j) => {
        const angle = -(j / around) * Math.PI * 2
        return rows.map(([out]) => edge(angle, Math.max(out, 1.09) * r))
    })
    sheet(skin, rows.length - 1, around, true, (i, j) => {
        const [out, above, dark] = nth(rows, i)
        const p = at(-(j / around) * Math.PI * 2, edges[j % around][i], out * r)
        clay.normal(p.x, p.y, p.z, n, r * 0.12)
        const hold = holdAt(kit, p)
        const color = painter.at(p, n, hold.region, new Color())
        return { at: p.addScaledVector(n, above * r), color: color.lerp(painter.paints.dark, dark), hold }
    })
}

export function addLids(kit: Kit): void {
    const { painter, skin, hard, looks, life } = kit
    const { paints } = painter
    for (const eye of kit.head.eyes) {
        const r = eye.radius
        const color = lidColor(kit, eye)
        addRim(kit, eye)
        const columns = segments(kit, 14, 8)
        for (const upper of [true, false]) {
            const hold = holdOne(upper ? eye.lidUp : eye.lidLow)
            const sign = upper ? 1 : -1
            // From the inner edge, round the rim, and back over the ball into the socket.
            const rows: [number, number, number][] = upper
                ? [
                      [0.02, 1.015, 1],
                      [-0.02, 1.07, 1],
                      [0.03, 1.15, 0.9],
                      [0.16, 1.175, 0.25],
                      [0.5, 1.15, 0],
                      [1, 1.13, 0],
                      [1.6, 1.1, 0],
                      [2.1, 1.05, 0],
                  ]
                : [
                      [0.02, 1.015, 0.7],
                      [-0.02, 1.06, 0.7],
                      [0.04, 1.11, 0.45],
                      [0.2, 1.125, 0.1],
                      [0.7, 1.1, 0],
                      [1.4, 1.06, 0],
                  ]
            sheet(skin, rows.length - 1, columns, false, (i, j) => {
                const [turn, out, rim] = nth(rows, i)
                const side = (j / columns - 0.5) * Math.PI * sign
                const lid = color.clone().lerp(paints.dark, rim * 0.85)
                // Bags under old eyes, and a wash of the marking color over the upper lid.
                lid.lerp(
                    paints.mark,
                    looks.dress ? 0 : upper ? (1 - rim) * 0.22 * smoothstep(1.4, 0.3, turn) : life.old * 0.2,
                )
                return { at: onEye(eye, r * out, turn * sign, side), color: lid, hold }
            })
        }
        const lashes = looks.dress === undefined && looks.temperament.warm > 0 && looks.seed % 3 === 0
        if (lashes && eye.side !== 0) {
            const hold = holdOne(eye.lidUp)
            for (let k = 0; k < 3; k++) {
                const side = eye.side * (0.5 + k * 0.3)
                const root = onEye(eye, r * 1.12, 0, side)
                const tip = onEye(eye, r * (1.52 + k * 0.05), 0.18 + 0.1 * k, side + eye.side * 0.1)
                const bend = root.clone().lerp(tip, 0.55)
                bend.y -= r * 0.05
                tube(
                    hard,
                    curve([root, bend, tip], 3),
                    3,
                    (t) => [r * 0.045 * (1 - t * 0.85), r * 0.045 * (1 - t * 0.85)],
                    () => ({ color: paints.dark, hold, gloss: 0 }),
                )
            }
        }
    }
}

export function addBrows(kit: Kit): void {
    const { painter, looks, life, skin, tufts, rng } = kit
    const { paints } = painter
    const furry = looks.coat !== 'slick' && looks.coat !== 'plated'
    const seen = lidColor(kit, kit.head.eyes[0])
    const light = seen.r * 0.3 + seen.g * 0.6 + seen.b * 0.1
    const own = light < 0.12 ? blend(paints.belly, paints.base, 0.35) : blend(paints.mark, paints.dark, 0.4)
    const color = (looks.dress ? new Color(looks.dress.hairColor) : own).lerp(paints.grey, life.old * 0.8)
    const thick = rng.range(0.75, 1.35) * (looks.dress ? 2.5 : 1) * (1 - life.baby * 0.35) * (1 + life.old * 0.5)
    const arch = rng.range(0.6, 1.25)
    for (const [i, eye] of kit.head.eyes.entries()) {
        if (i >= 2) {
            break
        }
        const r = eye.radius
        const side = eye.side || 1
        const wide = eye.side === 0 ? 1 : 0.82
        const hold = holdOne(eye.brow)
        const points = [-1, -0.45, 0.1, 0.62, 1].map((s) => {
            // Inner end first; the arch leans outward.
            const p = onEye(eye, r * 1.5, 1.02 + 0.2 * arch * (1 - s * s) - 0.1 * Math.max(0, s), s * wide * side)
            return kit.head.clay.skin(kit.head.center, p.sub(kit.head.center), kit.head.radius * 2.6)
        })
        const out = v3(0, 0, 1).applyQuaternion(eye.turn)
        const path = curve(points, segments(kit, 9, 5)).map((p) => p.addScaledVector(out, r * 0.05))
        if (furry) {
            const count = segments(kit, 11 + Math.round(life.old * 8), 6)
            for (let k = 0; k < count; k++) {
                const t = (k + 0.5) / count
                const p = path[Math.round(t * (path.length - 1))].clone()
                p.lerp(path[Math.min(path.length - 1, Math.round(t * (path.length - 1)) + 1)], rng.next())
                const flow = v3(side * (0.35 + t * 0.9), 0.62 - t * 0.55, 0.12).applyQuaternion(eye.turn)
                const length = r * (0.42 + 0.3 * Math.sin(t * Math.PI)) * thick * (1 + life.old * 0.9)
                tuft(tufts, p, out, flow, length, r * 0.17 * thick, tone(color, 0.8), tone(color, 1.15), hold, {
                    lift: 0.3,
                    droop: life.old * 0.6,
                    grey: 1,
                })
            }
        } else {
            tube(
                skin,
                path,
                7,
                (t) => {
                    const a = Math.sin(clamp01(0.1 + t * 0.9) * Math.PI) ** 0.6 * r * 0.1 * thick
                    return [a, a * 0.8]
                },
                () => ({ color, hold }),
                out,
            )
        }
    }
}

/** A cowlick on the young, and a beard on the old and on a few who had one all along. */
export function addWhiskers(kit: Kit): void {
    const { head, painter, tufts, life, looks, rng } = kit
    const { paints } = painter
    const R = head.radius
    const color = new Color()
    if (life.baby > 0.15) {
        const lean = rng.range(-0.5, 0.5)
        for (let k = 0; k < 7; k++) {
            const { at, normal } = head.anchor((k - 3) * 0.2, 1.42 + 0.12 * (k % 3))
            painter.at(at, normal, holdAt(kit, at).region, color)
            const flow = v3((k - 3) * 0.22 + lean, 0.2, -0.35)
            const c = blend(color, paints.belly, 0.25)
            tuft(
                tufts,
                at,
                normal,
                flow,
                R * rng.range(0.3, 0.5) * life.baby,
                R * 0.055,
                tone(c, 0.85),
                tone(c, 1.2),
                holdOne(kit.frame.head),
                {
                    lift: 0.95,
                    droop: 0.35,
                    rows: 4,
                    wind: 2,
                },
            )
        }
    }
    const beard = Math.max(life.old, looks.seed % 6 === 0 ? smoothstep(0.4, 0.62, life.age) * 0.6 : 0)
    if (beard < 0.1) {
        return
    }
    const { mouth } = head
    const count = segments(kit, 24, 12)
    for (let k = 0; k < count; k++) {
        const s = rng.range(-1, 1)
        const lip = mouth.lips[Math.round(((s * 0.42 + 1) / 2) * (mouth.lips.length - 1))]
        const from = lip.clone()
        from.y -= R * rng.range(0.14, 0.34)
        from.z += R * 0.5
        const at = head.clay.hit(from, v3(0, 0, -1), R * 1.6)
        const normal = head.clay.normal(at.x, at.y, at.z, new Vector3(), 0.02)
        const hold = holdAt(kit, at, -1)
        painter.at(at, normal, hold.region, color)
        const c = blend(color, paints.grey, life.old * 0.85)
        const long = R * (0.75 - 0.35 * Math.abs(s)) * beard * rng.range(0.8, 1.2)
        tuft(tufts, at, normal, v3(-s * 0.25, -1, 0.25), long, R * 0.07, tone(c, 0.8), tone(c, 1.12), hold, {
            lift: 0.45,
            droop: 0.35,
            rows: 4,
            grey: 1,
            wind: 1.4,
        })
    }
}

export function addNose(kit: Kit): void {
    const { head, painter, hard, looks } = kit
    const { nose } = head
    const { paints } = painter
    if (nose.kind === 'none') {
        // Its clay is all the nose there is.
        return
    }
    const hold = holdAt(kit, nose.at, 1)
    const out = nose.normal
        .clone()
        .lerp(v3(0, 0, 1), 0.45)
        .normalize()
    const right = v3(0, 1, 0).cross(out).normalize()
    const up = out.clone().cross(right)
    const s = nose.size
    const pale = paints.belly.getHSL({ h: 0, s: 0, l: 0 }).l > 0.8 && looks.seed % 3 === 0
    const color = pale ? blend(paints.flesh, paints.belly, 0.2) : blend(paints.dark, paints.flesh, 0.14)
    const place = (x: number, y: number, z: number): Vector3 =>
        nose.at
            .clone()
            .addScaledVector(right, x * s)
            .addScaledVector(up, y * s)
            .addScaledVector(out, z * s)
    if (nose.kind === 'slits') {
        for (const side of [1, -1]) {
            const at = head.clay.skin(
                v3(head.center.x, nose.at.y, head.center.z),
                v3(side * 0.16 * (looks.mouth === 'beak' ? 1.4 : 1), 0, 1),
                head.radius * 2.6,
            )
            sheet(hard, 5, 8, true, (i, j) => {
                const p = (i / 5) * Math.PI
                const a = (j / 8) * Math.PI * 2
                const [x, y, z] = [Math.sin(p) * Math.cos(a), Math.cos(p), -Math.sin(p) * Math.sin(a)]
                const q = at.clone().add(v3((x * 0.17 + side * y * 0.12) * s, y * 0.3 * s, z * 0.09 * s))
                return { at: q, color: paints.dark, hold, gloss: 0.2 }
            })
        }
        return
    }
    const disc = nose.kind === 'disc'
    const rows = segments(kit, 14, 8)
    const columns = segments(kit, 20, 12)
    sheet(hard, rows, columns, true, (i, j) => {
        const polar = (1 - i / rows) * Math.PI * 0.72
        const a = (j / columns) * Math.PI * 2
        let x = Math.sin(polar) * Math.cos(a)
        let y = Math.sin(polar) * Math.sin(a)
        let z = Math.cos(polar)
        if (disc) {
            // A flat snout with a rolled edge.
            const rim = Math.hypot(x, y)
            z = 0.55 * smoothstep(1, 0.75, rim) + 0.12 * smoothstep(0.55, 0.85, rim) * smoothstep(1.02, 0.85, rim)
            z -= polar > Math.PI / 2 ? 0.5 : 0
            y *= 0.86
        } else {
            // Wide at the top, narrow below, with a dip down the middle.
            x *= 1.08 - 0.42 * smoothstep(0.35, -0.95, y)
            y = y * 0.74 + 0.1 * Math.abs(x)
            z = z * 0.62 - 0.12 * (1 - smoothstep(0, 0.2, Math.abs(x))) * smoothstep(0.2, -0.6, y)
        }
        let hole = 0
        for (const side of [1, -1]) {
            const dx = (x - side * (disc ? 0.36 : 0.4)) / (disc ? 0.17 : 0.24)
            const dy = (y + (disc ? 0 : 0.1) - 0.25 * (side * x - 0.4)) / (disc ? 0.28 : 0.17)
            hole = Math.max(hole, 1 - smoothstep(0.55, 1.15, Math.hypot(dx, dy)))
        }
        z -= hole * 0.24
        const skinColor = disc ? blend(paints.flesh, paints.belly, 0.35) : color
        return {
            at: place(x, y, z + 0.02),
            color: blend(skinColor, disc ? tone(paints.flesh, 0.2) : tone(paints.dark, 0.35), hole),
            hold,
            gloss: (1 - hole) * (disc ? 0.45 : 1),
        }
    })
}

/** Half the width of the tongue, in skull radii: inside the snout it belongs to. */
const TONGUE = { lips: 0.16, beak: 0.12, muzzle: 0.2, button: 0.2, jowl: 0.34, tusks: 0.34, wide: 0.42 }

export function addMouth(kit: Kit): void {
    const { head, painter, skin, hard, looks, life, rng } = kit
    const { mouth, radius: R } = head
    const { paints } = painter
    const beak = looks.mouth === 'beak'
    const steps = mouth.lips.length - 1
    const axisAt = (y: number): Vector3 => v3(head.center.x, y, mouth.axisZ)
    const outward = (p: Vector3): Vector3 => p.clone().sub(axisAt(p.y)).normalize()

    // Two dark lips. Shut, they are one line; open, they rim the mouth.
    const lipColor = looks.dress
        ? tone(paints.dark, 0.8)
        : beak
          ? blend(paints.accent, paints.dark, 0.72)
          : blend(paints.dark, paints.flesh, 0.08)
    const drawn = looks.dress ? 0.016 : 0.022
    const lipR = R * (beak ? 0.012 : drawn) * (looks.mouth === 'wide' ? 1.2 : 1)
    for (const cut of [1, -1]) {
        const path = mouth.lips.map((p) => p.clone().addScaledVector(outward(p), -lipR * 0.35))
        path.forEach((p, i) => {
            p.y += cut * lipR * 0.42 * smoothstep(0, 0.2, Math.min(i, steps - i) / steps)
        })
        const holds = path.map((p, i) => holdAt(kit, mouth.lips[i].clone().setY(p.y), cut))
        tube(
            skin,
            path,
            segments(kit, 6, 4),
            (t) => {
                const a = lipR * (0.12 + 0.88 * smoothstep(0, 0.2, Math.min(t, 1 - t)))
                return [a, a]
            },
            (t) => ({ color: lipColor, hold: holds[Math.round(t * steps)] }),
        )
    }

    // The inside: a warm dark bag from lip to lip, domed above and hollow below, folded shut when the mouth is.
    // A pale gum in a drawn mouth reads as teeth.
    const gum = looks.dress ? new Color('#4a1620') : blend(paints.flesh, new Color('#7a1f33'), 0.55)
    const deep = new Color('#240a14')
    const backY = mouth.sheet(0)
    const holdsUp = mouth.lips.map((p) => holdAt(kit, p, 1))
    const holdsLow = mouth.lips.map((p) => holdAt(kit, p, -1))
    const back = holdTwo(kit.frame.head, mouth.jaw, 0.5)
    const depth = 5
    const firstInside = skin.count
    sheet(skin, depth * 2, steps, false, (i, j) => {
        const upper = i <= depth
        const k = upper ? i / depth : 2 - i / depth
        const lip = mouth.lips[steps - j]
        const p = lip.clone().addScaledVector(outward(lip), -R * 0.02)
        const inner = v3(head.center.x + (lip.x - head.center.x) * 0.2, backY, mouth.axisZ - R * 0.05)
        p.lerp(inner, smoothstep(0, 1, k) * 0.96)
        const middle = 1 - Math.abs(j / steps - 0.5) * 2
        p.y += (upper ? 1 : -0.9) * Math.sin(k * Math.PI) * R * 0.13 * smoothstep(0, 0.3, middle)
        const color = blend(gum, deep, smoothstep(0.1, 0.85, k))
        return { at: p, color, hold: i === depth ? back : (upper ? holdsUp : holdsLow)[steps - j] }
    })
    if (looks.dress) {
        // It faces out of the mouth, so that the light on edges leaves it dark.
        for (let i = firstInside; i < skin.count; i++) {
            skin.normal.splice(i * 3, 3, 0, 0, 1)
        }
    }

    // Tongue: broad, with a groove, tip resting behind the lower lip.
    const front = mouth.lips[steps / 2]
    const reach = front.z - mouth.axisZ
    const halfWide = Math.min(
        Math.abs(mouth.corners[1].x - head.center.x) * (beak ? 0.3 : 0.62),
        R * TONGUE[looks.mouth],
    )
    const tongue = blend(paints.flesh, new Color('#f08a92'), 0.6)
    const from = v3(head.center.x, backY - R * 0.09, mouth.axisZ - R * 0.04)
    const path = curve(
        [
            from,
            from.clone().add(v3(0, R * 0.02, reach * 0.4)),
            v3(head.center.x, front.y - R * 0.085, mouth.axisZ + reach * (beak ? 0.55 : 0.82)),
        ],
        7,
    )
    tube(
        skin,
        path,
        segments(kit, 10, 6),
        (t) => {
            const a = halfWide * (0.75 + 0.25 * Math.sin(t * Math.PI)) * Math.sqrt(Math.max(0.02, 1 - (t * 0.96) ** 5))
            return [a, R * 0.05 * (1 - 0.4 * t)]
        },
        (t, angle) => ({
            color: tone(tongue, 0.72 + 0.35 * t - (Math.abs(Math.cos(angle)) < 0.3 ? 0.12 : 0)),
            hold: holdTwo(mouth.jaw, mouth.tongue, smoothstep(0.15, 0.75, t)),
            gloss: 0,
        }),
    )
    if (beak) {
        return
    }

    // Teeth. `s` runs from the middle (0) to a corner (1), signed.
    const ivory = blend(new Color('#fff3dc'), new Color('#c9a35c'), 0.12 + life.old * 0.5)
    const tooth = (s: number, upper: boolean, length: number, thick: number, outside: boolean, flare = 0): void => {
        const f = ((s + 1) / 2) * steps
        const i = Math.min(steps - 1, Math.floor(f))
        const lip = mouth.lips[i].clone().lerp(mouth.lips[i + 1], f - i)
        const out = outward(lip)
        const dir = upper ? -1 : 1
        const root = lip.clone().addScaledVector(out, outside ? thick * 0.35 : -thick * 1.35)
        root.y -= dir * length * (outside ? 0.35 : 0.3)
        const tip = root.clone().addScaledVector(out, flare * length)
        tip.y += dir * length * 1.3
        const bend = root.clone().lerp(tip, 0.55)
        bend.addScaledVector(out, flare * length * 0.45)
        const hold = holdAt(kit, lip, upper ? 1 : -1)
        tube(
            hard,
            curve([root, bend, tip], 5),
            segments(kit, 7, 5),
            (t) => {
                const a = thick * (1 - t ** 2.2 * 0.72)
                return [a, a * 0.8]
            },
            (t) => ({ color: tone(ivory, 0.78 + 0.26 * t), hold, gloss: 0.75 }),
            out,
        )
    }
    const milk = 1 - life.baby * 0.55
    if (looks.mouth === 'lips') {
        // Teeth in a face this simple look like somebody else's.
        return
    }
    if (looks.mouth === 'tusks') {
        const long = R * rng.range(0.34, 0.52) * (0.35 + 0.65 * smoothstep(0.05, 0.6, life.age))
        const brittle = rng.chance(0.35)
        const weak = rng.chance(0.5) ? 1 : -1
        const chipped = life.old > 0.3 || brittle ? weak : 0
        for (const side of [1, -1]) {
            tooth(side * 0.52, false, long * (side === chipped ? 0.58 : 1), R * 0.085, true, 0.32)
        }
    } else if (looks.mouth === 'button') {
        // Two front teeth, and only when it opens its mouth.
        tooth(-0.22, true, R * 0.1 * milk, R * 0.045, false)
        tooth(0.22, true, R * 0.1 * milk, R * 0.045, false)
        return
    }
    const wide = looks.mouth === 'wide'
    const upperCount = wide ? 6 : 4
    for (let k = 0; k < upperCount; k++) {
        const s = ((k + 0.5) / upperCount) * 2 - 1
        const fang = !wide && Math.abs(s) > 0.5
        tooth(s * 0.62, true, R * (fang ? 0.15 : 0.085) * milk, R * (fang ? 0.05 : wide ? 0.06 : 0.042), false)
    }
    for (const s of wide ? [-0.36, -0.1, 0.42] : [-0.2, 0.2]) {
        tooth(s, false, R * 0.08 * milk, R * 0.05, false)
    }
    // One tooth that never learned to stay in.
    if (looks.mouth !== 'tusks' && life.age > 0.12 && rng.chance(wide ? 0.7 : 0.45)) {
        const side = rng.chance(0.5) ? 1 : -1
        tooth(side * rng.range(0.3, 0.5), rng.chance(0.4), R * rng.range(0.13, 0.2), R * 0.055, true, 0.05)
    }
}

export const eyeOpen = (droop: number): { up: number; low: number } => ({
    up: lerp(0.86, 0.3, clamp01(droop)),
    low: lerp(-0.94, -0.66, clamp01(droop)),
})
