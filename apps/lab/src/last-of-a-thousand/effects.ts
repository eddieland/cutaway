import {
    AdditiveBlending,
    BufferAttribute,
    DynamicDrawUsage,
    InstancedBufferAttribute,
    InstancedBufferGeometry,
    NormalBlending,
    ShaderMaterial,
} from 'three'
import type { Scene } from 'three'

import { createRng } from '@cutaway/core'

import { add } from './paint.ts'
import type { Car, Race } from './race.ts'

/** All the little pools of light in one pass, and the smoke in another. */
class Spots {
    private readonly geometry = new InstancedBufferGeometry()
    private readonly center: InstancedBufferAttribute
    private readonly color: InstancedBufferAttribute
    private readonly size: InstancedBufferAttribute
    private count = 0
    constructor(scene: Scene, light: boolean) {
        const capacity = light ? 2200 : 320
        this.center = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage)
        this.color = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage)
        this.size = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage)
        this.geometry.setAttribute(
            'position',
            new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
        )
        this.geometry.setAttribute('center', this.center)
        this.geometry.setAttribute('shade', this.color)
        this.geometry.setAttribute('size', this.size)
        this.geometry.setIndex([0, 1, 2, 0, 2, 3])
        const mesh = add(
            scene,
            light ? 'glow' : 'smoke',
            this.geometry,
            new ShaderMaterial({
                depthWrite: false,
                transparent: true,
                blending: light ? AdditiveBlending : NormalBlending,
                vertexShader: `
                attribute vec3 center;
                attribute vec3 size;
                attribute vec4 shade;
                varying vec2 point;
                varying vec4 vColor;
                void main(){
                    vec3 eye=mat3(viewMatrix)*(center-cameraPosition);
                    vec2 axis=normalize(vec2(size.z,1.));
                    eye.xy+=mat2(axis.y,-axis.x,axis.x,axis.y)*(position.xy*size.xy);
                    gl_Position=projectionMatrix*vec4(eye,1.);
                    point=position.xy;
                    vColor=shade;
                }`,
                fragmentShader: `
                varying vec2 point;
                varying vec4 vColor;
                void main(){
                    float d=max(0.,1.-dot(point,point));
                    gl_FragColor=vec4(vColor.rgb,vColor.a*d*d*d);
                }`,
            }),
        )
        mesh.renderOrder = light ? 12 : 11
    }

    spot(x: number, y: number, z: number, w: number, h: number, color: number, alpha: number, tilt = 0): void {
        const i = this.count++
        this.center.setXYZ(i, x, y, z)
        this.size.setXYZ(i, w, h, tilt)
        this.color.setXYZW(i, (color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, alpha)
    }

    draw(): void {
        this.geometry.instanceCount = this.count
        if (this.count) {
            this.center.needsUpdate = true
            this.size.needsUpdate = true
            this.color.needsUpdate = true
        }
        this.count = 0
    }
}

const wind = createRng(42)
const air = Array.from({ length: 108 }, () => ({
    phase: wind.next(),
    side: wind.chance(0.5) ? -1 : 1,
    spread: wind.next(),
    lift: wind.next(),
}))
const sides = [-1, 1]

export class Effects {
    private readonly glow: Spots
    private readonly smoke: Spots

    constructor(scene: Scene) {
        this.glow = new Spots(scene, true)
        this.smoke = new Spots(scene, false)
    }

    car(car: Car, ds: number, race: Race, x: number, y: number, z: number, yaw: number, slope: number): void {
        const si = Math.sin(yaw)
        const co = Math.cos(yaw)
        const hero = car.id === 0
        const hot = car.braking
        const ly = y + 0.595 - 2.27 * slope
        if (ds < 330 && (hot || ds < 110)) {
            for (const d of sides) {
                const lx = x - 2.28 * si + d * 0.62 * co
                const lz = z + 2.28 * co + d * 0.62 * si
                const scale = (hot ? 1.45 : 1) + Math.max(ds, 0) * 0.006
                this.glow.spot(lx, ly, lz, 0.56 * scale, 0.225 * scale, 0xff1825, hot ? 0.99 : 0.61)
                if (hot) {
                    this.glow.spot(lx, ly, lz, 0.8 * scale, 0.69 * scale, 0xff0d15, 0.53)
                }
                if (hero && race.boost > 0) {
                    this.glow.spot(
                        x - 2.65 * si + d * 0.33 * co,
                        y + 0.28 - 2.65 * slope,
                        z + 2.65 * co + d * 0.33 * si,
                        0.7,
                        0.58,
                        0x2faeff,
                        Math.min(0.93, race.boost * 3),
                    )
                }
            }
        }
        if (!hero) {
            if (ds < 65 && Math.abs(car.yaw) > 0.35) {
                for (let j = 0; j < 5; j++) {
                    const k = (race.timeS * 2 + j * 0.2) % 1
                    this.smoke.spot(
                        x + k * Math.sin(j * 34.1 + car.id) * 2,
                        y + 0.32 + k,
                        z + 2 + k * 4,
                        0.9 + k,
                        1.35 * k + 0.5,
                        0xffebe6,
                        0.54 * (1 - k),
                    )
                }
            }
            return
        }
        const dirt = Math.abs(car.x) > 7.2
        const tire = dirt ? 1 : Math.min(1, race.slip * 1.65)
        const power = Math.max(race.draft * 0.45, race.boost)
        const shine = Math.max(0, Math.cos(yaw * 3 - 1.05))
        this.glow.spot(
            x + co * 0.94 - 1.97 * si,
            y + 1.13 - slope * 2,
            z + 1.97 * co + 0.94 * si,
            0.43,
            0.045,
            0xffcb76,
            0.28 + 0.72 * shine,
        )
        for (let j = 0; j < air.length; j++) {
            const seed = air[j]
            if (!seed) {
                continue
            }
            const { side, phase, spread, lift } = seed
            if (j < 36 && tire > 0.15) {
                const k = (race.timeS * 4 + phase) % 1
                const l = side * (0.84 + spread * k * 1.58)
                const back = 1.94 + k * 4
                const radius = 0.24 + k * 0.72
                this.smoke.spot(
                    x + l * co - back * si,
                    y + 0.13 + lift * k - back * slope,
                    z + l * si + back * co,
                    radius,
                    radius,
                    dirt ? 0xffac56 : 0xffe6e8,
                    0.48 * (1 - k) * tire,
                )
            }
            if (j < 26 && race.hit > 0.1) {
                const k = 1 - race.hit + phase * 0.33
                const l = side * (0.99 + spread * k * 2.1)
                this.glow.spot(
                    x + l * co,
                    y + lift * k * 2,
                    z + l * si + k * 3,
                    0.026,
                    0.26,
                    0xffc352,
                    race.hit,
                    side * 0.8,
                )
            }
            if (power > 0.08) {
                const travel = (phase + race.timeS * 1.95) % 1
                const l = side * (1.38 + spread * 4.2)
                const back = travel * 21 - 17
                this.glow.spot(
                    x + l * co - back * si,
                    y + lift * 1.34 - back * slope,
                    z + l * si + back * co,
                    0.021,
                    0.46 + spread * 0.48,
                    0x62faff,
                    power * 0.76,
                    -l / (2.35 - lift * 1.34),
                )
            }
        }
    }

    draw(): void {
        this.smoke.draw()
        this.glow.draw()
    }
}
