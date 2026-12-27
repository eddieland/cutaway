import type { Land } from './land.ts'
import { clamp } from './mesh.ts'
import type { Mesh } from './mesh.ts'
import { traitsRow } from './motion.ts'
import type { Rig } from './motion.ts'

type Ground = Pick<Land, 'height'>
type Origin = { x: number; y: number; z: number }

// Each paving square splits along x - z = integer. Over the overlap of
// two triangles the height difference is linear. Its extrema are at their
// vertices or where their edges cross. A wide back can straddle a crest.
function edge(ground: Ground, p: Float32Array, a: number, b: number, lift: number) {
    const x = p[a] ?? 0, y = p[a + 1] ?? 0, z = p[a + 2] ?? 0
    const dx = (p[b] ?? 0) - x, dy = (p[b + 1] ?? 0) - y, dz = (p[b + 2] ?? 0) - z
    for (let axis = 0; axis < 3; axis++) {
        const start = axis === 0 ? x : axis === 1 ? z : x - z
        const step = axis === 0 ? dx : axis === 1 ? dz : dx - dz
        const end = start + step
        for (let k = Math.floor(Math.min(start, end)) + 1; k < Math.max(start, end); k++) {
            const t = (k - start) / step
            lift = Math.max(lift, ground.height(x + dx * t, z + dz * t) - y - dy * t)
        }
    }
    return lift
}

function crossings(ground: Ground, p: Float32Array, indices: number[], lift: number) {
    for (let i = 0; i < indices.length; i += 3) {
        const a = (indices[i] ?? 0) * 3, b = (indices[i + 1] ?? 0) * 3, c = (indices[i + 2] ?? 0) * 3
        const ax = p[a] ?? 0, ay = p[a + 1] ?? 0, az = p[a + 2] ?? 0
        const bx = p[b] ?? 0, by = p[b + 1] ?? 0, bz = p[b + 2] ?? 0
        const cx = p[c] ?? 0, cy = p[c + 1] ?? 0, cz = p[c + 2] ?? 0
        lift = edge(ground, p, a, b, lift)
        lift = edge(ground, p, b, c, lift)
        lift = edge(ground, p, c, a, lift)
        const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
        if (!det) continue
        for (let x = Math.ceil(Math.min(ax, bx, cx)); x < Math.max(ax, bx, cx); x++) {
            for (let z = Math.ceil(Math.min(az, bz, cz)); z < Math.max(az, bz, cz); z++) {
                const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / det
                const v = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / det
                if (u >= 0 && v >= 0 && u + v <= 1) {
                    lift = Math.max(lift, ground.height(x, z) - ay - u * (by - ay) - v * (cy - ay))
                }
            }
        }
    }
    return lift
}

export class Landing {
    readonly mesh: Mesh
    private points: Float32Array
    constructor(mesh: Mesh) {
        this.mesh = mesh
        this.points = new Float32Array(mesh.vertices.length / 3)
    }
    private pose(r: Rig) {
        const d = r.data, b = this.mesh.vertices
        let height = 0
        for (let i = 0, j = 0; i < b.length; i += 9, j += 3) {
            const x = b[i] ?? 0, y = b[i + 1] ?? 0, z = b[i + 2] ?? 0
            let k = r.offset + Math.floor((b[i + 8] ?? 0) / 32) * 12
            for (let axis = 0; axis < 3; axis++, k += 4) {
                this.points[j + axis] = x * (d[k] ?? 0) + y * (d[k + 1] ?? 0) + z * (d[k + 2] ?? 0) + (d[k + 3] ?? 0)
            }
            height = Math.max(height, this.points[j + 1] ?? 0)
        }
        return height
    }
    // Road actors face along +Z or -Z. On a flat yard the heading is immaterial.
    fall(r: Rig, amount: number, gear?: Landing, ground?: Ground, at?: Origin, facing = 1) {
        const height = this.pose(r)
        gear?.pose(r)
        const x = at?.x ?? 0, y = at?.y ?? 0, z = at?.z ?? 0
        const back = z - facing * height
        const cross = (z + back) / 2
        const grade = ground ? Math.atan2(y - ground.height(x, back), height) : 0
        const bank = ground ? Math.atan(facing * (ground.height(x + 0.5, cross) - ground.height(x - 0.5, cross))) : 0
        const level = Math.PI / 2 + grade
        let tilt = level
        // At rest balance the support under the feet and the head end. A
        // fixed angle leaves the back hovering on a boot or the tip of a hat.
        const settle = clamp((amount - 0.6) * 4)
        let iterations = settle ? 5 : 0
        for (let pass = 0; pass <= iterations; pass++) {
            const final = pass === iterations
            const angle = final ? (level + (tilt - level) * settle) * amount ** 2 : tilt
            const roll = final ? bank * amount ** 2 : bank
            const c = Math.cos(angle), s = Math.sin(angle)
            const u = Math.cos(roll), v = Math.sin(roll)
            let foot = -Infinity, head = -Infinity
            let heelZ = 0, crownZ = 0, low = 0
            for (let part = 0; part < (gear ? 2 : 1); part++) {
                const p = part && gear ? gear.points : this.points
                for (let i = 0; i < p.length; i += 3) {
                    const side = p[i] ?? 0, up = p[i + 1] ?? 0, forward = p[i + 2] ?? 0
                    const high = up * c + forward * s
                    const along = forward * c - up * s
                    const px = x + facing * (side * u - high * v)
                    const pz = z + facing * along
                    const py = side * v + high * u
                    const depth = (ground ? ground.height(px, pz) - y : 0) - py
                    if (final) {
                        low = Math.min(low, py)
                        p[i] = px
                        p[i + 1] = y + py
                        p[i + 2] = pz
                    }
                    if (up < height * 0.5) {
                        if (depth > foot) {
                            foot = depth
                            heelZ = along
                        }
                    } else if (depth > head) {
                        head = depth
                        crownZ = along
                    }
                }
            }
            if (final) {
                let rise = Math.max(foot, head)
                if (ground) {
                    rise = crossings(ground, this.points, this.mesh.indices, rise)
                    if (gear) rise = crossings(ground, gear.points, gear.mesh.indices, rise)
                }
                r.tip(angle, roll, rise + 0.003)
                // The old horizontal cloth clamp must not lift the downhill hem.
                r.data[r.offset + traitsRow * 12 + 4] = Math.min(0, low + rise)
            } else {
                if (Math.abs(foot - head) < 0.0001) iterations = pass + 1
                const correction = Math.atan2(foot - head, Math.max(height * 0.4, heelZ - crownZ))
                tilt = clamp(tilt + correction * Math.cos(grade) ** 2, level - 0.5, level + 0.5)
            }
        }
    }
}
