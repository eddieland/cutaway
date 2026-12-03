/**
 * Colour for the faces the bake invents: a box's sides, a stand-in's blocks.
 *
 * A kit model is coloured by UVs into one palette texture, so a made-up face needs a UV too. Which? The
 * colour the face replaces is a mix: a wall is brick and windows and an awning. Taking the commonest of those
 * gives a wall of solid brick, which from far away is visibly redder than the wall it stands in for. So the
 * face takes the *average* colour of the surface it replaces, and then the palette is searched for the point
 * that comes nearest to it.
 */
import { FLOATS_PER_VERTEX } from '@cutaway/core'
import type { MeshSource } from '@cutaway/core'

import type { Picture } from './png.ts'

/** The palette is searched on a grid this fine. Its swatches are smooth, so nothing is hidden between points. */
const SEARCH = 128
/** The display's curve, near enough: averaging is done in light, not in the bytes that encode it. */
const GAMMA = 2.2

export class Palette {
    readonly #picture: Picture
    /** The search grid's colours, three floats a point, in linear light. */
    readonly #grid = new Float32Array(SEARCH * SEARCH * 3)

    constructor(picture: Picture) {
        this.#picture = picture
        for (let j = 0; j < SEARCH; j++) {
            for (let i = 0; i < SEARCH; i++) {
                this.linearAt((i + 0.5) / SEARCH, (j + 0.5) / SEARCH, this.#grid, (j * SEARCH + i) * 3)
            }
        }
    }

    /** The palette's colour at a UV, in linear light, written to `out` at `at`. V runs down, as in glTF. */
    linearAt(u: number, v: number, out: Float32Array, at: number): void {
        const { width, height, rgba } = this.#picture
        const x = Math.min(width - 1, Math.max(0, Math.floor(u * width)))
        const y = Math.min(height - 1, Math.max(0, Math.floor(v * height)))
        for (let channel = 0; channel < 3; channel++) {
            out[at + channel] = ((rgba[(y * width + x) * 4 + channel] ?? 0) / 255) ** GAMMA
        }
    }

    /** The UV whose colour is nearest to a colour given in linear light. Nearness is judged as the eye would. */
    nearestUv(r: number, g: number, b: number): [number, number] {
        const grid = this.#grid
        const wantR = r ** (1 / GAMMA)
        const wantG = g ** (1 / GAMMA)
        const wantB = b ** (1 / GAMMA)
        let best = 0
        let bestDistance = Infinity
        for (let p = 0; p < SEARCH * SEARCH; p++) {
            const dr = (grid[p * 3] ?? 0) ** (1 / GAMMA) - wantR
            const dg = (grid[p * 3 + 1] ?? 0) ** (1 / GAMMA) - wantG
            const db = (grid[p * 3 + 2] ?? 0) ** (1 / GAMMA) - wantB
            const distance = dr * dr + dg * dg + db * db
            if (distance < bestDistance) {
                bestDistance = distance
                best = p
            }
        }
        return [((best % SEARCH) + 0.5) / SEARCH, (Math.floor(best / SEARCH) + 0.5) / SEARCH]
    }
}

/**
 * The average colour, in linear light and by area, of the part of `mesh` that `faces` picks out. `faces` is given
 * each triangle's unit normal. If it picks nothing, the whole mesh is averaged; a mesh with no area is black.
 */
export function averageColour(
    mesh: MeshSource,
    palette: Palette,
    faces: (nx: number, ny: number, nz: number) => boolean,
): [number, number, number] {
    const at = (index: number, offset: number): number => mesh.vertices[index * FLOATS_PER_VERTEX + offset] ?? 0
    const colour = new Float32Array(3)
    for (const choosy of [true, false]) {
        let r = 0
        let g = 0
        let b = 0
        let total = 0
        for (let t = 0; t < mesh.indices.length; t += 3) {
            const i0 = mesh.indices[t] ?? 0
            const i1 = mesh.indices[t + 1] ?? 0
            const i2 = mesh.indices[t + 2] ?? 0
            const ux = at(i1, 0) - at(i0, 0)
            const uy = at(i1, 1) - at(i0, 1)
            const uz = at(i1, 2) - at(i0, 2)
            const vx = at(i2, 0) - at(i0, 0)
            const vy = at(i2, 1) - at(i0, 1)
            const vz = at(i2, 2) - at(i0, 2)
            const fx = uy * vz - uz * vy
            const fy = uz * vx - ux * vz
            const fz = ux * vy - uy * vx
            const area = Math.hypot(fx, fy, fz)
            if (area === 0 || (choosy && !faces(fx / area, fy / area, fz / area))) {
                continue
            }
            // A swatch is smooth, so its colour at the triangle's middle stands for the whole triangle.
            palette.linearAt(
                (at(i0, 6) + at(i1, 6) + at(i2, 6)) / 3,
                (at(i0, 7) + at(i1, 7) + at(i2, 7)) / 3,
                colour,
                0,
            )
            r += (colour[0] ?? 0) * area
            g += (colour[1] ?? 0) * area
            b += (colour[2] ?? 0) * area
            total += area
        }
        if (total > 0) {
            return [r / total, g / total, b / total]
        }
    }
    return [0, 0, 0]
}

/** The UV of the palette colour nearest to `averageColour` of the same faces. */
export function averageUv(
    mesh: MeshSource,
    palette: Palette,
    faces: (nx: number, ny: number, nz: number) => boolean,
): [number, number] {
    return palette.nearestUv(...averageColour(mesh, palette, faces))
}
