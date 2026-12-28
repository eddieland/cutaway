import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

import { clamp, tau } from './bay.ts'
import { hash } from './paint.ts'

// A sparse layer of air cells in the spare channel. Each has a meniscus,
// a translucent centre and a small catchlight. Wrap the whole footprint so
// that filtering across an edge also works on the smaller mip levels.
function airCells(data: Uint8Array, size: number) {
    for (let i = 0; i < 3150; i++) {
        const cx = hash(4 * i) * size
        const cy = hash(4 * i + 1) * size
        const radius = 0.86 + 4.6 * hash(4 * i + 2) ** 4
        const opacity = 0.52 + 0.48 * hash(4 * i + 3)
        const d = radius + 0.6
        for (let y = Math.ceil(cy - d); y <= cy + d; y++) {
            for (let x = Math.ceil(cx - d); x <= cx + d; x++) {
                const u = (x - cx) / radius
                const v = (y - cy) / radius
                const r = Math.hypot(u, v)
                const rim = clamp(1 - Math.abs(r - 0.79) * 3)
                const shine = clamp(1 - Math.hypot(u + 0.33, v + 0.48) * 2.3)
                const veil = 0.17 + 0.51 / radius + 0.47 * rim + 0.72 * shine
                const a = clamp(veil * opacity) * clamp(0.5 + (1 - r) * radius)
                const k = 4 * (((y + size) % size) * size + ((x + size) % size)) + 3
                data[k] = Math.max(data[k] ?? 0, Math.round(255 * a))
            }
        }
    }
}

// Unitless spectrum of capillary waves, evaluated once on the CPU. Different
// rotations and speeds break up the phase between the larger swells.
export function chop() {
    const n = 256
    const values = new Float32Array(n * n * 4)
    const sine = Float32Array.from({ length: n }, (_, i) => Math.sin((i * tau) / n))
    for (let i = 1; i <= 108; i++) {
        const wave = 2 + hash(i + 6) ** 2 * 41
        const az = hash(i) * tau
        const a = Math.round(wave * Math.cos(az))
        const b = Math.round(wave * Math.sin(az))
        const offset = Math.floor(hash(i * 19) * 256)
        const amp = 0.044 * Math.sqrt(9 / wave)
        for (let j = 0; j < n * n; j++) {
            const u = (a * (j % 256) + b * Math.floor(j / 256) + offset) & 255
            const h = (sine[u] ?? 0) * amp
            const i0 = j * 4
            values[i0] = (values[i0] ?? 0) + (a / wave) * h
            values[i0 + 1] = (values[i0 + 1] ?? 0) + (b / wave) * h
            values[i0 + 2] = (values[i0 + 2] ?? 0) + amp * (sine[(u + 64) & 255] ?? 0)
        }
    }
    const data = Uint8Array.from(values, (v, i) => (i % 4 === 3 ? 0 : Math.round(255 * clamp(0.5 + v * 0.65))))
    airCells(data, n)
    const map = new DataTexture(data, n, n)
    map.name = 'sunloop-capillary'
    map.wrapS = RepeatWrapping
    map.wrapT = RepeatWrapping
    map.magFilter = LinearFilter
    map.minFilter = LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.needsUpdate = true
    return map
}
