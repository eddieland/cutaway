import { Mesh, OrthographicCamera, PlaneGeometry, RenderTarget, Scene } from 'three'
import type { Material } from 'three'
import type { WebGPURenderer } from 'three/webgpu'

import type { ProbeResult } from '@cutaway/core'

import { PROBE_REJECT_EVERY, createCompactionProbe, createIndirectProbe } from './probes.tsl.ts'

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
export async function probeComputeReadback(renderer: WebGPURenderer): Promise<ProbeResult> {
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
export async function probeIndirectDraw(renderer: WebGPURenderer): Promise<ProbeResult> {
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

/** Every probe, in order. On a backend without compute each reports `skipped` instead of running. */
export async function runGpuProbes(renderer: WebGPURenderer, hasCompute: boolean): Promise<ProbeResult[]> {
    if (!hasCompute) {
        const detail = 'not run: this backend has no compute (WebGL 2 or WebGPU compatibility mode)'
        return [
            { id: 'compute-readback', name: 'Compute writes a count, read back', status: 'skipped', detail },
            { id: 'indirect-draw', name: 'Compute-written indirect draw', status: 'skipped', detail },
        ]
    }
    const compute = await probeComputeReadback(renderer)
    const indirect = await probeIndirectDraw(renderer)
    return [compute, indirect]
}
