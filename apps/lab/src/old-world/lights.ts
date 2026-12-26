import type { View } from './renderer.ts'
import type { World } from './world.ts'

// Keep only the nearest visible pools. Each entry is a position and a flickering intensity.
const limit = 10
export class Lights {
    data = new Float32Array(limit * 4)
    distances = new Float32Array(limit)
    count = 0
    add(view: View, x: number, y: number, z: number, power: number) {
        if (power < 0.01 || !view.visible(x, y, z, 7)) {
            return
        }
        const d = (view.x - x) ** 2 + (view.z - z) ** 2
        let i = this.count
        while (i > 0 && d < (this.distances[i - 1] ?? 0)) {
            i--
        }
        if (i >= limit) {
            return
        }
        if (i < this.count) {
            this.data.copyWithin(i * 4 + 4, i * 4, this.count * 4)
            this.distances.copyWithin(i + 1, i, this.count)
        }
        this.count = Math.min(limit, this.count + 1)
        this.distances[i] = d
        this.data[i * 4] = x
        this.data[i * 4 + 1] = y
        this.data[i * 4 + 2] = z
        this.data[i * 4 + 3] = power
    }
    update(world: World, view: View, t: number, day: number) {
        this.count = 0
        for (const p of world.fires) {
            if (p.until > t) {
                const pulse = 0.95 + 0.13 * Math.sin(t * 13 + p.x) + 0.08 * Math.cos(t * 27 + p.z)
                this.add(view, p.x, p.y + 0.85, p.z, pulse * (1.45 - 0.94 * day))
            }
        }
        for (const p of world.lamps) {
            this.add(view, p.x, p.y, p.z, (1 - day) * 1.73)
        }
    }
}
