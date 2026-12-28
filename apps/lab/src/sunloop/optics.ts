import { LinearMipmapLinearFilter, OrthographicCamera, PerspectiveCamera, RenderTarget } from 'three'
import type { Scene, Vector3, WebGPURenderer } from 'three/webgpu'

// A local orthographic atlas gives the refracted ray a floor to intersect, including
// objects outside the screen. A wide mirrored view catches the shoreline and sails.
export class Optics {
    readonly reflection = new RenderTarget(1, 1, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
    readonly contact = new RenderTarget(1, 1, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
    readonly shallows = new OrthographicCamera(-6, 6, 6, -6, 0.01, 1.38)
    readonly bed = new RenderTarget(1, 1)
    readonly overhead = new OrthographicCamera(-10, 10, 10, -10, 0.01, 65)
    readonly mirror = new PerspectiveCamera(90, 1.8, 0.016, 410)
    constructor() {
        this.reflection.texture.name = 'sunloop-above'
        this.contact.texture.name = 'sunloop-contact'
        this.shallows.name = 'sunloop-waterline'
        this.shallows.rotation.x = -Math.PI / 2
        this.shallows.layers.set(2)
        this.overhead.layers.set(1)
        this.bed.texture.name = 'sunloop-below'
        this.overhead.name = 'sunloop-down'
        this.overhead.rotation.x = -Math.PI / 2
        this.mirror.name = 'sunloop-mirror'
    }
    resize(low: boolean) {
        this.reflection.setSize(low ? 684 : 1440, low ? 380 : 800)
        this.contact.setSize(low ? 288 : 768, low ? 288 : 768)
        this.bed.setSize(low ? 512 : 1280, low ? 512 : 1280)
    }
    refract(renderer: WebGPURenderer, scene: Scene, p: Vector3, mapping: { value: number }) {
        this.overhead.position.set(p.x, 0.125, p.z)
        mapping.value = 1
        renderer.setRenderTarget(this.bed)
        renderer.render(scene, this.overhead)
        mapping.value = 0
        // Filter a silhouette against transparent black. Its coverage can now
        // soften without inventing intermediate depths between paint and sand.
        if (p.y > -0.75) {
            const alpha = renderer.getClearAlpha()
            this.shallows.position.set(p.x, 0.024, p.z)
            renderer.setClearAlpha(0)
            renderer.setRenderTarget(this.contact)
            renderer.render(scene, this.shallows)
            renderer.setClearAlpha(alpha)
        }
        renderer.setRenderTarget(null)
    }
    reflect(renderer: WebGPURenderer, scene: Scene, p: Vector3, yaw: number) {
        this.mirror.position.set(p.x, -Math.max(0.046, p.y), p.z)
        this.mirror.rotation.set(0, -yaw, 0, 'YXZ')
        renderer.setRenderTarget(this.reflection)
        renderer.render(scene, this.mirror)
        renderer.setRenderTarget(null)
    }
}
