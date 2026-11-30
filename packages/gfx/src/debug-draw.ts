import { BufferAttribute, BufferGeometry, DynamicDrawUsage, LineSegments, Vector3 } from 'three'
import type { Camera, Matrix4 } from 'three'
import type { LineBasicNodeMaterial } from 'three/webgpu'

import { cssHex } from '@cutaway/core'
import type { ScreenLabel } from '@cutaway/core'

import { createDebugLineMaterial } from './debug-draw.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

interface WorldLabel {
    text: string
    x: number
    y: number
    z: number
    color: string
}

const corner = new Vector3()
const projected = new Vector3()
/** NDC x, y of the four corners of a frustum cross-section, in loop order. */
const RING = [-1, -1, 1, -1, 1, 1, -1, 1]

export interface DebugDrawOptions {
    /** Most line vertices one frame may use. Two per line. */
    readonly capacity?: number
    /** Only draw inside the Lens. */
    readonly lensOnly?: boolean
    /** three layer. Layer 1 is seen by the observer camera only. */
    readonly layer?: number
}

/**
 * Immediate-mode debug drawing. Call `begin`, then any number of shapes, then `end`, every
 * frame. Everything lands in one preallocated buffer and one draw call; nothing allocates.
 */
export class DebugDraw {
    readonly object: LineSegments
    readonly #material: LineBasicNodeMaterial
    readonly capacity: number
    /** Lines dropped this frame because the buffer was full. Shown in the HUD when non-zero. */
    overflow = 0

    readonly #positions: Float32Array
    readonly #colors: Float32Array
    readonly #dashes: Float32Array
    readonly #positionAttribute: BufferAttribute
    readonly #colorAttribute: BufferAttribute
    readonly #dashAttribute: BufferAttribute
    readonly #frustumCorners = new Float32Array(24)
    readonly #labels: WorldLabel[] = []
    #labelCount = 0
    #vertexCount = 0
    #lastHex = -1
    #r = 0
    #g = 0
    #b = 0

    constructor(stage: StageUniforms, options: DebugDrawOptions = {}) {
        this.capacity = options.capacity ?? 16384
        this.#positions = new Float32Array(this.capacity * 3)
        this.#colors = new Float32Array(this.capacity * 3)
        this.#dashes = new Float32Array(this.capacity)
        this.#positionAttribute = new BufferAttribute(this.#positions, 3)
        this.#colorAttribute = new BufferAttribute(this.#colors, 3)
        this.#dashAttribute = new BufferAttribute(this.#dashes, 1)
        const geometry = new BufferGeometry()
        for (const attribute of [this.#positionAttribute, this.#colorAttribute, this.#dashAttribute]) {
            attribute.setUsage(DynamicDrawUsage)
        }
        geometry.setAttribute('position', this.#positionAttribute)
        geometry.setAttribute('color', this.#colorAttribute)
        geometry.setAttribute('dash', this.#dashAttribute)
        geometry.setDrawRange(0, 0)
        this.#material = createDebugLineMaterial(stage, options.lensOnly === true)
        this.object = new LineSegments(geometry, this.#material)
        this.object.frustumCulled = false
        this.object.renderOrder = 10
        this.object.layers.set(options.layer ?? 0)
    }

    begin(): void {
        this.#vertexCount = 0
        this.#labelCount = 0
        this.overflow = 0
    }

    line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, hex: number, dashed = false): void {
        const v = this.#vertexCount
        if (v + 2 > this.capacity) {
            this.overflow += 1
            return
        }
        const p = this.#positions
        const c = this.#colors
        const at = v * 3
        p[at] = ax
        p[at + 1] = ay
        p[at + 2] = az
        p[at + 3] = bx
        p[at + 4] = by
        p[at + 5] = bz
        if (hex !== this.#lastHex) {
            // sRGB hex to the linear values the renderer works in (gamma 2.2 is close enough
            // here). Cached, because shapes are drawn in long runs of one colour.
            this.#lastHex = hex
            this.#r = (((hex >> 16) & 255) / 255) ** 2.2
            this.#g = (((hex >> 8) & 255) / 255) ** 2.2
            this.#b = ((hex & 255) / 255) ** 2.2
        }
        const r = this.#r
        const g = this.#g
        const b = this.#b
        c[at] = r
        c[at + 1] = g
        c[at + 2] = b
        c[at + 3] = r
        c[at + 4] = g
        c[at + 5] = b
        this.#dashes[v] = dashed ? 0 : -1
        this.#dashes[v + 1] = dashed ? Math.hypot(bx - ax, by - ay, bz - az) : -1
        this.#vertexCount = v + 2
    }

    /** Axis-aligned box from its two corners. */
    box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: number, dashed = false): void {
        this.line(x0, y0, z0, x1, y0, z0, hex, dashed)
        this.line(x1, y0, z0, x1, y0, z1, hex, dashed)
        this.line(x1, y0, z1, x0, y0, z1, hex, dashed)
        this.line(x0, y0, z1, x0, y0, z0, hex, dashed)
        this.line(x0, y1, z0, x1, y1, z0, hex, dashed)
        this.line(x1, y1, z0, x1, y1, z1, hex, dashed)
        this.line(x1, y1, z1, x0, y1, z1, hex, dashed)
        this.line(x0, y1, z1, x0, y1, z0, hex, dashed)
        this.line(x0, y0, z0, x0, y1, z0, hex, dashed)
        this.line(x1, y0, z0, x1, y1, z0, hex, dashed)
        this.line(x1, y0, z1, x1, y1, z1, hex, dashed)
        this.line(x0, y0, z1, x0, y1, z1, hex, dashed)
    }

    /** Circle in the plane spanned by two unit axes given as (ux,uy,uz) and (vx,vy,vz). */
    circle(
        cx: number,
        cy: number,
        cz: number,
        radius: number,
        ux: number,
        uy: number,
        uz: number,
        vx: number,
        vy: number,
        vz: number,
        hex: number,
        segments = 24,
    ): void {
        let px = cx + ux * radius
        let py = cy + uy * radius
        let pz = cz + uz * radius
        for (let i = 1; i <= segments; i++) {
            const a = (i / segments) * Math.PI * 2
            const cos = Math.cos(a) * radius
            const sin = Math.sin(a) * radius
            const qx = cx + ux * cos + vx * sin
            const qy = cy + uy * cos + vy * sin
            const qz = cz + uz * cos + vz * sin
            this.line(px, py, pz, qx, qy, qz, hex)
            px = qx
            py = qy
            pz = qz
        }
    }

    /** Sphere as three great circles. */
    sphere(cx: number, cy: number, cz: number, radius: number, hex: number): void {
        this.circle(cx, cy, cz, radius, 1, 0, 0, 0, 1, 0, hex)
        this.circle(cx, cy, cz, radius, 1, 0, 0, 0, 0, 1, hex)
        this.circle(cx, cy, cz, radius, 0, 1, 0, 0, 0, 1, hex)
    }

    /**
     * The eight corners of a camera's frustum, by pushing the corners of clip space back
     * through the inverse view-projection matrix. Returns a scratch array of 8 xyz triples:
     * near ring first, then far ring.
     */
    frustumCorners(inverseViewProjection: Matrix4, clipZeroToOne: boolean): Float32Array {
        const out = this.#frustumCorners
        for (let i = 0; i < 8; i++) {
            const ring = i % 4
            const ndcZ = i < 4 ? (clipZeroToOne ? 0 : -1) : 1
            corner.set(RING[ring * 2] ?? 0, RING[ring * 2 + 1] ?? 0, ndcZ)
            corner.applyMatrix4(inverseViewProjection)
            out[i * 3] = corner.x
            out[i * 3 + 1] = corner.y
            out[i * 3 + 2] = corner.z
        }
        return out
    }

    /** A camera's frustum as twelve lines. */
    frustum(inverseViewProjection: Matrix4, clipZeroToOne: boolean, hex: number): void {
        const c = this.frustumCorners(inverseViewProjection, clipZeroToOne)
        for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4
            const n0 = i * 3
            const n1 = j * 3
            const f0 = (i + 4) * 3
            const f1 = (j + 4) * 3
            this.line(c[n0] ?? 0, c[n0 + 1] ?? 0, c[n0 + 2] ?? 0, c[n1] ?? 0, c[n1 + 1] ?? 0, c[n1 + 2] ?? 0, hex)
            this.line(c[f0] ?? 0, c[f0 + 1] ?? 0, c[f0 + 2] ?? 0, c[f1] ?? 0, c[f1 + 1] ?? 0, c[f1 + 2] ?? 0, hex)
            this.line(c[n0] ?? 0, c[n0 + 1] ?? 0, c[n0 + 2] ?? 0, c[f0] ?? 0, c[f0 + 1] ?? 0, c[f0 + 2] ?? 0, hex)
        }
    }

    /** A text label pinned to a world position. The DOM layer draws it. */
    label(text: string, x: number, y: number, z: number, hex: number): void {
        let slot = this.#labels[this.#labelCount]
        if (slot === undefined) {
            slot = { text: '', x: 0, y: 0, z: 0, color: '' }
            this.#labels.push(slot)
        }
        slot.text = text
        slot.x = x
        slot.y = y
        slot.z = z
        slot.color = cssHex(hex)
        this.#labelCount += 1
    }

    end(): void {
        const used = this.#vertexCount
        this.object.geometry.setDrawRange(0, used)
        this.object.visible = used > 0
        if (used === 0) {
            return
        }
        for (const attribute of [this.#positionAttribute, this.#colorAttribute, this.#dashAttribute]) {
            attribute.clearUpdateRanges()
            attribute.addUpdateRange(0, used * attribute.itemSize)
            attribute.needsUpdate = true
        }
    }

    /**
     * Project this frame's labels into `out`, growing it if needed. `originX/Y` and the size
     * describe the viewport rectangle in CSS pixels. Returns how many labels were written.
     */
    projectLabels(
        camera: Camera,
        originXCss: number,
        originYCss: number,
        widthCss: number,
        heightCss: number,
        out: ScreenLabel[],
        startAt = 0,
    ): number {
        let written = startAt
        for (let i = 0; i < this.#labelCount; i++) {
            const label = this.#labels[i]
            if (label === undefined) {
                continue
            }
            projected.set(label.x, label.y, label.z).project(camera)
            let slot = out[written]
            if (slot === undefined) {
                slot = { text: '', xPx: 0, yPx: 0, color: '', visible: false }
                out.push(slot)
            }
            slot.text = label.text
            slot.color = label.color
            slot.xPx = originXCss + (projected.x * 0.5 + 0.5) * widthCss
            slot.yPx = originYCss + (0.5 - projected.y * 0.5) * heightCss
            slot.visible = projected.z < 1 && Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1
            written += 1
        }
        return written
    }

    dispose(): void {
        this.object.geometry.dispose()
        this.#material.dispose()
    }
}
