/**
 * E5.5 No Engine: the renderer. The town, drawn with WebGPU and nothing else.
 *
 * Read `technique.ts` first: it is the frame as a plan. This file is the same frame as calls on a `GPUDevice`.
 * It has two halves, and the split between them is the first thing an engine is for:
 *
 *   the constructor   everything that is made once: buffers, textures, pipelines, bind groups. Making these is
 *                     slow (a pipeline compiles shaders), so it must not happen while frames are being drawn
 *   `frame()`         everything that happens every frame: three buffer writes, one render pass, one submit
 *
 * Every object asked of the device is given a label and noted in `resources`, with a count of the commands that
 * used it this frame: that list is what the exhibit's HUD shows.
 */
import type { MeshTable } from '@cutaway/core'
import { FLOATS_PER_VERTEX } from '@cutaway/core'

import { FRAME_FLOATS, SHADER } from './raw.wgsl.ts'
import { INDIRECT_U32S, zeroCommands } from './technique.ts'
import type { CommandCounts, DrawPlan } from './technique.ts'

/** Samples a pixel: 4x multisampling, as three's own canvas has. */
const SAMPLES = 4
const DEPTH_FORMAT: GPUTextureFormat = 'depth24plus'
/**
 * WebGPU's usage flags, as the specification numbers them. A browser has these as `BUFFER.VERTEX` and so
 * on; the type library this repository is checked against declares the interfaces but not those tables.
 */
const BUFFER = {
    MAP_READ: 0x1,
    COPY_SRC: 0x4,
    COPY_DST: 0x8,
    INDEX: 0x10,
    VERTEX: 0x20,
    UNIFORM: 0x40,
    STORAGE: 0x80,
    INDIRECT: 0x100,
    QUERY_RESOLVE: 0x200,
} as const
const STAGE = { VERTEX: 0x1, FRAGMENT: 0x2 } as const
const TEXTURE_RENDER_ATTACHMENT = 0x10
const MAP_MODE_READ = 0x1
/** Bytes of the `Draw` struct in the shader. */
const DRAW_BYTES = 8

function ignore(): void {}

/** One thing the device was asked to make. */
export interface RawResource {
    readonly type: 'pipeline' | 'bind group' | 'buffer' | 'bundle'
    readonly label: string
    /** Commands that named it in the last frame. */
    uses: number
}

export interface RawTownOptions {
    readonly device: GPUDevice
    /** The art kit's meshes, as baked: one vertex buffer and one index buffer hold every model. */
    readonly table: MeshTable
    /** Per instance, eight floats: x, y, z, scale, yaw, sway, kind, unused. As `InstanceSet` takes them. */
    readonly instances: Float32Array
    /** The art kit's palette, as three uploaded it. */
    readonly palette: GPUTexture
    /** The format of the texture the town is drawn into. */
    readonly format: GPUTextureFormat
}

export class RawTown {
    readonly resources: RawResource[] = []
    /** The commands of the last frame, counted as they were made. */
    readonly commands: CommandCounts = zeroCommands()
    /** Commands held in the bundle, recorded once. 0 until a bundle has been recorded. */
    bundledCommands = 0
    /** Pipelines, bind groups and bundles made during the last frame. Zero, unless something is wrong. */
    created = 0
    /** Main-thread milliseconds the last frame took to write, encode and submit. Only ever shown. */
    encodeMs = 0
    /** GPU milliseconds of the pass, a few frames late, or -1 where the device cannot time one. */
    gpuMs = -1

    readonly #device: GPUDevice
    readonly #format: GPUTextureFormat
    readonly #palette: GPUTexture
    readonly #module: GPUShaderModule
    readonly #frameLayout: GPUBindGroupLayout
    readonly #drawLayout: GPUBindGroupLayout
    readonly #pipelineLayout: GPUPipelineLayout
    readonly #sampler: GPUSampler
    readonly #vertices: GPUBuffer
    readonly #indices: GPUBuffer
    readonly #frameUniforms: GPUBuffer
    readonly #instances: GPUBuffer
    readonly #slots: GPUBuffer
    #drawUniforms: GPUBuffer | null = null
    #indirect: GPUBuffer | null = null
    #groundPipeline: GPURenderPipeline
    #townPipeline: GPURenderPipeline
    #frameGroup: GPUBindGroup
    #drawGroup: GPUBindGroup | null = null
    #bundle: GPURenderBundle | null = null
    #plan: DrawPlan | null = null
    #stride = 256

    // The pass's own textures, remade when the target changes size.
    #target: GPUTexture | null = null
    #color: GPUTexture | null = null
    #depth: GPUTexture | null = null
    readonly #clear = { r: 0, g: 0, b: 0, a: 1 }
    #passDescriptor: GPURenderPassDescriptor | null = null
    #timestampWrites: GPURenderPassTimestampWrites | undefined = undefined
    readonly #offset = new Uint32Array(1)
    readonly #bundles: GPURenderBundle[] = []
    readonly #commandBuffers: GPUCommandBuffer[] = []
    readonly #bundleCounts = zeroCommands()

    // Timing the pass on the GPU: two timestamps, resolved into one buffer and copied to one that can be read.
    readonly #timer: { querySet: GPUQuerySet; resolve: GPUBuffer; readback: GPUBuffer } | null = null
    #reading = false
    readonly #onMapped: () => void

    constructor(options: RawTownOptions) {
        const { device, table } = options
        this.#device = device
        this.#format = options.format
        this.#palette = options.palette
        this.#stride = Math.max(256, device.limits.minUniformBufferOffsetAlignment)

        // ----- Buffers: memory on the GPU. Each says what it will be used for, and that cannot change. -----
        this.#vertices = this.#buffer('vertices', table.vertices, BUFFER.VERTEX)
        this.#indices = this.#buffer('indices', table.indices, BUFFER.INDEX)
        this.#instances = this.#buffer('instances', options.instances, BUFFER.STORAGE)
        this.#slots = this.#emptyBuffer('slot list', (options.instances.length / 8) * 4, BUFFER.STORAGE)
        this.#frameUniforms = this.#emptyBuffer('frame uniforms', FRAME_FLOATS * 4, BUFFER.UNIFORM)

        this.#sampler = device.createSampler({
            label: 'no-engine palette sampler',
            magFilter: 'linear',
            minFilter: 'linear',
        })
        this.#module = device.createShaderModule({ label: 'no-engine town shaders', code: SHADER })

        // ----- Bind group layouts: the shape of what the shaders read. A pipeline is compiled against these. -----
        this.#frameLayout = device.createBindGroupLayout({
            label: 'no-engine frame layout',
            entries: [
                { binding: 0, visibility: STAGE.VERTEX | STAGE.FRAGMENT, buffer: {} },
                { binding: 1, visibility: STAGE.VERTEX, buffer: { type: 'read-only-storage' } },
                { binding: 2, visibility: STAGE.VERTEX, buffer: { type: 'read-only-storage' } },
                { binding: 3, visibility: STAGE.FRAGMENT, sampler: {} },
                { binding: 4, visibility: STAGE.FRAGMENT, texture: {} },
            ],
        })
        this.#drawLayout = device.createBindGroupLayout({
            label: 'no-engine draw layout',
            entries: [
                {
                    binding: 0,
                    visibility: STAGE.VERTEX,
                    // One buffer holds every draw's numbers; each draw names its own place in it.
                    buffer: { hasDynamicOffset: true, minBindingSize: DRAW_BYTES },
                },
            ],
        })
        this.#pipelineLayout = device.createPipelineLayout({
            label: 'no-engine pipeline layout',
            bindGroupLayouts: [this.#frameLayout, this.#drawLayout],
        })

        this.#groundPipeline = this.#createPipeline('ground')
        this.#townPipeline = this.#createPipeline('town')
        this.#frameGroup = this.#createFrameGroup()
        this.#note('pipeline', 'ground')
        this.#note('pipeline', 'town')
        this.#note('bind group', 'frame')
        this.#note('bind group', 'draw')
        this.#note('buffer', 'draw uniforms')
        this.#note('buffer', 'indirect')
        this.#note('bundle', 'town')

        if (device.features.has('timestamp-query')) {
            const querySet = device.createQuerySet({ label: 'no-engine pass timer', type: 'timestamp', count: 2 })
            const resolve = device.createBuffer({
                label: 'no-engine pass timer, resolved',
                size: 16,
                usage: BUFFER.QUERY_RESOLVE | BUFFER.COPY_SRC,
            })
            const readback = device.createBuffer({
                label: 'no-engine pass timer, read',
                size: 16,
                usage: BUFFER.COPY_DST | BUFFER.MAP_READ,
            })
            this.#timer = { querySet, resolve, readback }
            this.#timestampWrites = { querySet, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 }
        }
        this.#onMapped = () => {
            const readback = this.#timer?.readback
            if (readback === undefined) {
                return
            }
            const [begin = 0n, end = 0n] = new BigInt64Array(readback.getMappedRange())
            this.gpuMs = Number(end - begin) / 1e6
            readback.unmap()
            this.#reading = false
        }
    }

    #note(type: RawResource['type'], label: string): void {
        this.resources.push({ type, label, uses: 0 })
    }

    #use(label: string, by = 1): void {
        for (const resource of this.resources) {
            if (resource.label === label) {
                resource.uses += by
            }
        }
    }

    #buffer(label: string, data: Float32Array | Uint16Array | Uint32Array, usage: number): GPUBuffer {
        const buffer = this.#emptyBuffer(label, data.byteLength, usage)
        this.#device.queue.writeBuffer(buffer, 0, data.buffer, data.byteOffset, data.byteLength)
        return buffer
    }

    #emptyBuffer(label: string, bytes: number, usage: number): GPUBuffer {
        this.#note('buffer', label)
        // Sizes are whole words.
        const size = Math.max(4, Math.ceil(bytes / 4) * 4)
        return this.#device.createBuffer({ label: `no-engine ${label}`, size, usage: usage | BUFFER.COPY_DST })
    }

    /**
     * A pipeline: everything about how triangles become pixels, fixed in advance so that the GPU's driver can
     * compile it once. Shaders, the vertex buffer's layout, which way round a front face is, the depth test, the
     * target's format and sample count. Change any of them and it is another pipeline.
     */
    #createPipeline(what: 'ground' | 'town'): GPURenderPipeline {
        const vertexBytes = FLOATS_PER_VERTEX * 4
        return this.#device.createRenderPipeline({
            label: `no-engine ${what} pipeline`,
            layout: this.#pipelineLayout,
            vertex: {
                module: this.#module,
                entryPoint: `${what}Vertex`,
                buffers:
                    what === 'ground'
                        ? []
                        : [
                              {
                                  arrayStride: vertexBytes,
                                  attributes: [
                                      { shaderLocation: 0, offset: 0, format: 'float32x3' },
                                      { shaderLocation: 1, offset: 12, format: 'float32x3' },
                                      { shaderLocation: 2, offset: 24, format: 'float32x2' },
                                  ],
                              },
                          ],
            },
            fragment: { module: this.#module, entryPoint: `${what}Fragment`, targets: [{ format: this.#format }] },
            primitive: { topology: 'triangle-list', frontFace: 'ccw', cullMode: what === 'ground' ? 'none' : 'back' },
            depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'less' },
            multisample: { count: SAMPLES },
        })
    }

    /** A bind group: the actual buffers and textures for one layout. What the shader's `@group(0)` names. */
    #createFrameGroup(): GPUBindGroup {
        return this.#device.createBindGroup({
            label: 'no-engine frame bind group',
            layout: this.#frameLayout,
            entries: [
                { binding: 0, resource: { buffer: this.#frameUniforms } },
                { binding: 1, resource: { buffer: this.#instances } },
                { binding: 2, resource: { buffer: this.#slots } },
                { binding: 3, resource: this.#sampler },
                { binding: 4, resource: this.#palette.createView() },
            ],
        })
    }

    #createDrawGroup(buffer: GPUBuffer): GPUBindGroup {
        return this.#device.createBindGroup({
            label: 'no-engine draw bind group',
            layout: this.#drawLayout,
            entries: [{ binding: 0, resource: { buffer, size: DRAW_BYTES } }],
        })
    }

    /** Take a new plan: a buffer with each draw's own numbers, written once, and room for the indirect table. */
    setPlan(plan: DrawPlan): void {
        this.#plan = plan
        this.#drawUniforms?.destroy()
        this.#indirect?.destroy()
        const draws = Math.max(1, plan.count)
        const words = new Uint32Array((draws * this.#stride) / 4)
        for (let d = 0; d < plan.count; d++) {
            words[(d * this.#stride) / 4] = plan.firstSlot[d] ?? 0
            // Draw 0 is the ground.
            words[(d * this.#stride) / 4 + 1] = d + 1
        }
        this.#drawUniforms = this.#device.createBuffer({
            label: 'no-engine draw uniforms',
            size: words.byteLength,
            usage: BUFFER.UNIFORM | BUFFER.COPY_DST,
        })
        this.#device.queue.writeBuffer(this.#drawUniforms, 0, words)
        this.#indirect = this.#device.createBuffer({
            label: 'no-engine indirect',
            size: draws * INDIRECT_U32S * 4,
            usage: BUFFER.INDIRECT | BUFFER.COPY_DST,
        })
        this.#drawGroup = this.#createDrawGroup(this.#drawUniforms)
        this.#bundle = null
    }

    /**
     * The draws themselves, to a render pass or to a bundle encoder: the two take the same commands. `skipEmpty`
     * leaves out draws with nothing in view, which only a pass encoded this frame can know.
     */
    #encode(
        to: GPURenderPassEncoder | GPURenderBundleEncoder,
        counts: CommandCounts,
        indirectTable: Uint32Array | null,
    ): void {
        const plan = this.#plan
        const indirect = this.#indirect
        const drawGroup = this.#drawGroup
        if (plan === null || indirect === null || drawGroup === null) {
            return
        }
        // The ground: a pipeline, what it reads, and six vertices that the shader makes up.
        to.setPipeline(this.#groundPipeline)
        to.setBindGroup(0, this.#frameGroup)
        this.#offset[0] = 0
        to.setBindGroup(1, drawGroup, this.#offset, 0, 1)
        to.draw(6)
        // The town: another pipeline, the same bind group, the kit's vertices and indices.
        to.setPipeline(this.#townPipeline)
        to.setVertexBuffer(0, this.#vertices)
        to.setIndexBuffer(this.#indices, 'uint16')
        counts.setPipeline += 2
        counts.setBindGroup += 2
        counts.setVertexBuffer += 1
        counts.setIndexBuffer += 1
        counts.draw += 1
        let drawn = 0
        for (let d = 0; d < plan.count; d++) {
            if (indirectTable?.[d * INDIRECT_U32S + 1] === 0) {
                continue
            }
            // Which of the draw-uniform buffer's entries this draw reads, then the draw: its numbers are in the
            // indirect buffer, twenty bytes each.
            this.#offset[0] = d * this.#stride
            to.setBindGroup(1, drawGroup, this.#offset, 0, 1)
            to.drawIndexedIndirect(indirect, d * INDIRECT_U32S * 4)
            drawn += 1
        }
        counts.setBindGroup += drawn
        counts.draw += drawn
    }

    /** Record the town's commands once. Replaying them is one command, whatever is in view. */
    #record(): GPURenderBundle {
        const encoder = this.#device.createRenderBundleEncoder({
            label: 'no-engine town bundle',
            colorFormats: [this.#format],
            depthStencilFormat: DEPTH_FORMAT,
            sampleCount: SAMPLES,
        })
        Object.assign(this.#bundleCounts, zeroCommands())
        this.#encode(encoder, this.#bundleCounts, null)
        const { setPipeline, setBindGroup, setVertexBuffer, setIndexBuffer, draw } = this.#bundleCounts
        this.bundledCommands = setPipeline + setBindGroup + setVertexBuffer + setIndexBuffer + draw
        return encoder.finish()
    }

    /** The pass's own textures: multisampled color, resolved into the target at the end of the pass, and depth. */
    #fit(target: GPUTexture): void {
        if (target === this.#target) {
            return
        }
        this.#target = target
        this.#color?.destroy()
        this.#depth?.destroy()
        const size = { width: target.width, height: target.height }
        const usage = TEXTURE_RENDER_ATTACHMENT
        this.#color = this.#device.createTexture({
            label: 'no-engine multisampled color',
            size,
            format: this.#format,
            sampleCount: SAMPLES,
            usage,
        })
        this.#depth = this.#device.createTexture({
            label: 'no-engine depth',
            size,
            format: DEPTH_FORMAT,
            sampleCount: SAMPLES,
            usage,
        })
        // Where the pass draws. Color is cleared, drawn multisampled, and resolved into the target; neither the
        // samples nor the depth are needed afterwards, so neither is stored.
        this.#passDescriptor = {
            label: 'no-engine raw pass',
            colorAttachments: [
                {
                    view: this.#color.createView(),
                    resolveTarget: target.createView(),
                    clearValue: this.#clear,
                    loadOp: 'clear',
                    storeOp: 'discard',
                },
            ],
            depthStencilAttachment: {
                view: this.#depth.createView(),
                depthClearValue: 1,
                depthLoadOp: 'clear',
                depthStoreOp: 'discard',
            },
        }
        if (this.#timestampWrites !== undefined) {
            this.#passDescriptor.timestampWrites = this.#timestampWrites
        }
    }

    /**
     * One frame of the town into `target`.
     *
     * `uniforms` is the `Frame` struct; `slots` the slot list, of which the first `slotCount` are sent;
     * `indirectTable` the five numbers a draw. With `bundled` the draws are replayed from a recording; with
     * `reuse` off, the pipelines and bind groups are made again first, as if nothing were kept between frames.
     */
    frame(
        target: GPUTexture,
        uniforms: Float32Array,
        slots: Uint32Array,
        slotCount: number,
        indirectTable: Uint32Array,
        bundled: boolean,
        reuse: boolean,
    ): void {
        const device = this.#device
        const plan = this.#plan
        if (plan === null || this.#indirect === null) {
            return
        }
        // performance.now() here only feeds the HUD. Nothing is scheduled from it.
        const startMs = performance.now()
        const counts = this.commands
        Object.assign(counts, zeroCommands())
        for (const resource of this.resources) {
            resource.uses = 0
        }
        this.created = 0

        if (!reuse) {
            // Break it: nothing is kept. Each of these is a round trip to the GPU process, and a pipeline may
            // compile its shaders again.
            this.#groundPipeline = this.#createPipeline('ground')
            this.#townPipeline = this.#createPipeline('town')
            this.#frameGroup = this.#createFrameGroup()
            if (this.#drawUniforms !== null) {
                this.#drawGroup = this.#createDrawGroup(this.#drawUniforms)
            }
            this.#bundle = null
            this.created = 4
        }
        if (bundled && this.#bundle === null) {
            this.#bundle = this.#record()
            this.created += 1
        }
        this.#fit(target)
        const descriptor = this.#passDescriptor
        if (descriptor === null) {
            return
        }

        // ----- What changed since last frame: the camera, who is in view, how many each draw draws -----
        device.queue.writeBuffer(this.#frameUniforms, 0, uniforms, 0, FRAME_FLOATS)
        device.queue.writeBuffer(this.#slots, 0, slots, 0, slotCount)
        device.queue.writeBuffer(this.#indirect, 0, indirectTable, 0, plan.count * INDIRECT_U32S)
        counts.writeBuffer += 3
        this.#use('frame uniforms')
        this.#use('slot list')
        this.#use('indirect')

        // ----- The pass -----
        this.#clear.r = uniforms[40] ?? 0
        this.#clear.g = uniforms[41] ?? 0
        this.#clear.b = uniforms[42] ?? 0
        const encoder = device.createCommandEncoder({ label: 'no-engine raw frame' })
        const pass = encoder.beginRenderPass(descriptor)
        counts.beginRenderPass += 1
        if (bundled && this.#bundle !== null) {
            this.#bundles[0] = this.#bundle
            pass.executeBundles(this.#bundles)
            counts.executeBundles += 1
            this.#use('town')
        } else {
            this.#encode(pass, counts, indirectTable)
            this.#use('ground', 1)
            this.#use('town', 1)
            this.#use('frame', 2)
            this.#use('draw', counts.setBindGroup - 2)
            this.#use('draw uniforms', counts.setBindGroup - 2)
            this.#use('indirect', counts.draw - 1)
            this.#use('vertices')
            this.#use('indices')
        }
        pass.end()

        // The pass's two timestamps, when the last pair has been read.
        const timer = this.#reading ? null : this.#timer
        if (timer !== null) {
            encoder.resolveQuerySet(timer.querySet, 0, 2, timer.resolve, 0)
            encoder.copyBufferToBuffer(timer.resolve, 0, timer.readback, 0, 16)
        }
        this.#commandBuffers[0] = encoder.finish()
        device.queue.submit(this.#commandBuffers)
        counts.submit += 1
        if (timer !== null) {
            this.#reading = true
            // A buffer destroyed while its map is pending rejects: that is `dispose`, and nothing is owed.
            void timer.readback.mapAsync(MAP_MODE_READ).then(this.#onMapped, ignore)
        }
        this.encodeMs = performance.now() - startMs
    }

    dispose(): void {
        for (const buffer of [
            this.#vertices,
            this.#indices,
            this.#frameUniforms,
            this.#instances,
            this.#slots,
            this.#drawUniforms,
            this.#indirect,
            this.#timer?.resolve,
            this.#timer?.readback,
        ]) {
            buffer?.destroy()
        }
        this.#color?.destroy()
        this.#depth?.destroy()
        this.#timer?.querySet.destroy()
    }
}
