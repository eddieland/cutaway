// The frame: one WebGLRenderer, the two scenes with their cameras, and the post stack (docs/ART.md, "Post stack").
//
//   world scene --+
//                 +--> scene buffer (half float, 4x MSAA) --+--> bloom (half resolution and below) --+
//   view scene ---+    depth cleared between the two        |                                        v
//                                                           +----------------------------------> final pass --> canvas
//
// Materials write linear light into the scene buffer (renderer.toneMapping stays NoToneMapping); the final pass is the
// only place where light becomes display color: speed blur, aberration, bloom, exposure, the neutral tone map, grade,
// vignette, the sRGB curve, grain and dither, in one full-screen draw. It is also the output pass: a separate
// OutputPass would be one more full-resolution copy for nothing.
//
// Three fallbacks, so the game draws on anything with WebGL 2:
// - no renderable half-float buffer: an 8-bit sRGB scene buffer and no bloom (light above 1 clips before the tone map);
// - no multisampled storage for the scene format: the same stack without MSAA;
// - settings.quality 0: pixel ratio 1, no MSAA, no bloom, and the final pass keeps only what a still frame needs.

import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

import type { SimEvent } from '../../sim/types.ts'
import type { Game, System } from '../api.ts'

// ---- tuning (docs/ART.md, "Post stack") ---------------------------------------------------------------------------

const MSAA_SAMPLES = 4
const PIXEL_RATIO_MAX = 2

const WORLD_NEAR_M = 0.08 // the hull keeps the eye 0.4 m from any wall; this leaves room for roll and landing dips
const WORLD_FAR_M = 6000 // the cloud sea and the backdrop bands reach 4 km
const VIEW_FOV_DEG = 58 // FEEL 5: the viewmodel's camera never follows the setting or the speed kick
const VIEW_NEAR_M = 0.01
const VIEW_FAR_M = 20

const BLOOM_STRENGTH = 0.35
const BLOOM_RADIUS = 0.6
const BLOOM_THRESHOLD = 1.0 // luminance: emissive strengths in ART.md are set against this

const EXPOSURE = 1.0
const SATURATION = 1.08
const CHROMA_SPEED_PX = 1.5 // aberration at the frame edge at full speed, in pixels of a 1080 line frame
const CHROMA_STRESS_PX = 3.0 // and at full lens stress (damage, a blast next to you)
const REFERENCE_HEIGHT_PX = 1080

const HURT_S = 0.5 // the vermilion pulse on damage
const HURT_FULL_DAMAGE = 40 // damage in one hit that gives the full pulse
const HURT_FLOOR = 0.35 // a graze still has to read
const LOW_HEALTH = 35 // FEEL 4.4: the low-health pulse starts here and is full at 15
const LOW_HEALTH_FULL = 15
const LOW_HEALTH_HZ = 1.4
const LOW_HEALTH_DESATURATION = 0.3
const DEATH_FADE_S = 0.4
const DEATH_EXPOSURE = 0.4
const DEATH_SATURATION = 0.15
const RESPAWN_S = 0.25 // a respawn opens one stop over and settles
const VERMILION = 0xff3b1f

/** Vertical field of view in degrees for a horizontal one given at 16:9 (FEEL 5): the same at any aspect. */
function verticalFovDeg(fovDeg: number): number {
    return (2 * Math.atan((Math.tan((fovDeg * Math.PI) / 360) * 9) / 16) * 180) / Math.PI
}

const saturate = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)

function smoothstep(lo: number, hi: number, x: number): number {
    const t = saturate((x - lo) / (hi - lo))
    return t * t * (3 - 2 * t)
}

// ---- the final pass -----------------------------------------------------------------------------------------------

const FINAL_VERTEX = /* glsl */ `
varying vec2 vUv;

void main() {
    vUv = uv;
    // The quad's one triangle is already in clip space.
    gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const FINAL_FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse;
uniform sampler2D tBloom;
uniform vec2 uTexel;        // one pixel of the scene buffer, in uv
uniform float uAspect;
uniform float uSpeed;       // 0..1
uniform float uChromaPx;    // aberration at the corner, in pixels
uniform float uExposure;
uniform float uSaturation;
uniform vec3 uTint;         // the vignette's warning color
uniform float uTintAmount;  // 0..1
uniform float uSeed;        // changes every frame, so grain and dither never sit still

varying vec2 vUv;

const float BLUR_LENGTH = 0.036;   // of the distance to the center: 0.018 uv at the edge of a 16:9 frame
const float BLUR_INNER = 0.55;     // the middle of the frame is never blurred: that is where you aim
const float VIGNETTE = 0.22;
const float VIGNETTE_INNER = 0.65;
const float CONTRAST = 1.08;
const float GRAIN = 0.025;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
const vec3 SHADOW_TONE = vec3(0.0137, 0.0284, 0.0685);    // #1F2F4A
const vec3 HIGHLIGHT_TONE = vec3(1.0, 0.7605, 0.5271);    // #FFE2C0

// One value per pixel with no pattern the eye can lock on to (Hoskins, "hash without sine").
float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

// three's NeutralToneMapping (tonemapping_pars_fragment), copied so that exposure is ours and nothing depends on
// how the renderer feeds that chunk. It leaves anything under 0.76 alone, which is what keeps the reserved hues.
vec3 neutralToneMap(vec3 color) {
    const float startCompression = 0.8 - 0.04;
    const float desaturation = 0.15;
    float x = min(color.r, min(color.g, color.b));
    float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
    color -= offset;
    float peak = max(color.r, max(color.g, color.b));
    if (peak < startCompression) return color;
    float d = 1.0 - startCompression;
    float newPeak = 1.0 - d * d / (peak + d - startCompression);
    color *= newPeak / peak;
    float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
    return mix(color, vec3(newPeak), g);
}

vec3 srgbCurve(vec3 c) {
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

void main() {
    vec2 fromCenter = vUv - 0.5;
    // 0 at the center, 1 in the corner, round on screen whatever the aspect.
    float r = length(fromCenter * vec2(uAspect, 1.0)) / length(vec2(uAspect, 1.0) * 0.5);

    vec3 color;
    #ifdef MOTION_FX
        vec2 dirPx = fromCenter / uTexel;
        vec2 chroma = dirPx / max(length(dirPx), 1e-4) * uTexel * (r * uChromaPx);
        float blur = smoothstep(BLUR_INNER, 1.0, r) * uSpeed;
        // textureLod: a fetch inside a branch has no derivatives, and these buffers have no mips anyway.
        if (blur > 0.002) {
            // Eight taps toward the center, jittered per pixel so the steps turn into grain and not into bands.
            // Red and blue each take four of them, pushed apart by the aberration: both effects for eight fetches.
            vec2 span = -fromCenter * (BLUR_LENGTH * blur);
            // Interleaved gradient noise (Jimenez): its error spreads evenly, where white noise would clump.
            float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed, vec2(0.06711056, 0.00583715))));
            vec3 sum = vec3(0.0);
            for (int i = 0; i < 8; i++) {
                float t = (float(i) + jitter) / 8.0;
                // 0, 3, 4, 7 go outward and 1, 2, 5, 6 inward: both sets are centered on the same point of the span.
                bool outward = i == 0 || i == 3 || i == 4 || i == 7;
                vec3 tap = textureLod(tDiffuse, vUv + span * t + (outward ? chroma : -chroma), 0.0).rgb;
                sum += tap * (outward ? vec3(2.0, 1.0, 0.0) : vec3(0.0, 1.0, 2.0));
            }
            color = sum / 8.0;
        } else if (uChromaPx > 0.01) {
            vec3 outer = textureLod(tDiffuse, vUv + chroma, 0.0).rgb;
            vec3 inner = textureLod(tDiffuse, vUv - chroma, 0.0).rgb;
            color = vec3(outer.r, 0.5 * (outer.g + inner.g), inner.b);
        } else {
            color = textureLod(tDiffuse, vUv, 0.0).rgb;
        }
    #else
        color = texture2D(tDiffuse, vUv).rgb;
    #endif

    #ifdef BLOOM
        color += texture2D(tBloom, vUv).rgb;
    #endif

    // A half-float buffer can hold a negative or an infinity from one bad pixel; neither may reach the tone map.
    color = clamp(color * uExposure, 0.0, 64.0);
    color = neutralToneMap(color);

    float luma = dot(color, LUMA);
    color = mix(vec3(luma), color, uSaturation);
    // Split tone: blue into the shadows, peach into the highlights. A few percent, felt more than seen.
    color = mix(color, SHADOW_TONE, 0.06 * (1.0 - smoothstep(0.0, 0.35, luma)));
    color = mix(color, HIGHLIGHT_TONE, 0.04 * smoothstep(0.45, 1.0, luma));

    float edge = smoothstep(VIGNETTE_INNER, 1.25, r);
    color *= 1.0 - VIGNETTE * edge;
    // The warning tint reaches further in than the vignette and lifts dark pixels too, so it reads over a dark wall.
    float warn = uTintAmount * smoothstep(0.3, 1.1, r);
    color = mix(color, uTint * (0.35 + 0.65 * luma), warn);

    color = srgbCurve(clamp(color, 0.0, 1.0));
    color = (color - 0.5) * CONTRAST + 0.5;

    float noise = hash12(gl_FragCoord.xy + uSeed * 1.618);
    #ifdef MOTION_FX
        // Grain sits in the mid tones: none on white, where it would read as dirt, and little in black.
        color += (noise - 0.5) * GRAIN * (1.0 - 0.7 * luma);
    #endif
    // Half a bit of triangular dither: the sky is a smooth gradient and 8 bits would band it.
    float tri = noise + hash12(gl_FragCoord.yx + uSeed * 2.618) - 1.0;
    color += tri * (0.5 / 255.0);

    gl_FragColor = vec4(color, 1.0);
}
`

// ---- bloom --------------------------------------------------------------------------------------------------------

const BLUR_X = new THREE.Vector2(1, 0)
const BLUR_Y = new THREE.Vector2(0, 1)

/**
 * three's bloom without its last step. The stock pass ends by drawing its result additively over the scene buffer.
 * Ours is multisampled, so that would be one more full-resolution draw into four samples and one more resolve; the
 * final pass reads `texture` and adds it while it has the scene in hand anyway. The stages are otherwise the stock
 * ones, on the stock materials and targets: bright pass at half resolution, five blurred mips, one composite.
 */
class BloomPass extends UnrealBloomPass {
    quad = new FullScreenQuad()

    /** The composite of all mips, valid after render(). */
    get texture(): THREE.Texture {
        return this.renderTargetsHorizontal[0].texture
    }

    override render(r: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
        const renderer = r
        // No clears: every stage is an opaque full-screen draw.
        const quad = this.quad
        const bright = this.materialHighPassFilter
        bright.uniforms['tDiffuse'].value = read.texture
        bright.uniforms['luminosityThreshold'].value = this.threshold
        quad.material = bright
        renderer.setRenderTarget(this.renderTargetBright)
        quad.render(renderer)

        let input = this.renderTargetBright
        for (let i = 0; i < this.nMips; i++) {
            const blur = this.separableBlurMaterials[i]
            quad.material = blur
            blur.uniforms['colorTexture'].value = input.texture
            blur.uniforms['direction'].value = BLUR_X
            renderer.setRenderTarget(this.renderTargetsHorizontal[i])
            quad.render(renderer)
            blur.uniforms['colorTexture'].value = this.renderTargetsHorizontal[i].texture
            blur.uniforms['direction'].value = BLUR_Y
            renderer.setRenderTarget(this.renderTargetsVertical[i])
            quad.render(renderer)
            input = this.renderTargetsVertical[i]
        }

        const composite = this.compositeMaterial
        composite.uniforms['bloomStrength'].value = this.strength
        composite.uniforms['bloomRadius'].value = this.radius
        quad.material = composite
        renderer.setRenderTarget(this.renderTargetsHorizontal[0])
        quad.render(renderer)
    }

    override dispose(): void {
        super.dispose()
        this.quad.dispose()
    }
}

// ---- context ------------------------------------------------------------------------------------------------------

function createContext(canvas: HTMLCanvasElement): WebGL2RenderingContext {
    // three does not forward `desynchronized`, so the context is made here. It is a hint: where the platform honors
    // it the canvas skips the compositor (lower latency), elsewhere it is ignored.
    // No depth or stencil on the canvas itself: only the final full-screen pass ever draws to it.
    const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        desynchronized: true,
        powerPreference: 'high-performance',
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
    })
    if (gl === null) throw new Error('FERROWIND needs WebGL 2, and this browser or device did not provide it.')
    return gl
}

/** Asks the driver directly: an extension string is a promise, a complete framebuffer is the fact. */
function canRenderHalfFloat(gl: WebGL2RenderingContext): boolean {
    if (gl.getExtension('EXT_color_buffer_float') === null && gl.getExtension('EXT_color_buffer_half_float') === null) {
        return false
    }
    const texture = gl.createTexture()
    const framebuffer = gl.createFramebuffer()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 4, 4, 0, gl.RGBA, gl.HALF_FLOAT, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.deleteFramebuffer(framebuffer)
    gl.deleteTexture(texture)
    return complete
}

/** The most samples, up to `wanted`, that a renderbuffer of this format can have. Float formats may have none. */
function supportedSamples(gl: WebGL2RenderingContext, internalFormat: number, wanted: number): number {
    const counts: unknown = gl.getInternalformatParameter(gl.RENDERBUFFER, internalFormat, gl.SAMPLES)
    if (!(counts instanceof Int32Array)) return 0
    let best = 0
    for (let i = 0; i < counts.length; i++) {
        if (counts[i] <= wanted && counts[i] > best) best = counts[i]
    }
    return best
}

// ---- the renderer -------------------------------------------------------------------------------------------------

export function createRenderer(game: Game): System & { render(): void } {
    const canvas = game.canvas
    const gl = createContext(canvas)
    const renderer = new THREE.WebGLRenderer({ canvas, context: gl })
    renderer.toneMapping = THREE.NoToneMapping
    renderer.setClearColor(0x000000, 1)
    // Every pass clears what it needs itself, and the counters must add up over the whole frame, not the last quad.
    renderer.autoClear = false
    renderer.info.autoReset = false
    // The level owns the one shadow map and renders it once (ART.md, "Shadows"); this only switches shadows on.
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap

    // `?ldr=1` forces the 8-bit fallback, so it can be looked at on a machine that does not need it.
    const forceLdr = new URLSearchParams(window.location.search).get('ldr') === '1'
    const hdr = !forceLdr && canRenderHalfFloat(gl)
    const maxSamples = supportedSamples(gl, hdr ? gl.RGBA16F : gl.SRGB8_ALPHA8, MSAA_SAMPLES)
    // The probes above talked to the context behind three's back.
    renderer.resetState()

    const scene = new THREE.Scene()
    scene.name = 'world'
    const viewScene = new THREE.Scene()
    viewScene.name = 'view'
    const camera = new THREE.PerspectiveCamera(verticalFovDeg(game.settings.fovDeg), 16 / 9, WORLD_NEAR_M, WORLD_FAR_M)
    camera.name = 'world-camera'
    const viewCamera = new THREE.PerspectiveCamera(VIEW_FOV_DEG, 16 / 9, VIEW_NEAR_M, VIEW_FAR_M)
    viewCamera.name = 'view-camera'
    // In their scenes, so that whatever a system parents to a camera is drawn.
    scene.add(camera)
    viewScene.add(viewCamera)

    game.renderer = renderer
    game.scene = scene
    game.camera = camera
    game.viewScene = viewScene
    game.viewCamera = viewCamera

    function makeSceneTarget(samples: number): THREE.WebGLRenderTarget {
        const target = new THREE.WebGLRenderTarget(1, 1, {
            // Linear light needs the range of a half float. The fallback stores it sRGB-encoded in 8 bits (the
            // hardware encodes on write and decodes on read), which keeps the dark end free of banding.
            type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
            colorSpace: hdr ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace,
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            generateMipmaps: false,
            depthBuffer: true,
            stencilBuffer: false,
            // Nothing samples the scene's depth afterwards: resolve color only.
            resolveDepthBuffer: false,
            samples,
        })
        target.texture.name = 'scene'
        return target
    }

    let quality = game.settings.quality > 0 ? 1 : 0
    const composer = new EffectComposer(renderer, makeSceneTarget(quality > 0 ? maxSamples : 0))
    // Sizes are handed over in whole device pixels (see syncSize), so the composer must not scale them again.
    composer.setPixelRatio(1)

    const worldPass = new RenderPass(scene, camera)
    // The first-person layer goes over the world in the same multisampled buffer, with a fresh depth buffer so a
    // gun never pokes through a wall; it blooms and grades with everything else.
    const viewPass = new RenderPass(viewScene, viewCamera)
    viewPass.clear = false
    viewPass.clearDepth = true
    const bloomPass = new BloomPass(new THREE.Vector2(2, 2), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD)

    const uniforms = {
        tDiffuse: { value: null },
        tBloom: { value: bloomPass.texture },
        uTexel: { value: new THREE.Vector2(1, 1) },
        uAspect: { value: 16 / 9 },
        uSpeed: { value: 0 },
        uChromaPx: { value: 0 },
        uExposure: { value: EXPOSURE },
        uSaturation: { value: SATURATION },
        uTint: { value: new THREE.Color(VERMILION) },
        uTintAmount: { value: 0 },
        uSeed: { value: 0 },
    }
    const finalMaterial = new THREE.ShaderMaterial({
        name: 'final',
        uniforms,
        vertexShader: FINAL_VERTEX,
        fragmentShader: FINAL_FRAGMENT,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
    })
    const finalPass = new ShaderPass(finalMaterial)
    // It draws to the canvas. Swapping would make the composer alternate between its two buffers from frame to
    // frame, and the second multisampled buffer (never allocated as long as it is never bound) would become real.
    finalPass.needsSwap = false

    composer.addPass(worldPass)
    composer.addPass(viewPass)
    composer.addPass(bloomPass)
    composer.addPass(finalPass)

    function applyQuality(): void {
        const high = quality > 0
        const samples = high ? maxSamples : 0
        if (composer.renderTarget1.samples !== samples) composer.reset(makeSceneTarget(samples))
        const bloom = hdr && high
        bloomPass.enabled = bloom
        const defines: Record<string, string> = {}
        if (bloom) defines['BLOOM'] = ''
        if (high) defines['MOTION_FX'] = ''
        finalMaterial.defines = defines
        finalMaterial.needsUpdate = true
    }

    // ---- size ----

    let cssWidth = -1
    let cssHeight = -1
    let pixelRatio = -1
    let bufferHeight = REFERENCE_HEIGHT_PX
    const bufferSize = new THREE.Vector2()

    /** Follows the canvas's box and the display's pixel ratio. Cheap enough to ask every frame, and never stale. */
    function syncSize(): void {
        const width = canvas.clientWidth
        const height = canvas.clientHeight
        // Hidden or not laid out yet: keep what we have.
        if (width <= 0 || height <= 0) return
        const ratio = Math.min(window.devicePixelRatio || 1, quality > 0 ? PIXEL_RATIO_MAX : 1)
        if (width === cssWidth && height === cssHeight && ratio === pixelRatio) return
        cssWidth = width
        cssHeight = height
        pixelRatio = ratio

        renderer.setPixelRatio(ratio)
        renderer.setSize(width, height, false)
        renderer.getDrawingBufferSize(bufferSize)
        bufferHeight = bufferSize.y
        composer.setSize(bufferSize.x, bufferSize.y)
        uniforms.uTexel.value.set(1 / bufferSize.x, 1 / bufferSize.y)
        uniforms.uAspect.value = bufferSize.x / bufferSize.y

        camera.aspect = width / height
        camera.updateProjectionMatrix()
        viewCamera.aspect = width / height
        viewCamera.updateProjectionMatrix()
    }

    // ---- what the local actor's state does to the lens ----

    let hurtAt = -Infinity // real seconds (Frame.time): these envelopes must not stretch with hit stop
    let hurtAmount = 0
    let diedAt = -Infinity
    let spawnedAt = -Infinity
    let dead = false
    let frameCount = 0

    function onEvent(e: SimEvent): void {
        if (e.type === 'actorHurt') {
            if (e.actor !== game.localActor) return
            hurtAt = game.frame.time
            hurtAmount = Math.max(HURT_FLOOR, saturate(e.amount / HURT_FULL_DAMAGE))
        } else if (e.type === 'actorDie') {
            if (e.actor !== game.localActor) return
            dead = true
            diedAt = game.frame.time
        } else if (e.type === 'actorSpawn') {
            if (e.actor !== game.localActor) return
            // Only a respawn opens bright: the first frame of a run is not an event for the eye.
            if (dead) spawnedAt = game.frame.time
            dead = false
        }
    }

    function onWorld(): void {
        hurtAt = -Infinity
        diedAt = -Infinity
        spawnedAt = -Infinity
        dead = false
    }

    function settingsChanged(): void {
        const next = game.settings.quality > 0 ? 1 : 0
        if (next === quality) return
        quality = next
        applyQuality()
        // Pixel ratio and buffer sizes follow quality: force the next syncSize through.
        cssWidth = -1
        syncSize()
    }

    function render(): void {
        syncSize()
        renderer.info.reset()

        const time = game.frame.time
        const speed = saturate(game.fxSpeed)
        const stress = saturate(game.fxChroma)
        uniforms.uSpeed.value = speed
        // Authored against a 1080 line frame, so the fringe is the same share of the picture at any resolution.
        const pxScale = bufferHeight / REFERENCE_HEIGHT_PX
        uniforms.uChromaPx.value = (CHROMA_SPEED_PX * speed + CHROMA_STRESS_PX * stress) * pxScale

        const hurt = hurtAmount * (1 - smoothstep(0, HURT_S, time - hurtAt))
        // The world may not exist yet on the very first frames, and the actor not at all in a spectator view.
        const actor = game.world?.actors[game.localActor]
        let low = 0
        if (actor !== undefined && actor.alive) {
            low = saturate((LOW_HEALTH - actor.health) / (LOW_HEALTH - LOW_HEALTH_FULL))
        }
        const pulse = 0.5 + 0.5 * Math.sin(time * LOW_HEALTH_HZ * Math.PI * 2)
        uniforms.uTintAmount.value = Math.max(0.7 * hurt, low * (0.3 + 0.3 * pulse))

        const gone = dead ? smoothstep(0, DEATH_FADE_S, time - diedAt) : 0
        const open = 1 - smoothstep(0, RESPAWN_S, time - spawnedAt)
        uniforms.uExposure.value = EXPOSURE * (1 + (DEATH_EXPOSURE - 1) * gone) * (1 + open)
        uniforms.uSaturation.value =
            SATURATION * (1 - LOW_HEALTH_DESATURATION * low) * (1 + (DEATH_SATURATION - 1) * gone)

        // A counter, not a clock: grain only has to differ from the frame before.
        frameCount = (frameCount + 1) % 1024
        uniforms.uSeed.value = frameCount * 7.31

        composer.render(game.frame.dt)
    }

    applyQuality()
    syncSize()

    return { onEvent, onWorld, settingsChanged, resize: syncSize, render }
}
