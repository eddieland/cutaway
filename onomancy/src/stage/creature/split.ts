import type { HeadPlan } from './head.ts'
import type { Skin } from './mesher.ts'

/**
 * Cuts the skin along the mouth. Every edge that crosses the cut gets two vertices at the crossing, one for the upper
 * lip and one for the lower, so that the jaw can take the lower one away. `side` is 1 above, -1 below, 0 elsewhere.
 */
export function splitMouth(from: Skin, head: HeadPlan): { skin: Skin; side: Int8Array } {
    const position = [...from.position]
    const normal = [...from.normal]
    const { mouth, center, radius } = head
    const count = position.length / 3
    const above = new Float32Array(count)
    const inZone = new Uint8Array(count)
    const lipReach = mouth.lips.map((p) => Math.hypot(p.x - center.x, p.z - mouth.axisZ))
    for (let i = 0; i < count; i++) {
        const x = position[i * 3] - center.x
        const y = position[i * 3 + 1]
        const z = position[i * 3 + 2] - mouth.axisZ
        const angle = Math.atan2(x, z)
        above[i] = y - mouth.sheet(angle)
        if (Math.abs(angle) > mouth.reach * 1.02 || Math.abs(above[i]) > radius * 0.5) {
            continue
        }
        const t = Math.min(1, Math.abs(angle) / mouth.reach)
        const lip = lipReach[Math.round((Math.sign(angle) * t * 0.5 + 0.5) * (lipReach.length - 1))]
        inZone[i] = Math.hypot(x, z) > lip * 0.6 ? 1 : 0
    }
    const index: number[] = []
    const cuts = new Map<number, [number, number]>()
    const cut = (a: number, b: number): [number, number] | null => {
        if (inZone[a] === 0 || inZone[b] === 0 || above[a] < 0 === above[b] < 0) {
            return null
        }
        const [lo, hi] = a < b ? [a, b] : [b, a]
        const key = lo * count + hi
        const known = cuts.get(key)
        if (known) {
            return known
        }
        const t = above[lo] / (above[lo] - above[hi])
        const first = position.length / 3
        for (let twice = 0; twice < 2; twice++) {
            for (let c = 0; c < 3; c++) {
                position.push(position[lo * 3 + c] + (position[hi * 3 + c] - position[lo * 3 + c]) * t)
            }
            for (let c = 0; c < 3; c++) {
                normal.push(normal[lo * 3 + c] + (normal[hi * 3 + c] - normal[lo * 3 + c]) * t)
            }
        }
        const pair: [number, number] = [first, first + 1]
        cuts.set(key, pair)
        return pair
    }
    for (let t = 0; t < from.index.length; t += 3) {
        const tri = [from.index[t], from.index[t + 1], from.index[t + 2]]
        const found = tri.map((a, k) => cut(a, tri[(k + 1) % 3]))
        if (found.every((f) => f === null)) {
            index.push(...tri)
            continue
        }
        // Walk around the triangle and hand each corner and crossing to the piece above or below.
        const up: number[] = []
        const down: number[] = []
        for (let k = 0; k < 3; k++) {
            const a = tri[k]
            ;(above[a] < 0 ? down : up).push(a)
            const f = found[k]
            if (f) {
                up.push(f[0])
                down.push(f[1])
            }
        }
        // With one crossing only, the far corner belongs to both pieces.
        if (found.filter((f) => f !== null).length === 1) {
            const k = found.findIndex((f) => f !== null)
            const far = tri[(k + 2) % 3]
            const a = tri[k]
            // Keep the winding: the piece with the first end of the crossed edge goes far, first end, crossing.
            const crossing = found[k]
            if (crossing) {
                const mine = above[a] < 0 ? crossing[1] : crossing[0]
                const theirs = above[a] < 0 ? crossing[0] : crossing[1]
                index.push(far, a, mine, far, theirs, tri[(k + 1) % 3])
            }
            continue
        }
        for (const piece of [up, down]) {
            for (let k = 1; k + 1 < piece.length; k++) {
                index.push(piece[0], piece[k], piece[k + 1])
            }
        }
    }
    const side = new Int8Array(position.length / 3)
    for (let i = 0; i < count; i++) {
        side[i] = inZone[i] === 0 ? 0 : above[i] < 0 ? -1 : 1
    }
    for (const [a, b] of cuts.values()) {
        side[a] = 1
        side[b] = -1
    }
    // Lips are round where they were cut, and not a knife edge: lean the normals into the mouth.
    for (const [a, b] of cuts.values()) {
        for (const i of [a, b]) {
            normal[i * 3 + 1] += i === a ? -0.55 : 0.55
            const n = Math.hypot(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2])
            normal[i * 3] /= n
            normal[i * 3 + 1] /= n
            normal[i * 3 + 2] /= n
        }
    }
    return { skin: { position, normal, index }, side }
}
