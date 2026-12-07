import {
    DataTexture,
    Mesh,
    NearestFilter,
    PlaneGeometry,
    RGBAFormat,
    SRGBColorSpace,
    UnsignedByteType,
    Vector3,
} from 'three'
import type { PerspectiveCamera } from 'three'

import type { StageUniforms } from '@cutaway/gfx'

import type { Picture } from './technique.ts'
import { createWallMaterial } from './wall.tsl.ts'
import type { WallMaterial } from './wall.tsl.ts'

export interface WallOptions {
    readonly name: string
    /** The largest picture this screen will be asked to show. */
    readonly maxWidthPx: number
    readonly maxHeightPx: number
    readonly widthM: number
    readonly heightM: number
    /** Under the Lens, show each pixel's depth instead of its three color numbers. */
    readonly lensShowsDepth?: boolean
    /** Leave out pixels that hold nothing: a layer, not a whole picture. */
    readonly cutout?: boolean
}

const near = new Vector3()
const far = new Vector3()

/**
 * A screen: a quad that shows a `Picture` as large squares. The picture's floats are turned into the bytes a
 * screen is sent, and those bytes cross to the graphics card every time `show` is called: `bytes` says how many.
 */
export class PixelWall {
    readonly mesh: Mesh
    /** Bytes handed to the graphics card by the last `show`. */
    bytes = 0
    widthPx: number
    heightPx: number
    readonly #texture: DataTexture
    readonly #data: Uint8Array
    readonly #material: WallMaterial
    readonly #maxWidthPx: number
    readonly #widthM: number
    readonly #heightM: number

    constructor(stage: StageUniforms, options: WallOptions) {
        this.#maxWidthPx = options.maxWidthPx
        this.#widthM = options.widthM
        this.#heightM = options.heightM
        this.widthPx = options.maxWidthPx
        this.heightPx = options.maxHeightPx
        this.#data = new Uint8Array(options.maxWidthPx * options.maxHeightPx * 4)
        this.#texture = new DataTexture(
            this.#data,
            options.maxWidthPx,
            options.maxHeightPx,
            RGBAFormat,
            UnsignedByteType,
        )
        this.#texture.name = `${options.name}-picture`
        this.#texture.colorSpace = SRGBColorSpace
        this.#texture.minFilter = NearestFilter
        this.#texture.magFilter = NearestFilter
        this.#texture.needsUpdate = true
        this.#material = createWallMaterial(
            stage,
            this.#texture,
            options.maxWidthPx,
            options.maxHeightPx,
            options.lensShowsDepth === true,
            options.cutout === true,
        )
        this.mesh = new Mesh(new PlaneGeometry(options.widthM, options.heightM), this.#material.material)
        this.mesh.name = options.name
        this.mesh.frustumCulled = false
    }

    /**
     * Put a picture on the screen. Each pixel's fourth byte is its depth, unless `cover` is given: then it is 255
     * where the cover is set and 0 elsewhere.
     */
    show(picture: Picture, cover?: Uint8Array): void {
        const { widthPx, heightPx, color, depth } = picture
        const data = this.#data
        for (let y = 0; y < heightPx; y++) {
            for (let x = 0; x < widthPx; x++) {
                const from = y * widthPx + x
                const to = (y * this.#maxWidthPx + x) * 4
                data[to] = toByte(color[from * 3] ?? 0)
                data[to + 1] = toByte(color[from * 3 + 1] ?? 0)
                data[to + 2] = toByte(color[from * 3 + 2] ?? 0)
                data[to + 3] = cover === undefined ? Math.round((depth[from] ?? 1) * 255) : (cover[from] ?? 0) * 255
            }
        }
        this.widthPx = widthPx
        this.heightPx = heightPx
        this.#material.sizePx.value.set(widthPx, heightPx)
        this.#texture.needsUpdate = true
        this.bytes = data.byteLength
    }

    /**
     * Which pixel of the picture is under a point of the canvas, given as -1 to 1 across and up. Writes the pixel
     * into `out` as x, y and returns true, or returns false if the point is off the screen.
     */
    pixelAt(camera: PerspectiveCamera, ndcX: number, ndcY: number, out: [number, number]): boolean {
        // Two points on the ray through that place on the canvas, in the screen's own space, where the screen is
        // the plane z = 0.
        this.mesh.worldToLocal(near.set(ndcX, ndcY, 0).unproject(camera))
        this.mesh.worldToLocal(far.set(ndcX, ndcY, 0.5).unproject(camera))
        const t = near.z / (near.z - far.z)
        if (!(t > 0) || !Number.isFinite(t)) {
            return false
        }
        const u = (near.x + (far.x - near.x) * t) / this.#widthM + 0.5
        const v = 0.5 - (near.y + (far.y - near.y) * t) / this.#heightM
        if (u < 0 || u >= 1 || v < 0 || v >= 1) {
            return false
        }
        out[0] = Math.floor(u * this.widthPx)
        out[1] = Math.floor(v * this.heightPx)
        return true
    }

    /** The middle of pixel (x, y) in the world, written into `out`. */
    pixelCenter(x: number, y: number, out: Vector3): Vector3 {
        out.set(((x + 0.5) / this.widthPx - 0.5) * this.#widthM, (0.5 - (y + 0.5) / this.heightPx) * this.#heightM, 0)
        return this.mesh.localToWorld(out)
    }

    /** One pixel's width in meters. */
    get pixelM(): number {
        return this.#widthM / this.widthPx
    }

    dispose(): void {
        this.mesh.geometry.dispose()
        this.#material.material.dispose()
        this.#texture.dispose()
    }
}

/** Linear light to the byte a screen is sent: the sRGB curve, from a table. */
const BYTE_OF = new Uint8Array(4097)
for (let i = 0; i <= 4096; i++) {
    const linear = i / 4096
    const encoded = linear <= 0.003_130_8 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055
    BYTE_OF[i] = Math.round(encoded * 255)
}

function toByte(linear: number): number {
    return BYTE_OF[Math.round(Math.min(1, Math.max(0, linear)) * 4096)] ?? 0
}
