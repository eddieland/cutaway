import {
    BoxGeometry,
    DepthTexture,
    FloatType,
    Mesh,
    OrthographicCamera,
    PerspectiveCamera,
    PlaneGeometry,
    RenderTarget,
    Scene,
} from 'three'
import type { Material } from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { WebGPURenderer } from 'three/webgpu'

import {
    PLANE_COUNT,
    PLANE_STRIDE,
    buildPyramid,
    createRng,
    extractPlanes,
    rayTown,
    sphereInFrustum,
} from '@cutaway/core'
import type { ProbeResult, TraceMode } from '@cutaway/core'

import { createDepthPyramid } from './depth-pyramid.tsl.ts'
import { runDriverProbe } from './driver-probe.ts'
import { GpuCuller } from './gpu-cull.ts'
import { PROBE_REJECT_EVERY, createCompactionProbe, createIndirectProbe } from './probes.tsl.ts'
import { RaySpike } from './ray-walk.ts'

/**
 * Spikes S1 and S4 as probes that run themselves (docs/ROADMAP.md, Phases 0 and 4). Each builds the smallest
 * piece of the GPU-driven path with three's own API, runs it once on the device, reads the result back and
 * compares it with what the CPU knows the answer to be. Neither presents to the canvas.
 */

const OBJECTS = 1024
const COLUMNS = 16
const CELL_PX = 4

function survivors(count: number): number {
    return count - Math.ceil(count / PROBE_REJECT_EVERY)
}

function describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error)
}

/**
 * Compute, storage buffers, an atomic counter, and a buffer read back: 1,024 objects are tested in a compute
 * pass, the survivors are appended to a list, and the count and the list come back to the CPU.
 */
async function probeComputeReadback(renderer: WebGPURenderer): Promise<ProbeResult> {
    const id = 'compute-readback'
    const name = 'Compute writes a count, read back'
    try {
        const probe = createCompactionProbe(OBJECTS)
        await renderer.compute([probe.reset, probe.compact])
        const counted = new Uint32Array(await renderer.getArrayBufferAsync(probe.counter))[0] ?? -1
        const list = new Uint32Array(await renderer.getArrayBufferAsync(probe.visible))
        const expected = survivors(OBJECTS)
        // Atomics hand out places in any order, so the list is checked as a set.
        const seen = new Set<number>()
        let wrong = 0
        for (let i = 0; i < Math.min(counted, list.length); i++) {
            const object = list[i] ?? 0
            if (object % PROBE_REJECT_EVERY === 0 || object >= OBJECTS || seen.has(object)) {
                wrong += 1
            }
            seen.add(object)
        }
        const ok = counted === expected && wrong === 0
        const detail = `counted ${counted} of ${OBJECTS}, expected ${expected}; ${wrong} wrong entries in the list`
        return { id, name, status: ok ? 'pass' : 'fail', detail }
    } catch (error) {
        return { id, name, status: 'error', detail: describe(error) }
    }
}

/**
 * A compute-written indirect draw: the instance count never visits the CPU. Sixteen quads would fill a strip;
 * a compute pass rejects every third and writes the draw's arguments; the strip is drawn into an off-screen
 * target and read back. Pass means exactly the survivors' columns are lit.
 */
async function probeIndirectDraw(renderer: WebGPURenderer): Promise<ProbeResult> {
    const id = 'indirect-draw'
    const name = 'Compute-written indirect draw'
    const geometry = new PlaneGeometry(1, 1).toNonIndexed()
    const target = new RenderTarget(COLUMNS * CELL_PX, CELL_PX, { depthBuffer: false })
    let material: Material | null = null
    try {
        const probe = createIndirectProbe(COLUMNS, geometry.getAttribute('position').count)
        material = probe.material
        geometry.setIndirect(probe.args)
        const mesh = new Mesh(geometry, probe.material)
        mesh.name = 'probe-indirect-quads'
        mesh.frustumCulled = false
        // The real count comes from the indirect buffer; this only tells three the draw is instanced.
        mesh.count = COLUMNS
        const scene = new Scene()
        scene.name = 'probe-indirect-scene'
        scene.add(mesh)
        const camera = new OrthographicCamera(0, COLUMNS, 0.5, -0.5, -1, 1)
        camera.name = 'probe-indirect-camera'

        await renderer.compute([probe.reset, probe.compact, probe.writeArgs])
        const previous = renderer.getRenderTarget()
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
        renderer.setRenderTarget(previous)

        const args = new Uint32Array(await renderer.getArrayBufferAsync(probe.args))
        const pixels = await renderer.readRenderTargetPixelsAsync(target, 0, 0, target.width, target.height)
        let lit = 0
        let wrong = 0
        for (let column = 0; column < COLUMNS; column++) {
            // The middle of the cell, clear of its edges.
            const x = column * CELL_PX + CELL_PX / 2
            const y = CELL_PX / 2
            const isLit = (pixels[(y * target.width + x) * 4] ?? 0) > 127
            lit += isLit ? 1 : 0
            wrong += isLit === (column % PROBE_REJECT_EVERY !== 0) ? 0 : 1
        }
        const expected = survivors(COLUMNS)
        const ok = args[1] === expected && wrong === 0
        const detail =
            `indirect instance count ${args[1] ?? -1}, expected ${expected}; ` +
            `${lit} of ${COLUMNS} columns lit, ${wrong} wrong`
        return { id, name, status: ok ? 'pass' : 'fail', detail }
    } catch (error) {
        return { id, name, status: 'error', detail: describe(error) }
    } finally {
        geometry.dispose()
        target.dispose()
        material?.dispose()
    }
}

const CULL_OBJECTS = 200_000
const CULL_KINDS = 3
/** A disagreement this close to a plane is float rounding, GPU against CPU, and not a wrong answer. */
const CULL_BORDER_M = 1e-3

/** How far inside the frustum a sphere is: the least of its six plane distances plus its radius. */
function margin(planes: Float32Array, x: number, y: number, z: number, radius: number): number {
    let least = Infinity
    for (let p = 0; p < PLANE_COUNT * PLANE_STRIDE; p += PLANE_STRIDE) {
        const distance =
            (planes[p] ?? 0) * x + (planes[p + 1] ?? 0) * y + (planes[p + 2] ?? 0) * z + (planes[p + 3] ?? 0)
        least = Math.min(least, distance + radius)
    }
    return least
}

/**
 * The GPU culler in `gfx` against the CPU's frustum test in `core`, for the same seeded spheres and the same
 * camera. 200,000 spheres in three kinds are culled on the GPU; the compacted lists come back and are compared, as
 * sets, with the CPU's answer. Pass means every survivor agrees, apart from spheres within a millimeter of a plane.
 */
async function probeGpuCull(renderer: WebGPURenderer): Promise<ProbeResult> {
    const id = 'gpu-cull'
    const name = 'GPU frustum culling agrees with the CPU'
    const models = [0, 1, 2].map(() => new BoxGeometry(1, 1, 1))
    let culler: GpuCuller | null = null
    try {
        culler = new GpuCuller(CULL_OBJECTS, models)
        const { spheres } = culler.buffers
        const rng = createRng(4242)
        const data = spheres.array
        for (let i = 0; i < CULL_OBJECTS; i++) {
            data[i * 4] = rng.range(-500, 500)
            data[i * 4 + 1] = rng.range(0, 20)
            data[i * 4 + 2] = rng.range(-500, 500)
            data[i * 4 + 3] = rng.range(0.3, 6)
        }
        culler.commitInstances()
        culler.count = CULL_OBJECTS

        const camera = new PerspectiveCamera(60, 16 / 9, 0.5, 400)
        camera.name = 'probe-cull-camera'
        camera.position.set(30, 12, 80)
        camera.lookAt(-40, 0, -120)
        camera.updateMatrixWorld()
        camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
        const viewProjection = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)
        const planes = extractPlanes(viewProjection.elements, true, new Float32Array(24))
        culler.setPlanes(planes)
        culler.cull(renderer)

        const counts = await culler.readCounts(renderer)
        const lists = await culler.readVisible(renderer)
        const { perKind } = culler.buffers
        let expected = 0
        let wrong = 0
        let border = 0
        const onGpu = new Uint8Array(CULL_OBJECTS)
        for (let kind = 0; kind < CULL_KINDS; kind++) {
            for (let n = 0; n < (counts[kind] ?? 0); n++) {
                const object = lists[kind * perKind + n] ?? 0
                // Twice in a list, or in the wrong kind's list, is wrong whatever the test says.
                wrong += onGpu[object] === 1 || object % CULL_KINDS !== kind ? 1 : 0
                onGpu[object] = 1
            }
        }
        for (let i = 0; i < CULL_OBJECTS; i++) {
            const x = data[i * 4] ?? 0
            const y = data[i * 4 + 1] ?? 0
            const z = data[i * 4 + 2] ?? 0
            const r = data[i * 4 + 3] ?? 0
            const inside = sphereInFrustum(planes, x, y, z, r)
            expected += inside ? 1 : 0
            if (inside !== (onGpu[i] === 1)) {
                const nearPlane = Math.abs(margin(planes, x, y, z, r)) < CULL_BORDER_M
                border += nearPlane ? 1 : 0
                wrong += nearPlane ? 0 : 1
            }
        }
        const drawn = counts.reduce((sum, n) => sum + n, 0)
        const near = border > 0 ? `, ${border} more within ${CULL_BORDER_M * 1000} mm of a plane` : ''
        const detail = `GPU kept ${drawn} of ${CULL_OBJECTS}, CPU ${expected}; ${wrong} disagree${near}`
        return { id, name, status: wrong === 0 && drawn > 0 ? 'pass' : 'fail', detail }
    } catch (error) {
        return { id, name, status: 'error', detail: describe(error) }
    } finally {
        culler?.dispose()
        for (const model of models) {
            model.dispose()
        }
    }
}

const PYRAMID_W = 64
const PYRAMID_H = 32
/** The probe's quad covers the left half of the target at this depth; the right half is cleared to 1. */
const PYRAMID_NEAR_DEPTH = 0.25

/**
 * Spike S5 as a probe: can a compute pass read the scene's depth and build a pyramid from it inside three's
 * pipeline? A quad is drawn at a known depth over half of a 64 x 32 target with a depth texture; the pyramid is
 * built by compute from that texture, read back, and compared texel by texel with the CPU's answer.
 */
async function probeDepthPyramid(renderer: WebGPURenderer): Promise<ProbeResult> {
    const id = 'depth-pyramid'
    const name = 'Compute builds a depth pyramid from the scene'
    const depth = new DepthTexture(PYRAMID_W, PYRAMID_H)
    depth.type = FloatType
    const target = new RenderTarget(PYRAMID_W, PYRAMID_H, { depthTexture: depth })
    const geometry = new PlaneGeometry(1, 1)
    const material = new MeshBasicNodeMaterial()
    let pyramid: ReturnType<typeof createDepthPyramid> | null = null
    try {
        const quad = new Mesh(geometry, material)
        quad.name = 'probe-depth-quad'
        quad.frustumCulled = false
        // The camera sees x from 0 to 2 and depth from 0 to 1: the unit quad at x = 0.5 covers the left half.
        quad.position.set(0.5, 0, -PYRAMID_NEAR_DEPTH)
        quad.scale.set(1, 2, 1)
        const scene = new Scene()
        scene.name = 'probe-depth-scene'
        scene.add(quad)
        const camera = new OrthographicCamera(0, 2, 1, -1, 0, 1)
        camera.name = 'probe-depth-camera'
        const previous = renderer.getRenderTarget()
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
        renderer.setRenderTarget(previous)

        pyramid = createDepthPyramid(depth, PYRAMID_W, PYRAMID_H)
        await renderer.compute(pyramid.passes)
        const built = new Float32Array(await renderer.getArrayBufferAsync(pyramid.buffer))
        // The picture the GPU drew, as the CPU knows it: the near depth on the left half, the clear depth on the right.
        const image = new Float32Array(PYRAMID_W * PYRAMID_H)
        for (let i = 0; i < image.length; i++) {
            image[i] = i % PYRAMID_W < PYRAMID_W / 2 ? PYRAMID_NEAR_DEPTH : 1
        }
        const expected = buildPyramid(image, PYRAMID_W, PYRAMID_H)
        let wrong = 0
        for (let i = 0; i < expected.length; i++) {
            wrong += Math.abs((built[i] ?? -1) - (expected[i] ?? 0)) > 1e-3 ? 1 : 0
        }
        const first = built[0] ?? -1
        const top = built[expected.length - 1] ?? -1
        const detail =
            `${pyramid.levels.length} levels, ${expected.length} texels, ${wrong} wrong; ` +
            `nearest corner ${first.toFixed(3)} (drawn at ${PYRAMID_NEAR_DEPTH}), top ${top.toFixed(3)}`
        return { id, name, status: wrong === 0 ? 'pass' : 'fail', detail }
    } catch (error) {
        return { id, name, status: 'error', detail: describe(error) }
    } finally {
        for (const pass of pyramid?.passes ?? []) {
            pass.dispose()
        }
        target.dispose()
        geometry.dispose()
        material.dispose()
    }
}

/** Every probe, in order. On a backend without compute each reports `skipped` instead of running. */
export async function runGpuProbes(renderer: WebGPURenderer, hasCompute: boolean): Promise<ProbeResult[]> {
    if (!hasCompute) {
        const detail = 'not run: this backend has no compute (WebGL 2 or WebGPU compatibility mode)'
        return [
            { id: 'compute-readback', name: 'Compute writes a count, read back', status: 'skipped', detail },
            { id: 'indirect-draw', name: 'Compute-written indirect draw', status: 'skipped', detail },
            { id: 'gpu-cull', name: 'GPU frustum culling agrees with the CPU', status: 'skipped', detail },
            { id: 'depth-pyramid', name: 'Compute builds a depth pyramid from the scene', status: 'skipped', detail },
            { id: 'drivers', name: 'Drivers: the GPU drives as script does, and how fast', status: 'skipped', detail },
        ]
    }
    const compute = await probeComputeReadback(renderer)
    const indirect = await probeIndirectDraw(renderer)
    const cull = await probeGpuCull(renderer)
    const pyramid = await probeDepthPyramid(renderer)
    return [compute, indirect, cull, pyramid, ...(await runDriverProbe(renderer))]
}

// -------------------------------------------------------------------------------------------
// The Rays track's spikes (docs/ROADMAP.md, Track R). Neither needs compute: the walk is in the fragment stage.
// -------------------------------------------------------------------------------------------

/** SR1's picture: 240 by 240, the 57,600 pixels the first check compared. */
const WALK_PX = 240
const WALK_TOWN = 4096
const WALK_MODES: readonly { readonly mode: TraceMode; readonly name: string }[] = [
    { mode: 'first', name: 'One walk a pixel' },
    { mode: 'shadow', name: 'A second ray from the hit' },
    { mode: 'paths', name: 'A loop of walks' },
]
/** A pixel in a hundred may sit on an edge where the GPU rounds the other way; more than that is a wrong walk. */
const DISAGREE_LIMIT = 0.01

const whole = (value: number): string => Math.round(value).toLocaleString('en-US')

/**
 * Spike SR1 as probes: the walk, a second ray from the hit, and a loop of walks, each traced by the fragment stage
 * off screen and compared with script pixel for pixel. The first draw's time carries the pipeline's compile.
 */
export async function runWalkProbes(renderer: WebGPURenderer, backend: string): Promise<ProbeResult[]> {
    const results: ProbeResult[] = []
    let spike: RaySpike | null = null
    try {
        spike = new RaySpike(rayTown(1, WALK_TOWN))
        for (const { mode, name } of WALK_MODES) {
            const id = `sr1-${mode}-${backend}`
            try {
                // oxlint-disable-next-line no-await-in-loop -- one pipeline at a time, so each compile is timed alone
                const trace = await spike.trace(renderer, mode, WALK_PX, WALK_PX, 3, false)
                const agreement = spike.compare(trace, 1)
                const ok = agreement.disagree <= agreement.compared * DISAGREE_LIMIT
                const detail =
                    `${backend}: ${whole(agreement.disagree)} of ${whole(agreement.compared)} pixels disagree with ` +
                    `script; first draw ${trace.firstMs.toFixed(0)} ms, then ${trace.steadyMs.toFixed(1)} ms, so ` +
                    `about ${Math.max(0, trace.firstMs - trace.steadyMs).toFixed(0)} ms to compile; ` +
                    `${agreement.testsPerPixel.toFixed(1)} box tests a pixel, ${agreement.ranOut} walks cut off`
                results.push({ id, name, status: ok ? 'pass' : 'fail', detail })
            } catch (error) {
                results.push({ id, name, status: 'error', detail: `${backend}: ${describe(error)}` })
            }
        }
    } catch (error) {
        results.push({ id: `sr1-first-${backend}`, name: 'One walk a pixel', status: 'error', detail: describe(error) })
    } finally {
        spike?.dispose()
    }
    return results
}

/** SR2's town and target: E2.2's 50,000 objects as boxes, and a million rays. */
const RATE_TOWN = 50_000
const RATE_PX = 1000

/**
 * Spike SR2: a million first rays into E2.2's town as boxes, off screen, timed. Built once and run several times,
 * because the question is what heat does: the device pass runs it cold, after the exhibits and after the soak.
 */
export class RayRateProbe {
    readonly #spike = new RaySpike(rayTown(1, RATE_TOWN))

    /** `when` is 'cold', 'warm' or 'soak'; it names the result. */
    async measure(renderer: WebGPURenderer, gpuTiming: boolean, when: string): Promise<ProbeResult> {
        const id = `sr2-${when}`
        const name = `A million rays, ${when === 'soak' ? 'after the soak' : when}`
        try {
            const trace = await this.#spike.trace(renderer, 'first', RATE_PX, RATE_PX, 5, gpuTiming)
            // Every tenth pixel each way: ten thousand rays walked again in script.
            const agreement = this.#spike.compare(trace, 10)
            const timed = trace.gpuMs > 0
            const ms = timed ? trace.gpuMs : trace.steadyMs
            const rays = RATE_PX * RATE_PX
            const ok = agreement.disagree <= agreement.compared * DISAGREE_LIMIT
            const detail =
                `${whole(rays)} rays into ${whole(RATE_TOWN)} boxes in ${ms.toFixed(1)} ms ` +
                `(${timed ? "the GPU's clock" : 'draw and read-back on the wall clock; no GPU timer'}): ` +
                `${whole(rays / ms)} rays a millisecond. Wall ${trace.steadyMs.toFixed(1)} ms, first draw ` +
                `${trace.firstMs.toFixed(0)} ms; ${whole(agreement.disagree)} of ${whole(agreement.compared)} ` +
                `disagree with script; ${agreement.testsPerPixel.toFixed(1)} box tests a ray`
            return { id, name, status: ok ? 'pass' : 'fail', detail }
        } catch (error) {
            return { id, name, status: 'error', detail: describe(error) }
        }
    }

    dispose(): void {
        this.#spike.dispose()
    }
}
