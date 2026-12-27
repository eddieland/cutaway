import type { Contacts } from './contact.ts'
import type { Lights } from './lights.ts'
import { swatches, swatchBytes } from './materials.ts'
import type { Mesh } from './mesh.ts'
import { bones, maxRigs } from './motion.ts'
import type { Rig } from './motion.ts'
import { bounds } from './sectors.ts'
import { vertexSource, fragmentSource, shadowSource } from './shaders.ts'
import { afterDark } from './studies/scene.ts'
import { Sun, shadowBuffer } from './sun.ts'

export class View {
    x = 0
    y = 0
    z = 0
    co = 1
    si = 0
    cp = 1
    sp = 0
    width = 0
    height = 0
    f = 0
    sx = 0
    sy = 0
    depth = 0
    orbit(x: number, y: number, z: number, yaw: number, pitch: number, r: number) {
        this.co = Math.cos(yaw)
        this.si = Math.sin(yaw)
        this.cp = Math.cos(pitch)
        this.sp = Math.sin(pitch)
        this.x = x - this.si * this.cp * r
        this.y = y + this.sp * r
        this.z = z + this.co * this.cp * r
    }
    visible(x: number, y: number, z: number, r: number) {
        const dx = x - this.x
        const dz = z - this.z
        const dy = y - this.y
        const along = dx * this.si - dz * this.co
        const depth = along * this.cp - dy * this.sp
        return (
            depth + r > 0 &&
            Math.abs(dx * this.co + dz * this.si) < ((depth + r) * 0.5 * this.width) / this.f + r &&
            Math.abs(dy * this.cp + along * this.sp) < ((depth + r) * 0.5 * this.height) / this.f + r
        )
    }
    obstructs(x: number, z: number, r: number, depth: number) {
        const along = (x - this.x) * this.si - (z - this.z) * this.co
        return (
            along > -r && along < depth * this.cp - 0.9 && Math.abs((x - this.x) * this.co + (z - this.z) * this.si) < r
        )
    }
    project(x: number, y: number, z: number) {
        const dx = x - this.x
        const dy = y - this.y
        const dz = z - this.z
        const along = dx * this.si - dz * this.co
        this.depth = along * this.cp - dy * this.sp
        this.sx = this.width * 0.5 + ((dx * this.co + dz * this.si) * this.f) / this.depth
        this.sy = this.height * 0.5 - ((dy * this.cp + along * this.sp) * this.f) / this.depth
        return (
            this.depth > 0.1 &&
            this.sx > -80 &&
            this.sy > -80 &&
            this.sx < this.width + 80 &&
            this.sy < this.height + 80
        )
    }
}
export interface Batch {
    vao: WebGLVertexArrayObject | null
    count: number
    buffer: WebGLBuffer | null
    data: Float32Array
    size: number
}

export function renderer(canvas: HTMLCanvasElement, view: View) {
    const context = canvas.getContext('webgl2', { antialias: true, alpha: false })
    if (!context) {
        throw new Error('Brasswake needs WebGL 2.')
    }
    const gl = context
    function link(depth: boolean, figures = false, low = false) {
        const program = gl.createProgram()
        function compile(type: number, source: string) {
            const shader = gl.createShader(type)
            if (!shader) {
                throw new Error('Shader unavailable')
            }
            gl.shaderSource(shader, source)
            gl.compileShader(shader)
            if (gl.getShaderParameter(shader, gl.COMPILE_STATUS) !== true) {
                throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader failed')
            }
            gl.attachShader(program, shader)
        }
        // Keeping discard out of the landscape programs lets the driver reject
        // covered pixels before running the lighting and material shader.
        const flags =
            (depth ? '\n#define DEPTH' : '') + (figures ? '\n#define FIGURES' : '') + (low ? '\n#define LOW' : '')
        compile(gl.VERTEX_SHADER, vertexSource.replace('300 es', `300 es${flags}`))
        compile(gl.FRAGMENT_SHADER, (depth ? shadowSource : fragmentSource).replace('300 es', `300 es${flags}`))
        gl.linkProgram(program)
        if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) {
            throw new Error('Could not link shaders')
        }
        gl.useProgram(program)
        gl.enable(gl.DEPTH_TEST)
        const u = (s: string) => gl.getUniformLocation(program, s)
        gl.uniform1i(u('joints'), 3)
        gl.uniform1i(u('patterns'), 1)
        gl.uniform1i(u('contact'), 2)
        return {
            program,
            origin: u('origin'),
            lamps: u('lamps[0]'),
            lampCount: u('lampCount'),
            rain: u('rain'),
            eye: u('eye'),
            right: u('rightDir'),
            up: u('upDir'),
            forward: u('forwardDir'),
            focal: u('focal'),
            clock: u('time'),
            mode: u('mode'),
            tier: u('tier'),
            day: u('day'),
            sun: u('sun'),
            haze: u('haze'),
            matrix: u('lightSpace'),
            texel: u('texel'),
        }
    }
    const sun = new Sun()
    const shadow = shadowBuffer(gl)
    const caster = link(true)
    const castFigures = link(true, true)
    const litFigures = link(false, true)
    const color = link(false)
    // The Low camera never samples ground or clothing swatches. Compile those
    // paths out of the landscape program, including the four-tap shadow filter.
    const lowCamera = [link(false, true, true), link(false, false, true)] as const
    const cameras = [litFigures, color] as const
    const shadows = [castFigures, caster] as const
    swatches(gl)
    function illuminate(lights: Lights, rain: number, level: number) {
        for (const pass of passes) {
            gl.useProgram(pass.program)
            gl.uniform1i(pass.lampCount, Math.min(lights.count, level === 0 ? 4 : level === 1 ? 9 : 18))
            gl.uniform4fv(pass.lamps, lights.data)
            gl.uniform1f(pass.rain, rain)
        }
    }
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, bones * 3, maxRigs)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    function uploadRig(rig: Rig) {
        gl.activeTexture(gl.TEXTURE3)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, bones * 3, rig.count, gl.RGBA, gl.FLOAT, rig.data)
        gl.activeTexture(gl.TEXTURE0)
    }
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, 256, 256)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.activeTexture(gl.TEXTURE0)
    function occlusion(field: Contacts) {
        gl.activeTexture(gl.TEXTURE2)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 256, gl.RED, gl.UNSIGNED_BYTE, field.pixels)
        gl.uniform2f(active.origin, field.x, field.z)
        gl.activeTexture(gl.TEXTURE0)
    }
    let passes = cameras
    let active = color
    let inFigures = false
    function select(figures: boolean) {
        if (figures !== inFigures) {
            inFigures = figures
            active = figures ? passes[0] : passes[1]
            gl.useProgram(active.program)
        }
    }
    const counts = { triangles: 0, calls: 0, shadowTriangles: 0, shadowCalls: 0, passes: 2, bytes: 0 }

    function begin(time: number, daylight: number, angle: number, distance: number, depth: boolean, level: number) {
        const light = afterDark ? 0 : daylight
        const phase = afterDark ? Math.PI : angle
        const size = level === 2 ? 2048 : level === 1 ? 1280 : 768
        inFigures = false
        shadow(depth ? size : 0)
        if (depth) {
            counts.triangles = 0
            counts.calls = 0
            counts.bytes = size * size * 2 + swatchBytes + 256 * 256 + bones * 48 * maxRigs
            sun.fit(view, distance, phase, size)
            gl.viewport(0, 0, size, size)
            gl.clear(gl.DEPTH_BUFFER_BIT)
            gl.enable(gl.POLYGON_OFFSET_FILL)
            gl.polygonOffset(1.3, 1.5)
        } else {
            counts.shadowCalls = counts.calls
            counts.shadowTriangles = counts.triangles
            gl.disable(gl.POLYGON_OFFSET_FILL)
            gl.viewport(0, 0, canvas.width, canvas.height)
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        }
        passes = depth ? shadows : level === 0 ? lowCamera : cameras
        for (const pass of passes) {
            active = pass
            gl.useProgram(active.program)
            gl.uniform1i(active.tier, level)
            if (!depth) {
                const dusk = 1 - Math.abs(2 * light - 1)
                gl.uniform3f(
                    active.haze,
                    0.18 + 0.54 * light + 0.52 * dusk,
                    0.24 + 0.56 * light + 0.031 * dusk,
                    0.38 + 0.45 * light - 0.115 * dusk,
                )
                gl.uniform3fv(active.sun, sun.direction)
                gl.uniform2f(active.texel, 1 / size, sun.span / size)
                gl.uniform1f(active.day, light)
                gl.uniform3f(active.eye, view.x, view.y, view.z)
                gl.uniform3f(active.right, view.co, 0, view.si)
                gl.uniform3f(active.up, view.si * view.sp, view.cp, -view.co * view.sp)
                gl.uniform3f(active.forward, view.si * view.cp, -view.sp, -view.co * view.cp)
                gl.uniform2f(active.focal, (2 * view.f) / view.width, (2 * view.f) / view.height)
            }
            gl.uniformMatrix4fv(active.matrix, false, sun.matrix)
            gl.uniform1f(active.clock, time)
        }
    }
    function visible(x: number, y: number, z: number, r: number) {
        return passes === shadows ? sun.visible(x, y, z, r) : view.visible(x, y, z, r)
    }
    function attr(index: number, n: number, stride: number, offset: number) {
        gl.enableVertexAttribArray(index)
        gl.vertexAttribPointer(index, n, gl.FLOAT, false, stride * 4, offset * 4)
    }
    function upload(mesh: Mesh, instances = 0): Batch {
        const vao = gl.createVertexArray()
        gl.bindVertexArray(vao)
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.vertices), gl.STATIC_DRAW)
        attr(0, 3, 9, 0)
        attr(1, 3, 9, 3)
        attr(2, 3, 9, 6)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.indices), gl.STATIC_DRAW)
        const buffer = gl.createBuffer()
        const data = new Float32Array(instances * 12)
        if (instances) {
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
            gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
            for (let i = 0; i < 3; i++) {
                attr(i + 3, 4, 12, i * 4)
                gl.vertexAttribDivisor(i + 3, 1)
            }
        }
        return { vao, count: mesh.indices.length, buffer, data, size: 0 }
    }
    function draw(batch: Batch, kind = 0) {
        const n = kind === 0 ? 1 : batch.size
        if (n === 0) {
            return
        }
        select(kind === 1)
        gl.bindVertexArray(batch.vao)
        if (kind) {
            gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer)
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.data, 0, n * 12)
        }
        gl.uniform1i(active.mode, kind)
        gl.drawElementsInstanced(gl.TRIANGLES, batch.count, gl.UNSIGNED_INT, 0, n)
        counts.triangles += (batch.count * n) / 3
        counts.calls++
        batch.size = 0
    }
    // Reorder triangle indices once. Coalesce adjacent visible sectors into a single draw without
    // copying or rebuilding the vertex buffer when the camera moves.
    function landscape(mesh: Mesh) {
        const bins = Array.from({ length: 82 }, () => ({
            x: 0,
            y: 0,
            z: 0,
            r: 0,
            start: 0,
            count: 0,
            faces: [] as number[],
        }))
        const { indices, vertices } = mesh
        for (let i = 0; i < indices.length; i += 3) {
            const a = indices[i] ?? 0
            const x = Math.floor(((vertices[a * 9] ?? 0) + 72) / 16)
            const z = Math.floor(((vertices[a * 9 + 2] ?? 0) + 72) / 16)
            const sky = vertices[a * 9 + 6] === 3 || vertices[a * 9 + 6] === 10
            const bin = bins[x < 0 || x >= 9 || z < 0 || z >= 9 || sky ? 81 : z * 9 + x]
            if (bin) {
                bin.faces.push(a, indices[i + 1] ?? 0, indices[i + 2] ?? 0)
            }
        }
        indices.length = 0
        for (const bin of bins) {
            bin.start = indices.length
            bin.count = bin.faces.length
            for (const n of bin.faces) {
                indices.push(n)
            }
            if (bin.count) {
                Object.assign(bin, bounds(vertices, indices, bin.start, bin.count))
            }
            bin.faces.length = 0
        }
        const batch = upload(mesh)
        vertices.length = 0
        indices.length = 0
        return () => {
            select(false)
            gl.bindVertexArray(batch.vao)
            gl.uniform1i(active.mode, 0)
            let count = 0
            let start = 0
            for (let i = 0; i < bins.length; i++) {
                const b = bins[i]
                if (!b || b.count === 0) {
                    continue
                }
                if (i === 81 ? passes !== shadows : visible(b.x, b.y, b.z, b.r)) {
                    if (count === 0) {
                        start = b.start
                    }
                    count += b.count
                } else if (count === 0) {
                    continue
                } else {
                    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, start * 4)
                    counts.calls++
                    counts.triangles += count / 3
                    count = 0
                }
            }
            if (count) {
                gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, start * 4)
                counts.calls++
                counts.triangles += count / 3
            }
        }
    }
    // After opaque geometry, blend only the nearest surface. Overlapping
    // leaves would otherwise keep the crown opaque for most of the fade.
    function fade(batch: Batch, opacity: number) {
        const size = batch.size
        gl.colorMask(false, false, false, false)
        draw(batch, 2)
        gl.colorMask(true, true, true, true)
        gl.depthFunc(gl.EQUAL)
        gl.enable(gl.BLEND)
        gl.blendColor(0, 0, 0, opacity)
        gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA)
        batch.size = size
        draw(batch, 2)
        gl.disable(gl.BLEND)
        gl.depthFunc(gl.LESS)
    }
    function flames(batch: Batch) {
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        draw(batch, 2)
        gl.disable(gl.BLEND)
    }
    return { uploadRig, fade, flames, illuminate, occlusion, begin, visible, upload, draw, counts, landscape }
}
