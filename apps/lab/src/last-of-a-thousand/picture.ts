import { PerspectiveCamera, Scene, WebGLRenderer } from 'three'

import { ResolutionGovernor } from '@cutaway/core'

import { Garage } from './cars.ts'
import { bend, east, grade, heading, height, north } from './course.ts'
import { festival } from './festival.ts'
import { time } from './paint.ts'
import type { Race } from './race.ts'
import { road } from './road.ts'
import { sky, surface } from './sky.ts'

export class Picture {
    readonly renderer: WebGLRenderer
    private readonly world = new Scene()
    private readonly camera = new PerspectiveCamera(54, 1, 0.92, 950)
    private readonly garage = new Garage(this.world)
    private readonly track: (s: number) => void
    private readonly props: (s: number) => void
    private boost = 0
    private governor = new ResolutionGovernor(1)

    constructor(canvas: HTMLCanvasElement) {
        this.world.name = 'thousand-sundown'
        this.camera.name = 'thousand-chase'
        const shadows = surface(1024, 4096)
        this.props = festival(this.world, shadows)
        this.track = road(this.world, shadows)
        sky(this.world)
        this.renderer = new WebGLRenderer({
            canvas,
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
        })
        this.resize()
    }
    resize(): void {
        const w = innerWidth
        const h = innerHeight
        const scale = Math.min(2, devicePixelRatio, Math.sqrt(1650000 / (w * h)))
        this.governor = new ResolutionGovernor(
            scale,
            1000 / 60,
            Math.min(scale, Math.max(0.5, Math.min(0.76, 630 / w))),
        )
        this.renderer.setSize(Math.round(w * scale), Math.round(h * scale), false)
        this.camera.aspect = w / h
    }

    draw(race: Race, seconds: number, dt: number): void {
        time.value = seconds
        if (race.timeS > 0 && race.timeS < 180 && this.governor.update(dt * 1000)) {
            const ratio = this.governor.ratio
            this.renderer.setSize(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio), false)
        }
        const { camera } = this
        const p = race.player
        const s = p.s
        const a = heading(s)
        const slope = grade(s)
        const speed = (p.speed - 40) / 50
        const shake = race.hit * 0.095 + race.slip * 0.018
        const x = p.x - p.yaw * 1.7 + Math.cos(79 * seconds) * shake
        const y = 2.31 + shake * Math.sin(104 * seconds)
        const back = 6.75 + 0.18 * speed
        this.boost += ((race.timeS > 0 ? race.boost : 0) - this.boost) * Math.min(1, dt * 8)
        camera.position.set(
            east(s) + x * Math.cos(a) - back * Math.sin(a),
            height(s) + y - back * slope,
            north(s) + x * Math.sin(a) + back * Math.cos(a),
        )
        const yaw = a + p.yaw * 0.105 + bend(s) * 7
        const pitch = Math.atan(slope) - 0.113
        camera.rotation.set(pitch, -yaw, bend(s) * 3.1 - p.yaw * 0.057, 'YXZ')
        camera.fov = Math.min(100, Math.max(52 + speed * 5 + this.boost * 5, 62 / camera.aspect))
        camera.updateProjectionMatrix()
        this.track(s)
        this.props(s)
        this.garage.draw(race)
        this.renderer.render(this.world, camera)
    }
}
