import { clamp } from './mesh.ts'
import type { View } from './renderer.ts'

// One texel-snapped orthographic map. Fit the near part of the view, including a margin behind the
// camera for low sun. An offscreen caster can still be inside this box in light space.
export class Sun {
    direction = new Float32Array(3)
    matrix = new Float32Array(16)
    span = 0
    fit(view: View, distance: number, phase: number, size: number) {
        const sine = Math.sin(phase)
        const azimuth = -1.04 + 2.04 * sine
        const elevation = 0.24 + 0.63 * Math.abs(Math.cos(phase))
        const x = Math.sin(azimuth)
        const z = Math.cos(azimuth)
        const h = Math.cos(elevation)
        const y = Math.sin(elevation)
        this.direction[0] = x * h
        this.direction[1] = y
        this.direction[2] = z * h
        const radius = clamp(distance * 1.36 + 8, 20, 72)
        this.span = radius * 2
        const reach = distance + radius * 0.32
        const cx = view.x + view.si * view.cp * reach
        const cy = view.y - view.sp * distance
        const cz = view.z - view.co * view.cp * reach
        const m = this.matrix
        m[0] = z / radius
        m[4] = 0
        m[8] = -x / radius
        m[1] = (-x * y) / radius
        m[5] = h / radius
        m[9] = (-z * y) / radius
        m[2] = (-x * h) / 130
        m[6] = -y / 130
        m[10] = (-z * h) / 130
        for (let i = 0; i < 3; i++) {
            const offset = -cx * (m[i] ?? 0) - cy * (m[i + 4] ?? 0) - cz * (m[i + 8] ?? 0)
            m[12 + i] = (Math.round(offset * size * 0.5) * 2) / size
        }
        m[15] = 1
    }
    visible(x: number, y: number, z: number, r: number) {
        const m = this.matrix
        const edge = 1 + (2 * r) / this.span
        return (
            Math.abs(x * (m[0] ?? 0) + z * (m[8] ?? 0) + (m[12] ?? 0)) < edge &&
            Math.abs(x * (m[1] ?? 0) + y * (m[5] ?? 0) + z * (m[9] ?? 0) + (m[13] ?? 0)) < edge
        )
    }
}

export function shadowBuffer(gl: WebGL2RenderingContext) {
    const buffer = gl.createFramebuffer()
    const depth = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, depth)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    let size = 0
    return (resolution: number) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, resolution ? buffer : null)
        gl.bindTexture(gl.TEXTURE_2D, depth)
        if (resolution && size !== resolution) {
            size = resolution
            gl.texImage2D(
                gl.TEXTURE_2D,
                0,
                gl.DEPTH_COMPONENT16,
                size,
                size,
                0,
                gl.DEPTH_COMPONENT,
                gl.UNSIGNED_SHORT,
                null,
            )
            if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
                throw new Error('Missing sun depth buffer')
            }
        }
    }
}
