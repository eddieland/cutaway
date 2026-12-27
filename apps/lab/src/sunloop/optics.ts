import { LinearMipmapLinearFilter, OrthographicCamera, PerspectiveCamera, RenderTarget } from 'three'
import type { Scene, Vector3, WebGPURenderer } from 'three/webgpu'

// A local orthographic atlas gives the refracted ray a floor to intersect, including
// objects outside the screen. A wide mirrored view catches the shoreline and sails.
export class Optics {
    readonly reflection = new RenderTarget(1, 1, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
    readonly bed = new RenderTarget(1, 1)
    readonly overhead = new OrthographicCamera(-10, 10, 10, -10, 0.01, 65)
    readonly mirror = new PerspectiveCamera(90, 1.8, 0.016, 410)
    constructor() {
        this.reflection.texture.name = 'sunloop-above'
        this.bed.texture.name = 'sunloop-below'
        this.overhead.name = 'sunloop-down'
        this.overhead.rotation.x = -Math.PI / 2
        this.mirror.name = 'sunloop-mirror'
    }
    resize(low: boolean) {
        this.reflection.setSize(low ? 684 : 1440, low ? 380 : 800)
        this.bed.setSize(low ? 512 : 1280, low ? 512 : 1280)
    }
    render(
        renderer: WebGPURenderer,
        scene: Scene,
        p: Vector3,
        yaw: number,
        mapping: { value: number },
        mirror: boolean,
    ) {
        this.overhead.position.set(p.x, 0.125, p.z)
        this.mirror.position.set(p.x, -Math.max(0.046, p.y), p.z)
        this.mirror.rotation.set(0, -yaw, 0, 'YXZ')
        mapping.value = 1
        renderer.setRenderTarget(this.bed)
        renderer.render(scene, this.overhead)
        mapping.value = 0
        if (mirror) {
            renderer.setRenderTarget(this.reflection)
            renderer.render(scene, this.mirror)
        }
        renderer.setRenderTarget(null)
    }
}
