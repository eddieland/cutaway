import { HalfFloatType, PlaneGeometry, RenderTarget, Scene } from 'three'
import { length, mix, positionGeometry, screenUV, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Camera, WebGPURenderer } from 'three/webgpu'

import { add } from './paint.ts'

// Retain the energy of the sun and spray until the last pass. Only excess
// light diffuses to neighbouring pixels. The mask and all lettering stay crisp.
export class Film {
    readonly frame = new RenderTarget(1, 1, { type: HalfFloatType, samples: 4 })
    readonly bloom = new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false })
    readonly radius = uniform(1)
    readonly bright = new Scene()
    readonly result = new Scene()
    constructor() {
        this.bright.name = 'sunloop-highlights'
        this.result.name = 'sunloop-print'
        this.frame.texture.name = 'sunloop-exposure'
        this.bloom.texture.name = 'sunloop-glow'
        const plane = new PlaneGeometry(2, 2)
        const select = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false })
        const final = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false })
        add(this.bright, 'threshold', plane, select)
        add(this.result, 'finish', plane, final)
        select.vertexNode = vec4(positionGeometry.xy, 0, 1)
        final.vertexNode = select.vertexNode
        const scene = texture(this.frame.texture, screenUV).rgb
        const pool = smoothstep(1.04, 1.73, scene.r.max(scene.g))
        select.fragmentNode = vec4(scene.min(3.9).mul(pool), 1)
        const at = (x: number, y: number) => texture(this.bloom.texture, screenUV.add(vec2(x, y).mul(this.radius))).rgb
        const spread = at(0, 0).add(at(0.8, 0.42)).add(at(-0.84, -0.38)).add(at(-0.31, 0.89)).add(at(0.33, -0.91))
        const glow = spread.mul(0.055)
        const corner = smoothstep(0.29, 0.72, length(screenUV.sub(0.5))).mul(0.135)
        const light = scene
            .mul(1.067)
            .mul(corner.oneMinus())
            .add(glow.mul(vec3(1, 0.88, 0.61)))
        const shoulder = light.sub(0.68).max(0)
        const grade = light.min(0.68).add(shoulder.div(shoulder.mul(2.66).add(1)))
        final.fragmentNode = vec4(mix(grade, light.min(1), 0.18).mul(vec3(1.024, 1, 0.986)), 1)
    }
    resize(w: number, h: number) {
        this.frame.setSize(w, h)
        this.bloom.setSize(Math.max(1, Math.floor(w / 5)), Math.max(1, Math.floor(h / 5)))
        this.radius.value = 4.1 / Math.min(w, h)
    }
    render(renderer: WebGPURenderer, cam: Camera, scene: Scene) {
        renderer.setRenderTarget(this.frame)
        renderer.render(scene, cam)
        renderer.setRenderTarget(this.bloom)
        renderer.render(this.bright, cam)
        renderer.setRenderTarget(null)
        renderer.render(this.result, cam)
    }
}
