import { clamp, dice } from './mesh.ts'

// One repeating swatch per layer. Red is value, green is a wear or joint mask.
// Texture arrays keep adjacent patterns apart even at the smallest mip.
export const fabric = {
    plain: 0,
    stone: 1,
    plaster: 2,
    plank: 3,
    tile: 4,
    straw: 5,
    cloth: 6,
    mail: 7,
    bark: 8,
    cobble: 9,
    grass: 10,
    snow: 11,
    sand: 12,
    ash: 13,
    path: 14,
    metal: 15,
    cloud: 16,
    brass: 17,
    linen: 18,
    leather: 19,
} as const
const side = 128
const layers = Object.keys(fabric).length
export const swatchBytes = (layers * 2 * (side * side * 4 - 1)) / 3
export const materialIds = Object.entries(fabric)
    .map(([key, value]) => `const float ${key.toUpperCase()}=${value}.;`)
    .join('\n')

export function patterns() {
    const random = dice(353)
    const pixels = new Uint8Array(side * side * layers * 2)
    function dot(layer: number, x: number, y: number, value: number, mask = 0) {
        const i = ((layer * side + (y & 127)) * side + (x & 127)) * 2
        pixels[i] = clamp(value, 0, 255)
        pixels[i + 1] = clamp(mask, 0, 255)
    }
    for (let y = 0; y < side; y++) {
        for (let x = 0; x < side; x++) {
            const grain = random() - 0.5
            const wave = Math.sin(y * 0.196 + Math.sin(x * 0.098) * 1.6)
            const patch = Math.cos(x * 0.147 + wave * 1.2) * Math.sin(y * 0.098)
            const line = y + Math.round(1.4 * Math.sin(x * 0.098))
            dot(fabric.stone, x, y, 128 + grain * 21 + patch * 6, random() * 180 + patch * 57)
            dot(fabric.plaster, x, y, 128 + grain * 11 + patch * 7)
            dot(
                fabric.plank,
                x,
                y,
                (y % 16 === 0 ? 78 : y % 16 === 1 ? 150 : 124) + grain * 12 + 9 * Math.sin(line * 7),
            )
            dot(fabric.bark, x, y, 119 + grain * 25 + wave * 6 + Math.cos(x * 1.57 + wave) * 15)
            dot(fabric.straw, x, y, 125 + grain * 23 + Math.sin(x * 2.36) * 12 - (y % 24 < 3 ? 21 : 0))
            // Keep the same random stream for the landscape. No bright wear mask on wool.
            const thread = random() - 0.5
            const weave = (x + y) % 2 ? 1 : -1
            dot(fabric.cloth, x, y, 128 + thread * 3 + weave * 1.4 + patch * 2)
            dot(fabric.linen, x, y, 130 + grain * 3 + weave * 2 + wave * 1.5)
            dot(fabric.leather, x, y, 124 + thread * 4 + patch * 8 + wave * 3)
            const link = (x + Math.floor(y / 4) * 3) % 8
            dot(fabric.mail, x, y, (y + Math.abs(link - 4)) % 4 === 0 ? 73 : link === 2 ? 175 : 126, random() * 210)
            dot(fabric.metal, x, y, 129 + grain * 11 + wave * 3, random() * 104)
            dot(fabric.brass, x, y, 125 + grain * 17 + wave * 5, 126 + patch * 113)
            dot(fabric.grass, x, y, 123 + grain * 24 + patch * 12, 122 + grain * 87 + patch * 68 + wave * 33)
            dot(fabric.path, x, y, 127 + grain * 14 + patch * 6, random() * 150)
            dot(fabric.snow, x, y, 134 + grain * 6 + patch * 4)
            dot(fabric.sand, x, y, 128 + grain * 9 + Math.floor(wave * 2) * 3)
            dot(fabric.ash, x, y, 121 + grain * 27 + patch * 14)
        }
    }
    function block(layer: number, paving: boolean, left: number, top: number, w: number, h: number) {
        const tone = 114 + random() * 23
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const edge = Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y)
                const broken = edge < 1.2 + random() * 1.7
                const joint = x === 0 || y === 0 || broken
                const bevel = x === 1 || y === 1 ? 15 : x === w - 1 || y === h - 1 ? -9 : 0
                const value = joint ? (paving ? 81 : 62) : tone + bevel + (paving ? 0 : (24 * y) / h - 8)
                dot(layer, left + x, top + y, value + random() * 12, joint ? 0 : tone + random() * 80)
            }
        }
    }
    for (const layer of [fabric.tile, fabric.cobble]) {
        const paving = layer === fabric.cobble
        const rows = paving ? 10 : 6
        for (let j = 0; j < rows; j++) {
            const start = j % 2 === 0 ? 0 : -11
            const top = Math.floor((j * side) / rows)
            const h = Math.floor(((j + 1) * side) / rows) - top
            let left = start
            while (left < start + side) {
                let w = paving ? 13 + Math.floor(random() * 15) : 16
                if (left + w > start + side - 10) {
                    w = start + side - left
                }
                block(layer, paving, left, top, w, h)
                left += w
            }
        }
    }
    for (let i = 0; i < 470; i++) {
        const x = Math.floor(random() * 128),
            y = Math.floor(random() * 128)
        const tone = 91 + random() * 69
        for (let j = 0; j < 4; j++) {
            dot(fabric.grass, x + (j >> 1), y + j, tone + j * 6, random() * 255)
            dot(fabric.bark, x, y + j * 2, tone - 17)
            dot(fabric.straw, x, y + j, tone + 8)
        }
        if (i % 5 === 0) {
            for (const layer of [fabric.path, fabric.sand, fabric.grass, fabric.ash]) {
                dot(layer, x, y, 89)
                dot(layer, x + 1, y, 100)
                dot(layer, x, y + 1, 153)
            }
            dot(fabric.metal, x, y, 93, 251)
            dot(fabric.metal, x + 1, y + 1, 157, 228)
            dot(fabric.plaster, x, y, 98)
            dot(fabric.stone, x, y, 97)
        }
    }
    for (let i = 0; i < 126; i++) {
        const x = Math.floor(random() * 128),
            y = Math.floor(random() * 128)
        const length = 3 + random() * 13
        for (let k = 0; k < length; k++) {
            // Skip the old contrast stitches. Preserve the following stone and tile patterns.
            random()
            random()
            dot(fabric.stone, x + k, y + Math.floor(Math.sin(k * 0.36)), 102 + random() * 24, random() * 150)
            dot(fabric.tile, x, y + k, 99 + random() * 31)
            if (i < 12) {
                const crack = x + Math.round(1.22 * Math.cos(k * 0.52))
                dot(fabric.plaster, crack, y + k, 71)
                dot(fabric.plaster, crack + 1, y + k, 146)
            }
        }
    }
    // Stack rounded lobes in pixel rows, then cut a level base and a bright sunward rim.
    for (let i = 0; i < 28; i++) {
        const cx = Math.floor(random() * 128),
            cy = Math.floor(random() * 128)
        for (let k = 0; k < 6; k++) {
            const dx = Math.floor(random() * 25 - 12)
            const r = 4 + random() * 6 - Math.abs(dx) * 0.23
            for (let x = -10; x <= 10; x++) {
                const height = Math.sqrt(Math.max(0, r * r - x * x)) * 0.74
                for (let y = 0; y < height; y++) {
                    const v = height - y < 1.1 ? 246 : 124 + y * 13
                    dot(fabric.cloud, cx + x + dx, cy + y, v, 234)
                }
            }
        }
    }
    return pixels
}

export function swatches(gl: WebGL2RenderingContext) {
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture())
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RG8, side, side, layers, 0, gl.RG, gl.UNSIGNED_BYTE, patterns())
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
    gl.activeTexture(gl.TEXTURE0)
}
