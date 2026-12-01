import type { WebGPURenderer } from 'three/webgpu'

/** What the graphics device says about itself, for the device pass. */
export interface AdapterFacts {
    /** Vendor, architecture, device and description, as far as the browser tells. */
    readonly adapter: string
    readonly features: readonly string[]
    readonly limits: Readonly<Record<string, number>>
}

/** The WebGPU limits a GPU-driven exhibit plans around. */
const LIMITS = [
    'maxTextureDimension2D',
    'maxBufferSize',
    'maxStorageBufferBindingSize',
    'maxStorageBuffersPerShaderStage',
    'maxSampledTexturesPerShaderStage',
    'maxComputeInvocationsPerWorkgroup',
    'maxComputeWorkgroupsPerDimension',
    'maxColorAttachments',
] as const

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

function isIterable(value: unknown): value is Iterable<unknown> {
    return isRecord(value) && Symbol.iterator in value
}

function isWebGL2(value: unknown): value is WebGL2RenderingContext {
    return typeof WebGL2RenderingContext !== 'undefined' && value instanceof WebGL2RenderingContext
}

function webgpuFacts(device: Record<string, unknown>): AdapterFacts {
    const info: unknown = device['adapterInfo']
    const parts: string[] = []
    if (isRecord(info)) {
        for (const key of ['vendor', 'architecture', 'device', 'description']) {
            const value = info[key]
            if (typeof value === 'string' && value !== '') {
                parts.push(value)
            }
        }
    }
    const features: string[] = []
    const featureSet = device['features']
    if (isIterable(featureSet)) {
        for (const name of featureSet) {
            features.push(String(name))
        }
    }
    const limits: Record<string, number> = {}
    const deviceLimits = device['limits']
    if (isRecord(deviceLimits)) {
        for (const name of LIMITS) {
            const value = deviceLimits[name]
            if (typeof value === 'number') {
                limits[name] = value
            }
        }
    }
    return { adapter: parts.join(', '), features: features.toSorted(), limits }
}

function webglFacts(gl: WebGL2RenderingContext): AdapterFacts {
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    const name: unknown = gl.getParameter(debug === null ? gl.RENDERER : debug.UNMASKED_RENDERER_WEBGL)
    const limits: Record<string, number> = {}
    for (const [label, parameter] of [
        ['MAX_TEXTURE_SIZE', gl.MAX_TEXTURE_SIZE],
        ['MAX_VERTEX_TEXTURE_IMAGE_UNITS', gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS],
        ['MAX_DRAW_BUFFERS', gl.MAX_DRAW_BUFFERS],
    ] as const) {
        const value: unknown = gl.getParameter(parameter)
        if (typeof value === 'number') {
            limits[label] = value
        }
    }
    const features = (gl.getSupportedExtensions() ?? []).filter(
        (extension) => extension.includes('float') || extension.includes('compressed'),
    )
    return { adapter: typeof name === 'string' ? name : '', features, limits }
}

/** Read the device's own description: the WebGPU device three made, or the WebGL 2 context it fell back to. */
export function readAdapterFacts(renderer: WebGPURenderer): AdapterFacts {
    const device: unknown = 'device' in renderer.backend ? renderer.backend.device : null
    if (isRecord(device)) {
        return webgpuFacts(device)
    }
    const gl: unknown = renderer.getContext()
    return isWebGL2(gl) ? webglFacts(gl) : { adapter: '', features: [], limits: {} }
}
