import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

import { clamp, tau } from './bay.ts'
import { hash } from './paint.ts'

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
    const data = Uint8Array.from(values, (v, i) => Math.round(255 * (i % 4 === 3 ? hash(i) : clamp(0.5 + v * 0.65))))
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
