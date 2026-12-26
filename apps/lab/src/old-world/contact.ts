import type { Game } from './life.ts'
import type { World } from './world.ts'

// A small rolling field for ambient occlusion on the ground. Rasterize into the same array each
// frame so an open door, a falling tree and a moving heel don't leave a mark behind.
const size = 256
const density = 8
export class Contacts {
    pixels = new Uint8Array(size * size)
    x = 0
    z = 0
    stamp(x: number, z: number, w: number, d: number, falloff: number, strength: number) {
        const u = (x - this.x) * density - 0.5,
            v = (z - this.z) * density - 0.5
        const dx = (w + falloff) * density,
            dz = (d + falloff) * density
        if (u + dx < 0 || v + dz < 0 || u - dx >= size || v - dz >= size) {
            return
        }
        for (let j = Math.max(0, Math.ceil(v - dz)); j <= Math.min(size - 1, v + dz); j++) {
            const b = Math.max(0, Math.abs(j - v) / density - d)
            for (let i = Math.max(0, Math.ceil(u - dx)); i <= Math.min(size - 1, u + dx); i++) {
                const a = Math.max(0, Math.abs(i - u) / density - w)
                const fade = Math.max(0, 1 - (a * a + b * b) / (falloff * falloff))
                const k = j * size + i
                this.pixels[k] = Math.max(this.pixels[k] ?? 0, strength * fade * fade)
            }
        }
    }
    update(world: World, state: Game['state']) {
        this.x = Math.round(state.hero.x) - 16
        this.z = Math.round(state.hero.z) - 16
        this.pixels.fill(0)
        for (const h of world.houses) {
            const { x, z } = h.target
            for (let s = -1; s <= 1; s += 2) {
                this.stamp(x + s * 2.32, z - 2.38, 0.16, 2.47, 0.89, 145)
                this.stamp(x, z - 2.38 + s * 2.32, 2.46, 0.16, 0.85, 133)
            }
        }
        for (let s = -1; s <= 1; s += 2) {
            this.stamp(s * 7, 1, 1.24, 0.59, 0.86, 117)
            this.stamp(s * 8, -5, 1.24, 0.59, 0.86, 117)
            for (let j = 0; j <= 6; j++) {
                this.stamp(s * (4 + j), 9, 0.09, 0.09, 0.33, 139)
            }
            for (let a = -1; a <= 1; a += 2) {
                this.stamp(s * 5, a * 19, 2.24, 2.24, 1, 151)
                this.stamp(s * 19, a * 19, 2.24, 2.24, 1, 151)
                this.stamp(s * 19, a * 12, 0.63, 7, 0.91, 151)
                this.stamp(s * 12, a * 19, 7, 0.63, 0.91, 151)
                this.stamp(world.giant.x + s * 3.1, world.giant.z + a * 3.61, 1.36, 1.41, 1.63, 166)
            }
        }
        this.stamp(-4, -2, 1, 0.78, 0.58, 155)
        this.stamp(4, -3, 0.63, 0.63, 0.65, 152)
        for (const tree of world.trees) {
            this.stamp(tree.x, tree.z, 0.2, 0.2, tree.until > state.time ? 0.36 : 0.82, 149)
        }
        for (let i = -1; i < state.count; i++) {
            const person = i < 0 ? state : state.people[i]
            const p = i < 0 ? state.hero : state.people[i]?.target
            if (!person || !p || Math.abs(p.x - this.x - 16) > 16 || Math.abs(p.z - this.z - 16) > 16) {
                continue
            }
            const dx = Math.cos(person.angle),
                dz = Math.sin(person.angle)
            const stride = 0.84 * Math.sin(person.step)
            for (let s = -1; s <= 1; s += 2) {
                this.stamp(
                    p.x + s * (0.1 * dx - stride * dz),
                    p.z - s * (0.1 * dz + stride * dx),
                    0.06,
                    0.065,
                    0.31,
                    107,
                )
            }
        }
    }
}
