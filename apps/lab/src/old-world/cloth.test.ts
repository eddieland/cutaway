import assert from 'node:assert/strict'
import { test } from 'node:test'

import { figure } from './actors.ts'
import { standard } from './bodies.ts'
import { crowd } from './life.ts'
import { fabric } from './materials.ts'
import type { Mesh } from './mesh.ts'
import { Rig, traitsRow } from './motion.ts'
import { build } from './world.ts'

// Read the actual packed mesh and the palette sent to the GPU. Test in the actor's frame,
// before the common scaling and rotation of the whole costume.
function points(m: Mesh, rig: Rig, time: number) {
    const out = []
    // Earlier meshes use a single torso joint and the vertex shader’s lateral sway.
    const rigidCape = !m.vertices.some((n, i) => i % 9 === 6 && n === 5 && (m.vertices[i + 2] ?? 0) >= 32)
    for (let i = 0; i < m.vertices.length; i += 9) {
        const [x = 0, y = 0, z = 0, , , , part = 0, dye = 0, surface = 0] = m.vertices.slice(i, i + 9)
        const joint = Math.floor(surface / 32)
        const axis = (offset: number) => {
            const j = joint * 12 + offset
            const d = rig.data
            return x * (d[j] ?? 0) + y * (d[j + 1] ?? 0) + z * (d[j + 2] ?? 0) + (d[j + 3] ?? 0)
        }
        const sway = part === 5 && rigidCape ? 0.22 * Math.sin(2 * time) * (1.54 - y) : 0
        out.push({
            x: axis(0) + sway,
            y: axis(4),
            z: axis(8),
            bindX: x,
            bindZ: z,
            part,
            dye,
            surface: surface % 32,
            bindY: y,
            joint,
        })
    }
    return out
}
type Vertex = ReturnType<typeof points>[number]
type Face = [Vertex, Vertex, Vertex]
function faces(m: Mesh, v: Vertex[], match: (p: Vertex) => boolean) {
    const result: Face[] = []
    for (let i = 0; i < m.indices.length; i += 3) {
        const a = v[m.indices[i] ?? 0],
            b = v[m.indices[i + 1] ?? 0],
            c = v[m.indices[i + 2] ?? 0]
        if (a && b && c && match(a)) {
            result.push([a, b, c])
        }
    }
    return result
}
// A cape is open. Project onto each triangle in x/y and measure through the back in z.
function behind(p: Vertex, cape: Face[]) {
    let worst = 0
    for (const [a, b, c] of cape) {
        const det = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
        if (Math.abs(det) < 1e-9) {
            continue
        }
        const u = ((p.x - a.x) * (c.y - a.y) - (p.y - a.y) * (c.x - a.x)) / det
        const v = ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / det
        if (u >= 0 && v >= 0 && u + v <= 1) {
            worst = Math.max(worst, a.z + (b.z - a.z) * u + (c.z - a.z) * v - p.z)
        }
    }
    return worst
}
// Slice a closed band at the height of the body vertex. Use crossing parity for containment,
// then measure the shortest horizontal distance to the actual rim, including side exits.
function outside(p: Vertex, band: Face[]) {
    let inside = false
    let near = Infinity
    for (const tri of band) {
        let start = false,
            x = 0,
            z = 0
        let prev = tri[2]
        for (const end of tri) {
            if (end.y > p.y !== prev.y > p.y) {
                const k = (p.y - prev.y) / (end.y - prev.y)
                const u = prev.x + (end.x - prev.x) * k
                const v = prev.z + (end.z - prev.z) * k
                if (start) {
                    const dx = u - x,
                        dz = v - z
                    inside = inside !== (z > p.z !== v > p.z && x + ((p.z - z) * dx) / dz > p.x)
                    const f = Math.max(0, Math.min(1, ((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz || 1)))
                    near = Math.min(near, Math.hypot(x + dx * f - p.x, z + dz * f - p.z))
                }
                x = u
                z = v
                start = true
            }
            prev = end
        }
    }
    return inside || near === Infinity ? 0 : near
}
function localPoint(p: Vertex, rig: Rig) {
    const d = rig.data
    const dx = p.x - (d[3] ?? 0),
        dy = p.y - (d[7] ?? 0),
        dz = p.z - (d[11] ?? 0)
    const axis = (i: number) => dx * (d[i] ?? 0) + dy * (d[i + 4] ?? 0) + dz * (d[i + 8] ?? 0)
    return { ...p, x: axis(0), y: axis(1), z: axis(2) }
}
function measure(style: number, body = standard, samples = 48) {
    const m = figure(style, true)
    const rig = new Rig()
    let breaches = 0,
        checked = 0,
        max = 0,
        worst = ''

    for (const motion of ['walk', 'turn', 'stop', 1, 2, 3, 4, 5, 6, 'sack', 'pack', 'basket', 'sit', 'pole']) {
        for (let frame = 0; frame < samples; frame++) {
            const phase = frame / samples,
                time = phase * 0.9
            const step =
                typeof motion === 'string' && motion !== 'stop' && motion !== 'sit'
                    ? 0.73 * Math.sin(phase * Math.PI * 2)
                    : 0
            const turn = motion === 'turn' ? Math.cos(phase * Math.PI * 2) : 0
            const trail = motion === 'stop' ? Math.exp(-phase * 6) : Math.abs(step)
            const load = ['sack', 'pack', 'basket', 'sit', 'pole'].indexOf(String(motion)) + 1
            rig.count = 0
            rig.pose(step, -step, step, typeof motion === 'number' ? motion : 0, phase, time, turn, trail, load, body)
            const vertices = points(m, rig, time)
            const cape = faces(m, vertices, (v) => v.part === 5 && v.dye === 0)

            // Sleeves and plates share an affine transform. Slice them in their common local frame.
            const bind = vertices.map((v) => ({ ...v, x: v.bindX, y: v.bindY, z: v.bindZ }))
            const rigid = !vertices.some((v) => v.part === 21 && v.joint > 0)
            const robe = faces(m, rigid ? bind : vertices, (v) => v.part === 21)
            const hat = faces(m, bind, (v) => v.part === 22)
            const shoulders = faces(
                m,
                bind,
                (v) => (v.part === 3 || v.part === 4) && v.surface === fabric.metal && v.bindY >= 1.292,
            )
            const cuffs = faces(m, bind, (v) => (v.joint === 9 || v.joint === 10) && v.dye === 0)
            assert.equal(robe.length > 0, style === 1)
            assert.equal(cape.length > 0, style >= 2)
            assert.equal(hat.length > 0, style > 0)
            const unique = new Set<string>()
            for (const p of vertices) {
                const key = [p.x, p.y, p.z, p.part].join(',')
                if (unique.has(key)) {
                    continue
                }
                unique.add(key)
                let dist: number
                if (p.part === 0 && (p.dye === 4 || p.dye === 3) && p.bindY >= 1.77 && style > 0) {
                    dist = outside({ ...p, x: p.bindX, y: p.bindY, z: p.bindZ }, hat)
                } else if (p.part === 1 || p.part === 2) {
                    dist = Math.max(outside(rigid && robe.length > 0 ? localPoint(p, rig) : p, robe), behind(p, cape))
                } else if (p.part === 3 || p.part === 4 || (p.part === 0 && p.bindY < 1.6)) {
                    dist = behind(p, cape)
                    const local = { ...p, x: p.bindX, y: p.bindY, z: p.bindZ }
                    const plate = (p.joint === 3 || p.joint === 4) && p.dye === 1 ? outside(local, shoulders) : 0
                    const cuff = (p.joint === 9 || p.joint === 10) && p.dye !== 0 ? outside(local, cuffs) : 0
                    dist = Math.max(dist, plate, cuff)
                } else {
                    continue
                }
                checked++
                if (dist > 0.001) {
                    breaches++
                }
                if (dist > max) {
                    max = dist
                    worst = [motion, frame, p.part, p.joint, p.bindY, p.x, p.y, p.z].join(' ')
                }
            }
        }
    }
    return { style, checked, breaches, max, worst }
}
test('Close garments clear the underlying vertices through the entire movement cycle', () => {
    const rows = [0, 1, 2, 3].map((style) => measure(style))

    for (const row of rows) {
        assert.ok(row.checked > 100000)
        assert.equal(row.breaches, 0, JSON.stringify(rows))
    }
})

test('The shortest and tallest townsfolk clear both skirt and cloak, including under load', () => {
    const bodies = crowd(build())
        .slice(0, 1200)
        .map((p) => p.body)
        .toSorted((a, b) => a.height - b.height)
    const rows = [bodies.at(0), bodies.at(-1)].flatMap((body) => [1, 3].map((style) => measure(style, body, 16)))
    for (const row of rows) {
        assert.equal(row.breaches, 0, JSON.stringify(rows))
    }
})

test('Both extremes land on the heel, with the cape and robe at the floor', () => {
    const rig = new Rig()
    const people = crowd(build())
        .slice(0, 1200)
        .map((p) => p.body)
        .toSorted((a, b) => a.height - b.height)
    for (const body of [people.at(0), people.at(-1)]) {
        for (const style of [1, 3]) {
            const mesh = figure(style, true)
            for (const drop of [0, 0.5, 0.85, 1]) {
                rig.count = 0
                rig.pose(0, 0, 0, 0, 0, 0, 0, 0, 0, body)
                rig.fall(drop)
                const root = 0.2 * drop
                const floor = rig.data[traitsRow * 12 + 4] ?? 0
                let fabricY = Infinity,
                    heel = Infinity
                for (const v of points(mesh, rig, 0)) {
                    if (v.part === 1 || v.part === 2) {
                        heel = Math.min(heel, v.y + root)
                    }
                    if (v.part === 5 || v.part === 21) {
                        fabricY = Math.min(fabricY, Math.max(v.y, floor) + root)
                    }
                }
                assert.ok(heel >= 0 && fabricY >= 0)
                if (drop === 1) {
                    assert.ok(heel < 0.025 && fabricY < 0.01)
                }
            }
        }
    }
})
