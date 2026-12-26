import { index, region } from './land.ts'
import type { Land } from './land.ts'
import { Mesh, dice, shade } from './mesh.ts'
import type { Batch, View } from './renderer.ts'

export function tuft() {
    const m = new Mesh()
    const roll = dice(855)
    for (let i = 0; i < 8; i++) {
        const x = roll() * 0.31 - 0.16,
            z = roll() * 0.24 - 0.12
        const c = shade(0x91a241, 0.8 + roll() * 0.44)
        m.tri(
            [x, -0.057, z],
            [x + 0.068, -0.05, z + 0.019],
            [x * 1.5, 0.105 + roll() * 0.19, z * 1.35],
            0x3c491c,
            0x566025,
            c,
        )
    }
    return m
}
export function pebble() {
    const m = new Mesh()
    m.tube([0, -0.036, 0], [0.042, 0.057, 0], 0.123, 0.07, 0x91806b, 4)
    return m
}

// Revisit a deterministic neighborhood only, regardless of the area of the land.
export function verge(land: Land, view: View, leaves: Batch, rocks: Batch) {
    const cx = Math.round(view.x + view.si * 9)
    const cz = Math.round(view.z - view.co * 9)
    for (let i = cx - 13; i <= cx + 13; i++) {
        for (let j = cz - 13; j <= cz + 13; j++) {
            const tile = index(i, j)
            if (
                Math.abs(i) > 68 ||
                Math.abs(j) > 68 ||
                land.blocked[tile] === 1 ||
                !view.visible(i, land.floor[tile] ?? 0, j, 1)
            ) {
                continue
            }
            const seed = Math.imul(tile, 0x45d9f3b) >>> 0
            const x = i + ((seed >> 4) & 255) / 256 - 0.5,
                z = j + ((seed >> 14) & 255) / 256 - 0.5
            const a = Math.abs(x),
                b = Math.abs(z)
            if (a + b < 10.8 || Math.min(a, b) < 1.94) {
                continue
            }
            const area = region(x, z)
            const turf = area === 0 || area === 3 || area === 5
            const grass = turf && seed % 5 !== 2
            if (!turf && seed % 4 !== 0) {
                continue
            }
            const batch = grass ? leaves : rocks
            const o = batch.size++ * 12
            const data = batch.data
            data[o] = x
            data[o + 1] = land.height(x, z)
            data[o + 2] = z
            data[o + 3] = (seed & 15) * 0.4
            data[o + 4] = 0.52 + (seed % 31) * 0.029
            data[o + 5] = 0
            data[o + 6] = 0.71 + (seed % 13) * 0.04
        }
    }
}
