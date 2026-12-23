import { BufferGeometry, DataTexture, Float32BufferAttribute, FloatType, Mesh, NearestFilter, RGBAFormat } from 'three'
import type { MeshBasicNodeMaterial, StorageBufferAttribute } from 'three/webgpu'

import { createStorageCarMaterial, createTextureCarMaterial } from './driver-cars.tsl.ts'
import type { CarUniforms } from './driver-cars.tsl.ts'
import type { DriverStep } from './driver-step.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

const TEXTURE_WIDTH = 256
/** How a corner of the car is painted: the driver's own coat, dark (glass and tires), or pale. */
const COAT = 0
const DARK = 1
const PALE = 2

const at = (corner: readonly [number, number], y: number): readonly number[] => [corner[0], y, corner[1]]

/** A toy racer from above: a tapered body, a dark windshield, a pale nose, four fat tires. Points along +x. */
function createRacer(): BufferGeometry {
    const position: number[] = []
    const paint: number[] = []
    /** A box whose front is `taper` times as wide as its back. No underside: nobody sees it. */
    const box = (
        x0: number,
        x1: number,
        y0: number,
        y1: number,
        z: number,
        half: number,
        taper: number,
        kind: number,
    ) => {
        const f = half * taper
        const [a, b, c, d] = [
            [x0, z - half],
            [x1, z - f],
            [x1, z + f],
            [x0, z + half],
        ] as const
        const quad = (p: readonly number[], q: readonly number[], r: readonly number[], s: readonly number[]): void => {
            position.push(...p, ...q, ...r, ...p, ...r, ...s)
            paint.push(kind, kind, kind, kind, kind, kind)
        }
        quad(at(a, y1), at(d, y1), at(c, y1), at(b, y1))
        for (const [p, q] of [
            [a, b],
            [b, c],
            [c, d],
            [d, a],
        ] as const) {
            quad(at(p, y0), at(p, y1), at(q, y1), at(q, y0))
        }
    }
    box(-2.1, 2.1, 0.25, 0.95, 0, 0.95, 0.62, COAT)
    box(1.5, 2.12, 0.25, 0.99, 0, 0.66, 0.9, PALE)
    box(-0.9, 0.75, 0.9, 1.45, 0, 0.7, 0.85, DARK)
    box(-0.8, 0.15, 1.4, 1.52, 0, 0.58, 0.95, COAT)
    for (const side of [-1, 1]) {
        box(-1.75, -0.75, 0, 0.75, side * 1.05, 0.26, 1, DARK)
        box(0.75, 1.55, 0, 0.7, side * 0.88, 0.24, 1, DARK)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
    geometry.setAttribute('paint', new Float32BufferAttribute(paint, 1))
    geometry.computeVertexNormals()
    return geometry
}

/**
 * Every car in one draw. Script hands them over in a float texture with `set` and `commit`; a crowd stepped on the
 * GPU is drawn straight from the buffers its step writes, and nothing is handed over at all.
 */
export class DriverCars {
    readonly object: Mesh
    readonly uniforms: CarUniforms
    readonly #geometry = createRacer()
    readonly #material: MeshBasicNodeMaterial
    readonly #texture: DataTexture | null = null
    readonly #texels: Float32Array

    constructor(
        stage: StageUniforms,
        capacity: number,
        gpu: { readonly step: DriverStep; readonly families: StorageBufferAttribute } | null = null,
    ) {
        const rows = gpu === null ? Math.ceil(capacity / TEXTURE_WIDTH) : 0
        this.#texels = new Float32Array(TEXTURE_WIDTH * rows * 4)
        let made: { material: MeshBasicNodeMaterial; uniforms: CarUniforms }
        if (gpu === null) {
            this.#texture = new DataTexture(this.#texels, TEXTURE_WIDTH, rows, RGBAFormat, FloatType)
            this.#texture.minFilter = NearestFilter
            this.#texture.magFilter = NearestFilter
            this.#texture.generateMipmaps = false
            this.#texture.needsUpdate = true
            made = createTextureCarMaterial(stage, this.#texture, TEXTURE_WIDTH)
        } else {
            made = createStorageCarMaterial(stage, gpu.step, gpu.families)
        }
        this.#material = made.material
        this.uniforms = made.uniforms
        this.object = new Mesh(this.#geometry, this.#material)
        this.object.name = 'driver-cars'
        this.object.frustumCulled = false
        this.object.matrixAutoUpdate = false
        this.object.count = 0
    }

    get count(): number {
        return this.object.count
    }

    set count(value: number) {
        this.object.count = value
        this.object.visible = value > 0
    }

    /** Where car `i` is, whose family it is, and whether it has left the road. Then `commit`. */
    set(i: number, x: number, z: number, heading: number, family: number, crashed: boolean): void {
        this.#texels[i * 4] = x
        this.#texels[i * 4 + 1] = z
        this.#texels[i * 4 + 2] = heading
        this.#texels[i * 4 + 3] = family * 2 + (crashed ? 1 : 0)
    }

    commit(): void {
        if (this.#texture !== null) {
            this.#texture.needsUpdate = true
        }
    }

    dispose(): void {
        this.#geometry.dispose()
        this.#material.dispose()
        this.#texture?.dispose()
    }
}
