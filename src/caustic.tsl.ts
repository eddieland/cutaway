import { AdditiveBlending, DoubleSide, LinearFilter, PlaneGeometry, RenderTarget, Scene, Vector2 } from 'three'
import {
    dFdx,
    dFdy,
    length,
    normalize,
    positionGeometry,
    positionWorld,
    refract,
    smoothstep,
    texture,
    uniform,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Camera, WebGPURenderer } from 'three/webgpu'

import type { Light } from './light.tsl.ts'
import { add } from './paint.ts'
import { waves } from './spectrum.tsl.ts'

// Project equal parcels of sunlight through the displaced mesh. The inverse
// area of each footprint gives its brightness. Overlapping folds add energy.
export class Focus {
    readonly tex = new RenderTarget(1, 1, { depthBuffer: false, minFilter: LinearFilter })
    readonly position = uniform(new Vector2())
    readonly texels = uniform(1)
    readonly scene = new Scene()
    readonly fine = new PlaneGeometry(24, 24, 292, 292)
    readonly simple = new PlaneGeometry(24, 24, 116, 116)
    readonly patch
    constructor(light: Light) {
        this.tex.texture.name = 'sunloop-focus'
        this.scene.name = 'sunloop-focal-plane'
        const m = new MeshBasicNodeMaterial({
            transparent: true,
            depthWrite: false,
            depthTest: false,
            side: DoubleSide,
            blending: AdditiveBlending,
        })
        m.forceSinglePass = true
        const start = positionGeometry.xy
        const wave = waves(start.add(this.position), light.time)
        const gradient = wave.slope.mul(light.swell)
        const n = normalize(vec3(gradient.x, 1, gradient.y))
        const lightPath = refract(normalize(vec3(0.41, -0.87, 0.47)), n, 0.751)
        const flat = lightPath.xz.div(lightPath.y.abs().max(0.32))
        const at = start.add(wave.drift.mul(light.swell)).add(flat.mul(wave.height.mul(light.swell).add(3)))
        m.vertexNode = vec4(at.x.div(9), at.y.div(-9), 0, 1)
        const dx = dFdx(start)
        const dy = dFdy(start)
        const flux = dx.x.mul(dy.y).sub(dx.y.mul(dy.x)).abs().mul(this.texels)
        m.fragmentNode = vec4(vec3(flux.mul(0.125)), 1)
        this.patch = add(this.scene, 'sunlight', this.fine, m)
    }
    sample() {
        const q = positionWorld.xz.sub(this.position).add(positionWorld.y.add(3).mul(0.34))
        const glow = texture(this.tex.texture, q.div(18).add(0.5)).r
        return glow.mul(smoothstep(6, 9, length(q)).oneMinus())
    }
    resize(low: boolean) {
        const n = low ? 384 : 1024
        this.tex.setSize(n, n)
        this.texels.value = (n / 18) ** 2
        this.patch.geometry = low ? this.simple : this.fine
    }
    render(renderer: WebGPURenderer, cam: Camera) {
        this.position.value.set(cam.position.x, cam.position.z)
        renderer.setRenderTarget(this.tex)
        renderer.render(this.scene, cam)
        renderer.setRenderTarget(null)
    }
}
