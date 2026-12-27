/** The two pictures the water is made of, painted once at the start from seeded noise. */
import {
    ClampToEdgeWrapping,
    DataTexture,
    FloatType,
    LinearFilter,
    LinearMipmapLinearFilter,
    NearestFilter,
    RGBAFormat,
    RepeatWrapping,
    UnsignedByteType,
} from 'three'

import { ACROSS, ROWS, SHAPES, SLICES } from '../core/wave.ts'
import { pixels, SIDE } from '../noise.ts'

export function paintWater(): DataTexture {
    const data = pixels()
    const texture = new DataTexture(data, SIDE, SIDE, RGBAFormat, UnsignedByteType)
    texture.name = 'water-noise'
    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
    texture.magFilter = LinearFilter
    texture.minFilter = LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = 1
    texture.needsUpdate = true
    return texture
}

function floats(name: string, data: Float32Array<ArrayBuffer>, width: number, height: number): DataTexture {
    const texture = new DataTexture(data, width, height, RGBAFormat, FloatType)
    texture.name = name
    texture.wrapS = ClampToEdgeWrapping
    texture.wrapT = ClampToEdgeWrapping
    texture.magFilter = NearestFilter
    texture.minFilter = NearestFilter
    texture.needsUpdate = true
    return texture
}

/** The same table of curves the rider touches. */
export function sliceTexture(): DataTexture {
    return floats('wave-slices', Float32Array.from(SLICES), ACROSS, ROWS * SHAPES.length)
}

/** A few rows of numbers for every column of the sea. */
export function columnTexture(columns: number, rows: number): { texture: DataTexture; data: Float32Array } {
    const data = new Float32Array(columns * rows * 4)
    return { texture: floats('wave-columns', data, columns, rows), data }
}
