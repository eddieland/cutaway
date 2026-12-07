import { BufferAttribute, BufferGeometry } from 'three'
import type { Texture } from 'three'
import { float, texture, uv, vec2, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { WebGPURenderer } from 'three/webgpu'

import { TraceFrame } from '@cutaway/gfx'
import type { ArtKit, KitModel } from '@cutaway/gfx'

import { assembleModel, smoothNormals } from './mesh.ts'
import type { Model, ModelPart } from './mesh.ts'

/** The kit's palette texture, read back from the graphics card so that script can color with it too. */
export interface Palette {
    readonly sizePx: number
    /** Linear RGBA bytes, top row first. */
    readonly rgba: Uint8Array
}

const PALETTE_PX = 64
/** Faces that meet at less than this are rounded into each other (the water tower's tank); sharper ones stay. */
const CREASE_RAD = 0.9

/**
 * The art kit's models take their colors from one small texture, which lives on the graphics card. Script cannot
 * read it there, so draw it once into a small target and read that back: the one time in this exhibit that
 * numbers travel from the card to script.
 */
export async function readPalette(renderer: WebGPURenderer, kitTexture: Texture): Promise<Palette> {
    const material = new MeshBasicNodeMaterial()
    // The kit's texture starts at the top-left, the quad's v at the bottom.
    material.colorNode = vec4(texture(kitTexture, vec2(uv().x, float(1).sub(uv().y))).rgb, 1)
    material.fog = false
    const frame = new TraceFrame('from-scratch-palette', material)
    frame.draw(renderer, PALETTE_PX, PALETTE_PX)
    const rgba = await frame.read(renderer)
    frame.dispose()
    material.dispose()
    return { sizePx: PALETTE_PX, rgba }
}

/** One kit model as a part: its triangles, and a color for each vertex looked up in the palette. */
function kitPart(model: KitModel, palette: Palette, x: number, z: number, yawRad: number, scale: number): ModelPart {
    const { geometry } = model
    const positions = geometry.getAttribute('position').array
    const uvs = geometry.getAttribute('uv').array
    const colors = new Float32Array(positions.length)
    for (let v = 0; v < positions.length / 3; v++) {
        const px = Math.min(palette.sizePx - 1, Math.max(0, Math.floor((uvs[v * 2] ?? 0) * palette.sizePx)))
        const py = Math.min(palette.sizePx - 1, Math.max(0, Math.floor((uvs[v * 2 + 1] ?? 0) * palette.sizePx)))
        const at = (py * palette.sizePx + px) * 4
        colors[v * 3] = (palette.rgba[at] ?? 0) / 255
        colors[v * 3 + 1] = (palette.rgba[at + 1] ?? 0) / 255
        colors[v * 3 + 2] = (palette.rgba[at + 2] ?? 0) / 255
    }
    return {
        positions,
        normals: geometry.getAttribute('normal').array,
        colors,
        indices: geometry.getIndex()?.array ?? [],
        x,
        z,
        yawRad,
        scale,
    }
}

/**
 * The model on every stand: a water tower, two bushes, a crate and a bench on a checkered tile. A few hundred
 * triangles, so that one triangle is still a thing you can point at.
 */
export function buildSpecimen(kit: ArtKit, palette: Palette): Model {
    const model = assembleModel([
        kitPart(kit.model('watertower'), palette, -0.1, -0.2, 0.5, 1.75),
        kitPart(kit.model('bush'), palette, 0.72, 0.5, 0.3, 1.5),
        kitPart(kit.model('bush'), palette, -0.82, 0.62, 2.1, 1.15),
        kitPart(kit.model('box_A'), palette, 0.55, -0.62, 0.4, 1.7),
        kitPart(kit.model('bench'), palette, -0.15, 0.82, 0, 1.6),
    ])
    smoothNormals(model, CREASE_RAD)
    return model
}

const CORNERS = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
] as const

/**
 * The same model as the graphics card wants it: every triangle with three vertices of its own. Beside what each
 * vertex carries, it is told which corner of its triangle it is (for the Lens to draw edges) and what the
 * triangle's first corner carries (for the switch that stops blending).
 */
export function createSpecimenGeometry(model: Model): BufferGeometry {
    const count = model.triangleCount * 3
    const arrays = {
        position: new Float32Array(count * 3),
        normal: new Float32Array(count * 3),
        color: new Float32Array(count * 3),
        uv: new Float32Array(count * 2),
        corner: new Float32Array(count * 3),
        cornerNormal: new Float32Array(count * 3),
        cornerColor: new Float32Array(count * 3),
        cornerUv: new Float32Array(count * 2),
    }
    for (let i = 0; i < count; i++) {
        const v = model.indices[i] ?? 0
        const first = model.indices[i - (i % 3)] ?? 0
        arrays.position.set(model.positions.subarray(v * 3, v * 3 + 3), i * 3)
        arrays.normal.set(model.normals.subarray(v * 3, v * 3 + 3), i * 3)
        arrays.color.set(model.colors.subarray(v * 3, v * 3 + 3), i * 3)
        arrays.uv.set(model.uvs.subarray(v * 2, v * 2 + 2), i * 2)
        arrays.corner.set(CORNERS[i % 3] ?? CORNERS[0], i * 3)
        arrays.cornerNormal.set(model.normals.subarray(first * 3, first * 3 + 3), i * 3)
        arrays.cornerColor.set(model.colors.subarray(first * 3, first * 3 + 3), i * 3)
        arrays.cornerUv.set(model.uvs.subarray(first * 2, first * 2 + 2), i * 2)
    }
    const geometry = new BufferGeometry()
    for (const [name, array] of Object.entries(arrays)) {
        geometry.setAttribute(name, new BufferAttribute(array, name.toLowerCase().endsWith('uv') ? 2 : 3))
    }
    return geometry
}
