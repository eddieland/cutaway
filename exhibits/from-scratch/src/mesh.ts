import type { Mat4 } from '@cutaway/core'

import { createCorner, fillTriangle, project } from './technique.ts'
import type { Corner, FillOptions, Picture, Program, Tally } from './technique.ts'

/**
 * The model every room draws: triangles as plain arrays, in the model's own space (it stands on y = 0, centered
 * on the origin). Vertices are not shared between triangles whose surfaces differ, so a triangle is three
 * consecutive indices and nothing more.
 */
export interface Model {
    readonly vertexCount: number
    readonly triangleCount: number
    /** xyz per vertex. */
    readonly positions: Float32Array
    /** The way the surface faces at each vertex, smoothed across soft edges. */
    readonly normals: Float32Array
    /** Linear RGB per vertex. */
    readonly colors: Float32Array
    /** Texture coordinates per vertex. Only the floor tile has a texture: elsewhere they are 0, 0. */
    readonly uvs: Float32Array
    /** 1 for a vertex of the textured floor, 0 elsewhere. */
    readonly textured: Uint8Array
    /** Three vertex numbers per triangle. */
    readonly indices: Uint32Array
    /** Where each part's triangles start: the floor tile first, then each part given, then the total. */
    readonly partStart: Uint32Array
}

/** One piece to put in a model: a mesh, where it stands, and its colors. */
export interface ModelPart {
    readonly positions: ArrayLike<number>
    readonly normals: ArrayLike<number>
    /** Linear RGB per vertex. */
    readonly colors: ArrayLike<number>
    readonly indices: ArrayLike<number>
    readonly x: number
    readonly z: number
    readonly yawRad: number
    readonly scale: number
}

/** Half the floor tile's width, in the model's units. */
export const TILE_HALF_M = 1.15
/** The floor tile is this many triangles: a grid, so that blending per vertex has vertices to blend between. */
const TILE_CELLS = 2

/**
 * Put the parts together on a square floor tile. The tile is the only textured thing: its texture coordinates run
 * 0 to 1 across it, and a checkerboard is painted there by whoever draws it.
 */
export function assembleModel(parts: readonly ModelPart[]): Model {
    const tileVertices = (TILE_CELLS + 1) ** 2
    let vertexCount = tileVertices
    let indexCount = TILE_CELLS * TILE_CELLS * 6
    for (const part of parts) {
        vertexCount += part.positions.length / 3
        indexCount += part.indices.length
    }
    const model = {
        vertexCount,
        triangleCount: indexCount / 3,
        positions: new Float32Array(vertexCount * 3),
        normals: new Float32Array(vertexCount * 3),
        colors: new Float32Array(vertexCount * 3),
        uvs: new Float32Array(vertexCount * 2),
        textured: new Uint8Array(vertexCount),
        indices: new Uint32Array(indexCount),
        partStart: new Uint32Array(parts.length + 2),
    }

    // The tile: a grid of vertices facing up.
    for (let row = 0; row <= TILE_CELLS; row++) {
        for (let column = 0; column <= TILE_CELLS; column++) {
            const v = row * (TILE_CELLS + 1) + column
            const u = column / TILE_CELLS
            const w = row / TILE_CELLS
            model.positions.set([(u * 2 - 1) * TILE_HALF_M, 0, (w * 2 - 1) * TILE_HALF_M], v * 3)
            model.normals.set([0, 1, 0], v * 3)
            model.colors.set([0.55, 0.57, 0.6], v * 3)
            model.uvs.set([u, w], v * 2)
            model.textured[v] = 1
        }
    }
    let index = 0
    for (let row = 0; row < TILE_CELLS; row++) {
        for (let column = 0; column < TILE_CELLS; column++) {
            const v = row * (TILE_CELLS + 1) + column
            const below = v + TILE_CELLS + 1
            model.indices.set([v, below, v + 1, v + 1, below, below + 1], index)
            index += 6
        }
    }

    let vertex = tileVertices
    for (const [p, part] of parts.entries()) {
        model.partStart[p + 1] = index / 3
        const cos = Math.cos(part.yawRad)
        const sin = Math.sin(part.yawRad)
        const count = part.positions.length / 3
        for (let v = 0; v < count; v++) {
            const x = part.positions[v * 3] ?? 0
            const y = part.positions[v * 3 + 1] ?? 0
            const z = part.positions[v * 3 + 2] ?? 0
            const nx = part.normals[v * 3] ?? 0
            const nz = part.normals[v * 3 + 2] ?? 0
            const to = (vertex + v) * 3
            model.positions[to] = (x * cos + z * sin) * part.scale + part.x
            model.positions[to + 1] = y * part.scale
            model.positions[to + 2] = (z * cos - x * sin) * part.scale + part.z
            model.normals[to] = nx * cos + nz * sin
            model.normals[to + 1] = part.normals[v * 3 + 1] ?? 0
            model.normals[to + 2] = nz * cos - nx * sin
            model.colors[to] = part.colors[v * 3] ?? 0
            model.colors[to + 1] = part.colors[v * 3 + 1] ?? 0
            model.colors[to + 2] = part.colors[v * 3 + 2] ?? 0
        }
        for (let i = 0; i < part.indices.length; i++) {
            model.indices[index + i] = (part.indices[i] ?? 0) + vertex
        }
        index += part.indices.length
        vertex += count
    }
    model.partStart[parts.length + 1] = index / 3
    return model
}

/**
 * Round the soft edges. The kit's models are faceted: each face has its own vertices and its own normal. Where
 * faces that meet at one point differ by less than `creaseRad`, give them all the average, so that light blended
 * between vertices has something to blend. Sharp edges (a wall meeting a roof) keep their own.
 */
export function smoothNormals(model: Model, creaseRad: number): void {
    const { positions, normals, vertexCount } = model
    const minDot = Math.cos(creaseRad)
    // Vertices at the same place, found through a table keyed by the position rounded to a tenth of a millimeter.
    const groups = new Map<string, number[]>()
    for (let v = 0; v < vertexCount; v++) {
        const key = [0, 1, 2].map((k) => Math.round((positions[v * 3 + k] ?? 0) * 1e4)).join(',')
        const group = groups.get(key)
        if (group === undefined) {
            groups.set(key, [v])
        } else {
            group.push(v)
        }
    }
    const smoothed = new Float32Array(normals)
    for (const group of groups.values()) {
        for (const v of group) {
            let sx = 0
            let sy = 0
            let sz = 0
            for (const other of group) {
                const dot =
                    (normals[v * 3] ?? 0) * (normals[other * 3] ?? 0) +
                    (normals[v * 3 + 1] ?? 0) * (normals[other * 3 + 1] ?? 0) +
                    (normals[v * 3 + 2] ?? 0) * (normals[other * 3 + 2] ?? 0)
                if (dot >= minDot) {
                    sx += normals[other * 3] ?? 0
                    sy += normals[other * 3 + 1] ?? 0
                    sz += normals[other * 3 + 2] ?? 0
                }
            }
            const length = Math.hypot(sx, sy, sz) || 1
            smoothed.set([sx / length, sy / length, sz / length], v * 3)
        }
    }
    normals.set(smoothed)
}

/** Vertices after `project`, one `Corner` each, reused from frame to frame. */
export interface Projected {
    readonly corners: Corner[]
    /** 1 where the vertex is in front of the eye. */
    readonly ahead: Uint8Array
}

export function createProjected(model: Model): Projected {
    return {
        corners: Array.from({ length: model.vertexCount }, () => createCorner()),
        ahead: new Uint8Array(model.vertexCount),
    }
}

/** Moves one vertex before the camera sees it: writes the new place into `out` as x, y, z. */
export type VertexProgram = (vertex: number, x: number, y: number, z: number, out: Float32Array) => void

const moved = new Float32Array(3)

/**
 * Step one for every vertex of a model: land it on the picture and hand it what it carries. `turn` spins the
 * model about its upright axis first, and `move`, if given, is a program run on each vertex before that: a vertex
 * shader.
 */
export function projectModel(
    model: Model,
    camera: Mat4,
    turnRad: number,
    picture: Picture,
    out: Projected,
    tally: Tally,
    move?: VertexProgram,
): void {
    const cos = Math.cos(turnRad)
    const sin = Math.sin(turnRad)
    const { positions, normals, colors, uvs } = model
    for (let v = 0; v < model.vertexCount; v++) {
        let x = positions[v * 3] ?? 0
        let y = positions[v * 3 + 1] ?? 0
        let z = positions[v * 3 + 2] ?? 0
        if (move !== undefined) {
            move(v, x, y, z, moved)
            x = moved[0] ?? 0
            y = moved[1] ?? 0
            z = moved[2] ?? 0
        }
        const corner = out.corners[v]
        if (corner === undefined) {
            continue
        }
        out.ahead[v] = project(camera, x * cos + z * sin, y, z * cos - x * sin, picture, corner) ? 1 : 0
        const nx = normals[v * 3] ?? 0
        const nz = normals[v * 3 + 2] ?? 0
        corner.nx = nx * cos + nz * sin
        corner.ny = normals[v * 3 + 1] ?? 0
        corner.nz = nz * cos - nx * sin
        corner.r = colors[v * 3] ?? 0
        corner.g = colors[v * 3 + 1] ?? 0
        corner.b = colors[v * 3 + 2] ?? 0
        corner.u = uvs[v * 2] ?? 0
        corner.v = uvs[v * 2 + 1] ?? 0
        tally.vertices += 1
    }
}

/**
 * Step two for triangles `from` up to `to` of a projected model. A triangle with a corner behind the eye is left
 * out: a full renderer would cut it at the eye's near limit, and the hall never puts its camera inside the model.
 * `each`, if given, is told each triangle's number just before it is filled.
 */
export function fillModel(
    model: Model,
    projected: Projected,
    picture: Picture,
    program: Program,
    options: FillOptions,
    tally: Tally,
    from = 0,
    to = model.triangleCount,
    each?: (triangle: number) => void,
): void {
    const { indices } = model
    const { corners, ahead } = projected
    for (let triangle = from; triangle < to; triangle++) {
        const ia = indices[triangle * 3] ?? 0
        const ib = indices[triangle * 3 + 1] ?? 0
        const ic = indices[triangle * 3 + 2] ?? 0
        const a = corners[ia]
        const b = corners[ib]
        const c = corners[ic]
        if (a === undefined || b === undefined || c === undefined || ahead[ia] === 0 || ahead[ib] === 0) {
            continue
        }
        if (ahead[ic] === 0) {
            continue
        }
        each?.(triangle)
        fillTriangle(picture, a, b, c, program, options, tally)
    }
}
