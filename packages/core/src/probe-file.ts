/**
 * A baked probe grid as a file, and the manifest that lists them. A fifth baked layout beside those in `baked.ts`,
 * little-endian and read in place:
 *
 *     u32 magic "CWP1"   u16 nx   u16 ny   u16 nz   u16 reserved
 *     f32 originX, originY, originZ, spacingM
 *     per probe, 1 byte:    1 if the probe is inside solid geometry (padded to a multiple of 4)
 *     per probe, 12 f32:    its light, as spherical harmonics (`sh.ts`)
 *     per probe, 128 bytes: how far it sees through each of 64 texels: the mean distance and the spread about it,
 *                           each as a fraction of the furthest a probe looks (`DEPTH_REACH` spacings)
 *
 * The light keeps full floats: it is what the picture is made of. The view distances are only compared against, so a
 * byte each is enough, and they are four fifths of the file even so.
 */
import { DEPTH_FLOATS, DEPTH_REACH, createProbeGrid } from './probe-grid.ts'
import type { ProbeGrid } from './probe-grid.ts'
import { SH_FLOATS } from './sh.ts'

/** "CWP1" */
const PROBE_MAGIC = 0x31505743
const HEADER_BYTES = 28

export interface ProbeGridEntry {
    readonly spacingM: number
    readonly file: string
    readonly bytes: number
    readonly probes: number
    /** Probes found inside geometry. */
    readonly solid: number
    /** Rays cast to make it, shadow rays included, and how long that took on the machine that baked it. */
    readonly raysCast: number
    readonly bakeMs: number
}

export interface ProbeManifest {
    readonly version: 1
    /** The town's seed. Another seed has no baked probes. */
    readonly seed: number
    /** Where the grids are, under the baked directory; named after a hash of them. */
    readonly dir: string
    readonly raysPerProbe: number
    readonly passes: number
    /** Each town kind's colour as the bake saw it: linear RGB, three numbers a kind, in `TOWN_KINDS` order. */
    readonly albedo: readonly number[]
    readonly grids: readonly ProbeGridEntry[]
}

export function isProbeManifest(value: unknown): value is ProbeManifest {
    if (typeof value !== 'object' || value === null || !('grids' in value) || !Array.isArray(value.grids)) {
        return false
    }
    if (!('albedo' in value) || !Array.isArray(value.albedo) || !('dir' in value) || typeof value.dir !== 'string') {
        return false
    }
    const fields = ['spacingM', 'bytes', 'probes', 'solid', 'raysCast', 'bakeMs'] as const
    return (
        ['seed', 'raysPerProbe', 'passes'].every((k) => typeof Reflect.get(value, k) === 'number') &&
        value.albedo.every((n: unknown) => typeof n === 'number') &&
        value.grids.every(
            (grid: unknown) =>
                typeof grid === 'object' &&
                grid !== null &&
                'file' in grid &&
                typeof grid.file === 'string' &&
                fields.every((k) => typeof Reflect.get(grid, k) === 'number'),
        )
    )
}

function paddedCount(count: number): number {
    return Math.ceil(count / 4) * 4
}

export function writeProbeGrid(grid: ProbeGrid): Uint8Array<ArrayBuffer> {
    const { count } = grid
    const shAt = HEADER_BYTES + paddedCount(count)
    const depthAt = shAt + count * SH_FLOATS * 4
    const buffer = new ArrayBuffer(depthAt + count * DEPTH_FLOATS)
    const view = new DataView(buffer)
    view.setUint32(0, PROBE_MAGIC, true)
    view.setUint16(4, grid.nx, true)
    view.setUint16(6, grid.ny, true)
    view.setUint16(8, grid.nz, true)
    view.setFloat32(12, grid.originX, true)
    view.setFloat32(16, grid.originY, true)
    view.setFloat32(20, grid.originZ, true)
    view.setFloat32(24, grid.spacingM, true)
    const bytes = new Uint8Array(buffer)
    bytes.set(grid.solid, HEADER_BYTES)
    new Float32Array(buffer, shAt, count * SH_FLOATS).set(grid.sh)
    const reach = DEPTH_REACH * grid.spacingM
    for (let i = 0; i < count * DEPTH_FLOATS; i += 2) {
        const mean = grid.depth[i] ?? 0
        const spread = Math.sqrt(Math.max(0, (grid.depth[i + 1] ?? 0) - mean * mean))
        bytes[depthAt + i] = Math.round(Math.min(1, mean / reach) * 255)
        bytes[depthAt + i + 1] = Math.round(Math.min(1, spread / reach) * 255)
    }
    return bytes
}

export function parseProbeGrid(buffer: ArrayBuffer): ProbeGrid {
    const view = new DataView(buffer)
    if (buffer.byteLength < HEADER_BYTES || view.getUint32(0, true) !== PROBE_MAGIC) {
        throw new Error('Not a probe grid file')
    }
    const grid = createProbeGrid({
        nx: view.getUint16(4, true),
        ny: view.getUint16(6, true),
        nz: view.getUint16(8, true),
        originX: view.getFloat32(12, true),
        originY: view.getFloat32(16, true),
        originZ: view.getFloat32(20, true),
        spacingM: view.getFloat32(24, true),
    })
    const { count } = grid
    const shAt = HEADER_BYTES + paddedCount(count)
    const depthAt = shAt + count * SH_FLOATS * 4
    if (buffer.byteLength !== depthAt + count * DEPTH_FLOATS) {
        throw new Error(
            `Probe grid file is ${buffer.byteLength} bytes; its header says ${depthAt + count * DEPTH_FLOATS}`,
        )
    }
    const bytes = new Uint8Array(buffer)
    grid.solid.set(bytes.subarray(HEADER_BYTES, HEADER_BYTES + count))
    grid.sh.set(new Float32Array(buffer, shAt, count * SH_FLOATS))
    const reach = DEPTH_REACH * grid.spacingM
    for (let i = 0; i < count * DEPTH_FLOATS; i += 2) {
        const mean = ((bytes[depthAt + i] ?? 0) / 255) * reach
        const spread = ((bytes[depthAt + i + 1] ?? 0) / 255) * reach
        grid.depth[i] = mean
        grid.depth[i + 1] = mean * mean + spread * spread
    }
    return grid
}
