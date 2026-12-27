import { PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry } from 'three'

import type { Gfx } from '@cutaway/gfx'

import { boat, buoy, coast, kelp, shelf } from './coast.ts'
import { Light } from './light.tsl.ts'
import { tide } from './pace.ts'
import { add, cream, gold, hash, ink, Paint, red } from './paint.ts'
import { ease, wave } from './swim.ts'
import type { Swim } from './swim.ts'

function school() {
    const p = new Paint()
    for (let i = 0; i < 45; i++) {
        const x = hash(i) * 5 - 2.5
        const z = hash(i + 84) * 4 - 2
        const y = hash(i + 124) - 0.5
        const c = i % 4 === 0 ? gold : 0x8ef7dd
        p.rock(c, x, y, z, 0.08, 0.105, 0.26)
        p.tri(c, x, y, z + 0.12, x, y + 0.12, z + 0.37, x, y - 0.12, z + 0.37)
    }
    return p.geometry()
}
function birds() {
    const p = new Paint()
    for (let i = 0; i < 6; i++) {
        const x = i * 2.8 - 7
        const y = hash(i) * 2
        const z = hash(i + 5) * 5
        for (const s of [-1, 1]) {
            p.tri(ink, x, y, z, x + 0.32 * s, y + 0.22, z, x + 0.82 * s, y + 0.14, z)
        }
    }
    return p.geometry()
}
function hoop() {
    const p = new Paint()
    p.ring(gold, 1.18, 0.088)
    for (const s of [-1, 1]) {
        p.ball(red, s * 1.18, 0, 0, 0.16, 0.31, 0.16)
        p.drum(cream, s * 1.18, 0, 0, 0.165, 0.165, 0.12)
    }
    return p.geometry()
}

export class View {
    readonly scene = new Scene()
    readonly camera = new PerspectiveCamera(66, 1, 0.024, 410)
    readonly light = new Light()
    readonly sky = add(this.scene, 'sky', new SphereGeometry(300, 40, 24), this.light.sky)
    readonly water = add(this.scene, 'water', this.grid(), this.light.sea)
    readonly ship = add(this.scene, 'day-boat', boat(), this.light.paint)
    readonly bell = add(this.scene, 'bell', buoy(), this.light.paint)
    readonly ring = add(this.scene, 'gold', hoop(), this.light.paint)
    readonly school = add(this.scene, 'minnows', school(), this.light.paint)
    readonly gulls = add(this.scene, 'gulls', birds(), this.light.paint)
    readonly gfx: Gfx
    reduced = false
    low = false
    constructor(gfx: Gfx) {
        this.gfx = gfx
        this.scene.name = 'sunloop-pippin-bay'
        this.camera.name = 'sunloop-swimmer'
        this.sky.renderOrder = -10
        this.water.renderOrder = 1
        add(this.scene, 'shore', coast(), this.light.paint)
        add(this.scene, 'sand', shelf(), this.light.paint)
        add(this.scene, 'grass', kelp(), this.light.grass)
    }
    grid() {
        const g = new PlaneGeometry(2, 2, 136, 136).rotateX(-Math.PI / 2)
        const p = g.getAttribute('position')
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i)
            const z = p.getZ(i)
            p.setXYZ(i, x * 5 + 140 * x ** 5, 0, z * 5 + 140 * z ** 5)
        }
        return g
    }
    resize(w: number, h: number, ratio: number) {
        this.gfx.resize(w, h, ratio)
        this.camera.aspect = w / h
        this.camera.fov = Math.min(100, Math.max(65, 87 - 30 * (w / h - 0.7)))
        this.camera.updateProjectionMatrix()
    }
    draw(s: Swim, title: boolean) {
        const t = s.time
        const clock = s.clock.timeS
        const cam = this.camera
        const amplitude = this.reduced ? 0 : 1
        const bob = amplitude * (0.026 * Math.cos(2 * clock) + 0.047 * Math.sin(s.stroke * 2) * s.effort)
        cam.position.set(s.x, title ? 1.14 : s.y + bob, s.z)
        cam.rotation.set(title ? 0.04 : s.pitch, -s.yaw, amplitude * 0.019 * Math.cos(s.stroke) * s.effort, 'YXZ')
        this.sky.position.copy(cam.position)
        this.water.position.set(s.x, 0, s.z)
        this.light.time.value = clock
        this.light.below.value = ease(s.surface - cam.position.y, -0.065, 0.065)
        this.light.flow.value = ease(t, tide.slack, tide.slack + 6)
        this.light.hem.value = 23 - (t - tide.hem) * 2.4
        this.light.swell.value = s.swell
        this.ship.position.set(-9, wave(-9, -6, clock), -6)
        this.ship.rotation.set(0.03 * Math.sin(clock), -0.16, 0.04 * Math.cos(clock))
        this.bell.position.set(5, wave(5, -2, clock), -2)
        this.ring.position.set(s.targetX, s.targetY + wave(s.targetX, s.targetZ, clock), s.targetZ)
        this.ring.rotation.y = -s.angle
        this.school.position.set(2 * Math.cos(t * 0.55), -1.28 + Math.sin(t) * 0.12, 4 * Math.sin(t * 0.54))
        this.school.rotation.y = t < tide.minnows ? t * 0.54 : Math.PI
        this.gulls.position.set(
            4 * Math.sin(clock * 0.16) - Math.max(0, t - tide.offWatch) * 2,
            5 + Math.cos(clock * 0.71),
            -14,
        )
        this.gulls.visible = t < tide.offWatch + 24
        this.gfx.renderer.info.reset()
        this.gfx.renderer.render(this.scene, cam)
    }
}
