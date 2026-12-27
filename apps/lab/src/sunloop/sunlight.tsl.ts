import { DoubleSide, Matrix4, OrthographicCamera, RenderTarget, Vector3 } from 'three'
import type { Scene } from 'three'
import { floor, fract, mix, positionWorld, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { WebGPURenderer } from 'three/webgpu'

class Cascade {
    readonly camera: OrthographicCamera
    readonly transform = uniform(new Matrix4())
    readonly target = new RenderTarget(1, 1)
    readonly extent: number
    readonly center = new Vector3()
    constructor(name: string, size: number) {
        this.extent = size
        this.camera = new OrthographicCamera(-size, size, size, -size, 0.5, 252)
        this.camera.name = `sunloop-${name}`
        this.target.texture.name = `sunloop-shadow-${name}`
    }
    place(p: Vector3) {
        const scale = (this.extent * 2) / this.target.width
        this.center.set(Math.round(p.x / scale) * scale, 0, Math.round(p.z / scale) * scale)
        const cam = this.camera
        cam.position.set(this.center.x - 51, 81, this.center.z - 60)
        cam.lookAt(this.center)
        cam.updateMatrixWorld()
        this.transform.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    }
    sample() {
        const clip = this.transform.mul(vec4(positionWorld, 1))
        const q = clip.xy.mul(vec2(0.5, -0.5)).add(0.5)
        const offset = vec2(0.000896, 0.000247)
        const depth = level()
        const tap = (u: number, v: number) => {
            const pixel = texture(this.target.texture, q.add(offset.mul(u)).add(vec2(-0.000247, 0.000896).mul(v)))
            const difference = pixel.r.add(pixel.g.div(255)).sub(depth)
            return smoothstep(0.000005 * this.extent, 0.000023 * this.extent, difference)
        }
        const core = tap(0.32, 0.71).add(tap(-0.71, 0.32)).add(tap(-0.32, -0.71)).add(tap(0.71, -0.32))
        const occluded =
            this.extent > 20
                ? core.mul(0.25)
                : core
                      .add(tap(0, 0).mul(2))
                      .add(tap(1.31, 0.23))
                      .add(tap(-1.31, -0.23))
                      .add(tap(0.23, -1.31))
                      .add(tap(-0.23, 1.31))
                      .mul(0.1)
        const fade = smoothstep(0.77, 0.98, clip.x.abs().max(clip.y.abs()))
        return { occluded, fade }
    }
}
// Fixed light-space encoding is independent of clip conventions and supports
// linear filtering of the high and low bytes on both backends.
function level() {
    return positionWorld
        .dot(vec3(-51, 81, -60).normalize())
        .div(382)
        .add(0.5)
        .clamp()
}
export class Sunlight {
    readonly close = new Cascade('near', 5.5)
    readonly far = new Cascade('far', 74)
    readonly caster = new MeshBasicNodeMaterial({ side: DoubleSide })
    readonly on = uniform(0)
    readonly single = uniform(0)
    constructor() {
        const d = level().mul(255)
        this.caster.fragmentNode = vec4(floor(d).div(255), fract(d), 0, 1)
    }
    visibility() {
        const near = this.close.sample()
        const far = this.far.sample()
        return mix(near.occluded, far.occluded, near.fade.max(this.single))
            .mul(far.fade.oneMinus())
            .mul(this.on)
            .oneMinus()
    }
    resize(low: boolean) {
        this.single.value = low ? 1 : 0
        this.close.target.setSize(low ? 1 : 2048, low ? 1 : 2048)
        this.far.target.setSize(low ? 512 : 1536, low ? 512 : 1536)
    }
    render(renderer: WebGPURenderer, scene: Scene, p: Vector3) {
        scene.overrideMaterial = this.caster
        if (!this.single.value) {
            this.close.place(p)
            renderer.setRenderTarget(this.close.target)
            renderer.render(scene, this.close.camera)
        }
        this.far.place(p)
        renderer.setRenderTarget(this.far.target)
        renderer.render(scene, this.far.camera)
        scene.overrideMaterial = null
        renderer.setRenderTarget(null)
    }
}
