/**
 * The crowd's bake (E22, decision D43): one rigged character becomes a mesh a phone can draw ten thousand
 * times, and a table of poses the GPU can read.
 *
 *   1. Gather the character's skinned parts into one mesh and weld it by position.
 *   2. Simplify it with the meshopt simplifier the kit's LOD chains use (D35).
 *   3. Give each surviving triangle one colour, and each vertex its two strongest bones.
 *   4. For every frame of every chosen clip, walk the skeleton and write each bone's matrix into the table.
 */
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'

import { CROWD_POSE_STRIDE, CROWD_VERTEX_FLOATS, crowdLayout, toHalf, writeCrowd } from '@cutaway/core'
import type { CrowdClip, CrowdManifest } from '@cutaway/core'

import { loadGlb } from './glb.ts'
import type { Glb, GlbAnimation } from './glb.ts'

export interface CrowdClipChoice {
    readonly name: string
    readonly loop: boolean
}

export interface BakedCrowd {
    readonly bin: Uint8Array
    readonly manifest: CrowdManifest
    readonly texture: Uint8Array
}

/**
 * The clips the crowd is baked with, of the pack's 95. Each is a row of the reveal's wall and about 30 kB;
 * E22 wants variety, E41 wants a walk, a hit, a death and a way to arrive.
 */
export const CROWD_CLIPS: readonly CrowdClipChoice[] = [
    { name: 'Idle', loop: true },
    { name: 'Walking_A', loop: true },
    { name: 'Walking_D_Skeletons', loop: true },
    { name: 'Running_A', loop: true },
    { name: 'Cheer', loop: true },
    { name: 'Taunt', loop: true },
    { name: '1H_Melee_Attack_Chop', loop: true },
    { name: 'Unarmed_Melee_Attack_Kick', loop: true },
    { name: 'Jump_Full_Short', loop: true },
    { name: 'Hit_A', loop: true },
    { name: 'Death_A', loop: false },
    { name: 'Spawn_Ground', loop: false },
]
/** What the simplifier is asked for. The character has 5,288 as drawn by its author. */
export const CROWD_TRIANGLES = 420

/** Frames of animation baked per second. The pack's clips are keyed at this rate, so a frame is a key. */
const FPS = 30

type Mat = Float64Array

function multiply(a: Mat, b: Mat): Mat {
    const out = new Float64Array(16)
    for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
            let sum = 0
            for (let k = 0; k < 4; k++) {
                sum += (a[k * 4 + r] ?? 0) * (b[c * 4 + k] ?? 0)
            }
            out[c * 4 + r] = sum
        }
    }
    return out
}

/** Translation, rotation (a quaternion) and scale as one column-major matrix. */
function compose(t: ArrayLike<number>, q: ArrayLike<number>, s: ArrayLike<number>): Mat {
    const [qx = 0, qy = 0, qz = 0, qw = 1] = [q[0], q[1], q[2], q[3]]
    const [sx = 1, sy = 1, sz = 1] = [s[0], s[1], s[2]]
    return Float64Array.from([
        (1 - 2 * (qy * qy + qz * qz)) * sx,
        2 * (qx * qy + qz * qw) * sx,
        2 * (qx * qz - qy * qw) * sx,
        0,
        2 * (qx * qy - qz * qw) * sy,
        (1 - 2 * (qx * qx + qz * qz)) * sy,
        2 * (qy * qz + qx * qw) * sy,
        0,
        2 * (qx * qz + qy * qw) * sz,
        2 * (qy * qz - qx * qw) * sz,
        (1 - 2 * (qx * qx + qy * qy)) * sz,
        0,
        t[0] ?? 0,
        t[1] ?? 0,
        t[2] ?? 0,
        1,
    ])
}

interface SkinnedMesh {
    /** xyz per vertex, in the bind pose. */
    readonly positions: Float64Array
    readonly uvs: Float64Array
    /** Four joint numbers and four weights per vertex. */
    readonly joints: Float64Array
    readonly weights: Float64Array
    readonly indices: Uint32Array
}

/** Step 1a. Every skinned part of the character, as one mesh. */
function gather(glb: Glb): SkinnedMesh {
    const positions: number[] = []
    const uvs: number[] = []
    const joints: number[] = []
    const weights: number[] = []
    const indices: number[] = []
    for (const node of glb.json.nodes) {
        if (node.mesh === undefined || node.skin === undefined) {
            continue
        }
        for (const primitive of glb.json.meshes[node.mesh]?.primitives ?? []) {
            const { POSITION, TEXCOORD_0, JOINTS_0, WEIGHTS_0 } = primitive.attributes
            if (
                POSITION === undefined ||
                TEXCOORD_0 === undefined ||
                JOINTS_0 === undefined ||
                WEIGHTS_0 === undefined ||
                primitive.indices === undefined
            ) {
                throw new Error('crowd: a skinned part needs positions, UVs, joints, weights and indices')
            }
            const first = positions.length / 3
            positions.push(...glb.read(POSITION))
            uvs.push(...glb.read(TEXCOORD_0))
            joints.push(...glb.read(JOINTS_0))
            weights.push(...glb.read(WEIGHTS_0))
            for (const index of glb.read(primitive.indices)) {
                indices.push(first + index)
            }
        }
    }
    return {
        positions: Float64Array.from(positions),
        uvs: Float64Array.from(uvs),
        joints: Float64Array.from(joints),
        weights: Float64Array.from(weights),
        indices: Uint32Array.from(indices),
    }
}

interface Welded {
    readonly positions: Float32Array
    readonly indices: Uint32Array
    /** For each welded vertex, the original vertices that stood at its position. */
    readonly originals: number[][]
}

/**
 * Step 1b. The character is flat-shaded: every face has vertices of its own, so to a simplifier it is a heap
 * of loose triangles. Welding by position gives it a surface to work on (D35 found the same for the kit).
 */
function weld(mesh: SkinnedMesh): Welded {
    const byPlace = new Map<string, number>()
    const positions: number[] = []
    const originals: number[][] = []
    const remap = new Uint32Array(mesh.positions.length / 3)
    for (let v = 0; v < remap.length; v++) {
        const x = mesh.positions[v * 3] ?? 0
        const y = mesh.positions[v * 3 + 1] ?? 0
        const z = mesh.positions[v * 3 + 2] ?? 0
        const key = `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`
        let welded = byPlace.get(key)
        if (welded === undefined) {
            welded = originals.length
            byPlace.set(key, welded)
            positions.push(x, y, z)
            originals.push([])
        }
        originals[welded]?.push(v)
        remap[v] = welded
    }
    return {
        positions: Float32Array.from(positions),
        indices: mesh.indices.map((index) => remap[index] ?? 0),
        originals,
    }
}

/** A UV as a key: the character's texture is a palette, so equal keys mean the same colour. */
function uvKey(mesh: SkinnedMesh, vertex: number): number {
    return Math.round((mesh.uvs[vertex * 2] ?? 0) * 512) * 1024 + Math.round((mesh.uvs[vertex * 2 + 1] ?? 0) * 512)
}

/**
 * Step 3a. One colour for a triangle: a UV that an original vertex at each of its three corners carried, if
 * there is one, else whatever its first corner had. Corners in different palette swatches would otherwise
 * blend through every colour between them.
 */
function triangleUv(mesh: SkinnedMesh, welded: Welded, a: number, b: number, c: number): number {
    const atB = new Set((welded.originals[b] ?? []).map((v) => uvKey(mesh, v)))
    const atC = new Set((welded.originals[c] ?? []).map((v) => uvKey(mesh, v)))
    const candidates = welded.originals[a] ?? []
    const shared = candidates.find((v) => atB.has(uvKey(mesh, v)) && atC.has(uvKey(mesh, v)))
    return shared ?? candidates[0] ?? 0
}

/** Step 3b. A vertex's two strongest bones and the first one's share, from its four in the file. */
function twoBones(mesh: SkinnedMesh, vertex: number): [number, number, number] {
    const pairs = [0, 1, 2, 3]
        .map((k) => ({ joint: mesh.joints[vertex * 4 + k] ?? 0, weight: mesh.weights[vertex * 4 + k] ?? 0 }))
        .toSorted((x, y) => y.weight - x.weight)
    const [first = { joint: 0, weight: 1 }, second = { joint: 0, weight: 0 }] = pairs
    const total = first.weight + second.weight || 1
    return [first.joint, second.weight > 0 ? second.joint : first.joint, first.weight / total]
}

/** A clip's samplers gathered by the node they move. */
interface Track {
    readonly node: number
    readonly path: string
    readonly times: Float64Array
    readonly values: Float64Array
}

function tracksOf(glb: Glb, clip: GlbAnimation): Track[] {
    return clip.channels.map((channel) => {
        const sampler = clip.samplers[channel.sampler]
        if (sampler === undefined || (sampler.interpolation ?? 'LINEAR') !== 'LINEAR') {
            throw new Error(`crowd: clip ${clip.name} is not linearly keyed`)
        }
        return {
            node: channel.target.node,
            path: channel.target.path,
            times: glb.read(sampler.input),
            values: glb.read(sampler.output),
        }
    })
}

/** A track's value at a time: the two keys either side, mixed. Rotations take the short way round. */
function sample(track: Track, timeS: number, size: number): number[] {
    const { times, values } = track
    let k = 0
    while (k + 1 < times.length && (times[k + 1] ?? 0) <= timeS) {
        k += 1
    }
    const next = Math.min(times.length - 1, k + 1)
    const span = (times[next] ?? 0) - (times[k] ?? 0)
    const mix = span > 0 ? Math.min(1, Math.max(0, (timeS - (times[k] ?? 0)) / span)) : 0
    let dot = 0
    for (let c = 0; c < size; c++) {
        dot += (values[k * size + c] ?? 0) * (values[next * size + c] ?? 0)
    }
    const flip = size === 4 && dot < 0 ? -1 : 1
    const out: number[] = []
    for (let c = 0; c < size; c++) {
        out.push((values[k * size + c] ?? 0) * (1 - mix) + (values[next * size + c] ?? 0) * mix * flip)
    }
    if (size === 4) {
        const length = Math.hypot(...out) || 1
        return out.map((value) => value / length)
    }
    return out
}

/** Every node's world matrix with a clip's tracks applied at a time. Nodes no track moves keep their rest pose. */
function poseSkeleton(glb: Glb, tracks: readonly Track[], timeS: number): Mat[] {
    const { nodes, scenes } = glb.json
    const translation = nodes.map((node) => node.translation ?? [0, 0, 0])
    const rotation = nodes.map((node) => node.rotation ?? [0, 0, 0, 1])
    const scale = nodes.map((node) => node.scale ?? [1, 1, 1])
    for (const track of tracks) {
        if (track.path === 'translation') {
            translation[track.node] = sample(track, timeS, 3)
        } else if (track.path === 'rotation') {
            rotation[track.node] = sample(track, timeS, 4)
        } else if (track.path === 'scale') {
            scale[track.node] = sample(track, timeS, 3)
        }
    }
    const world: Mat[] = nodes.map(() => new Float64Array(16))
    const visit = (index: number, parent: Mat | null): void => {
        const local = compose(translation[index] ?? [], rotation[index] ?? [], scale[index] ?? [])
        const matrix = parent === null ? local : multiply(parent, local)
        world[index] = matrix
        for (const child of nodes[index]?.children ?? []) {
            visit(child, matrix)
        }
    }
    for (const root of scenes[0]?.nodes ?? []) {
        visit(root, null)
    }
    return world
}

export async function bakeCrowd(
    path: string,
    source: string,
    choices: readonly CrowdClipChoice[],
    targetTriangles: number,
): Promise<BakedCrowd> {
    const glb = await loadGlb(path)
    const skin = glb.json.skins[0]
    if (skin === undefined) {
        throw new Error(`${path}: no skin`)
    }
    const mesh = gather(glb)
    const welded = weld(mesh)

    // ----- Step 2: simplify. `Prune` lets small loose parts (teeth, eye sockets) go once below the error. -----
    await MeshoptSimplifier.ready
    const [kept] = MeshoptSimplifier.simplify(welded.indices, welded.positions, 3, targetTriangles * 3, 1e9, [
        'ErrorAbsolute',
        'Prune',
    ])

    // ----- Step 3: vertices. One per (place, colour), with a normal smoothed over the triangles that meet there. -----
    const normals = new Float64Array(welded.positions.length)
    const corner = (index: number, axis: number): number => welded.positions[index * 3 + axis] ?? 0
    for (let t = 0; t < kept.length; t += 3) {
        const [a = 0, b = 0, c = 0] = [kept[t], kept[t + 1], kept[t + 2]]
        const ux = corner(b, 0) - corner(a, 0)
        const uy = corner(b, 1) - corner(a, 1)
        const uz = corner(b, 2) - corner(a, 2)
        const vx = corner(c, 0) - corner(a, 0)
        const vy = corner(c, 1) - corner(a, 1)
        const vz = corner(c, 2) - corner(a, 2)
        // The cross product's length is twice the triangle's area, so large faces count for more.
        const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
        for (const index of [a, b, c]) {
            for (let axis = 0; axis < 3; axis++) {
                normals[index * 3 + axis] = (normals[index * 3 + axis] ?? 0) + (n[axis] ?? 0)
            }
        }
    }
    // Bones the simplified mesh still uses, renumbered from 0: the rig's IK handles move no vertex.
    const boneOf = new Map<number, number>()
    const bone = (joint: number): number => {
        const known = boneOf.get(joint)
        if (known !== undefined) {
            return known
        }
        boneOf.set(joint, boneOf.size)
        return boneOf.size - 1
    }
    const vertexOf = new Map<string, number>()
    const vertices: number[] = []
    const indices: number[] = []
    for (let t = 0; t < kept.length; t += 3) {
        const [a = 0, b = 0, c = 0] = [kept[t], kept[t + 1], kept[t + 2]]
        const colour = triangleUv(mesh, welded, a, b, c)
        const key = uvKey(mesh, colour)
        for (const index of [a, b, c]) {
            const id = `${index}/${key}`
            let vertex = vertexOf.get(id)
            if (vertex === undefined) {
                vertex = vertices.length / CROWD_VERTEX_FLOATS
                vertexOf.set(id, vertex)
                // A vertex whose faces cancel out (a sliver folded flat) has no direction of its own: it faces up.
                const length = Math.hypot(
                    normals[index * 3] ?? 0,
                    normals[index * 3 + 1] ?? 0,
                    normals[index * 3 + 2] ?? 0,
                )
                const nx = length > 0 ? (normals[index * 3] ?? 0) / length : 0
                const ny = length > 0 ? (normals[index * 3 + 1] ?? 0) / length : 1
                const nz = length > 0 ? (normals[index * 3 + 2] ?? 0) / length : 0
                const [first, second, weight] = twoBones(mesh, welded.originals[index]?.[0] ?? 0)
                vertices.push(
                    corner(index, 0),
                    corner(index, 1),
                    corner(index, 2),
                    nx,
                    ny,
                    nz,
                    mesh.uvs[colour * 2] ?? 0,
                    mesh.uvs[colour * 2 + 1] ?? 0,
                    bone(first),
                    bone(second),
                    weight,
                )
            }
            indices.push(vertex)
        }
    }
    const vertexCount = vertices.length / CROWD_VERTEX_FLOATS
    if (vertexCount > 65_535) {
        throw new Error(`crowd: ${vertexCount} vertices do not fit 16-bit indices`)
    }

    // ----- Step 4: the pose table. -----
    const bones = boneOf.size
    const inverseBind = glb.read(skin.inverseBindMatrices)
    const clips: CrowdClip[] = []
    const poses: number[] = []
    for (const choice of choices) {
        const clip = glb.json.animations.find((animation) => animation.name === choice.name)
        if (clip === undefined) {
            throw new Error(`${path}: no clip "${choice.name}"`)
        }
        const tracks = tracksOf(glb, clip)
        const lengthS = Math.max(...tracks.map((track) => track.times.at(-1) ?? 0))
        // A looping clip's last key repeats its first, so it is left out; a one-shot clip keeps its last pose.
        const frames = Math.max(1, Math.round(lengthS * FPS) + (choice.loop ? 0 : 1))
        clips.push({
            name: choice.name,
            firstFrame: poses.length / (bones * CROWD_POSE_STRIDE),
            frames,
            loop: choice.loop,
        })
        for (let frame = 0; frame < frames; frame++) {
            const world = poseSkeleton(glb, tracks, frame / FPS)
            const row = new Float64Array(bones * CROWD_POSE_STRIDE)
            for (const [joint, index] of boneOf) {
                const jointWorld = world[skin.joints[joint] ?? -1]
                if (jointWorld === undefined) {
                    throw new Error(`${path}: joint ${joint} has no node`)
                }
                // Bind pose to this frame's pose: undo the bone's rest transform, apply its current one.
                const matrix = multiply(jointWorld, inverseBind.subarray(joint * 16, joint * 16 + 16))
                // Column-major in, three rows of four out.
                for (let k = 0; k < CROWD_POSE_STRIDE; k++) {
                    row[index * CROWD_POSE_STRIDE + k] = matrix[(k % 4) * 4 + (k >> 2)] ?? 0
                }
            }
            poses.push(...row)
        }
    }
    const frames = poses.length / (bones * CROWD_POSE_STRIDE)

    // The character's height where it stands: the bind pose's extent along y.
    let low = Infinity
    let high = -Infinity
    for (let v = 0; v < vertexCount; v++) {
        low = Math.min(low, vertices[v * CROWD_VERTEX_FLOATS + 1] ?? 0)
        high = Math.max(high, vertices[v * CROWD_VERTEX_FLOATS + 1] ?? 0)
    }

    const bin = writeCrowd(
        Float32Array.from(vertices),
        Uint16Array.from(indices),
        Uint16Array.from(poses, (value) => toHalf(value)),
        bones,
    )
    const texture = glb.image(0)
    const { bytes, ...offsets } = crowdLayout(vertexCount, indices.length / 3, bones, frames)
    const boneNames: string[] = []
    for (const [joint, index] of boneOf) {
        boneNames[index] = glb.json.nodes[skin.joints[joint] ?? -1]?.name ?? `joint ${joint}`
    }
    return {
        bin,
        texture,
        manifest: {
            source,
            file: 'crowd.bin',
            texture: 'crowd.png',
            bytes: { bin: bytes, texture: texture.byteLength },
            vertexCount,
            triangles: indices.length / 3,
            sourceTriangles: mesh.indices.length / 3,
            bones,
            boneNames,
            frames,
            fps: FPS,
            clips,
            heightM: Math.round((high - low) * 1e4) / 1e4,
            offsets,
        },
    }
}
