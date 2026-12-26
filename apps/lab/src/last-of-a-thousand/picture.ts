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
    private speed = 0
    private look = 0
    private missed = 0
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
            antialias: false,
            alpha: false,
            powerPreference: 'high-performance',
        })
        this.resize()
    }
    resize(): void {
        const w = innerWidth
        const h = innerHeight
        const scale = Math.min(2, devicePixelRatio, Math.sqrt(1450000 / (w * h)))
        this.governor = new ResolutionGovernor(
            scale,
            1000 / 60,
            Math.min(scale, Math.max(0.44, Math.min(0.68, 515 / w))),
        )
        this.renderer.setSize(Math.round(w * scale), Math.round(h * scale), false)
        this.camera.aspect = w / h
        this.missed = 0
    }

    draw(race: Race, seconds: number, dt: number, lead = 0): void {
        time.value = seconds + lead
        this.missed = dt > 0.065 ? this.missed + 1 : 0
        const governor = this.governor
        const overloaded = this.missed >= 3 && governor.ratio > governor.minRatio
        if (overloaded) {
            governor.ratio = governor.minRatio
        }
        if (race.timeS > 0 && race.timeS < 180 && (overloaded || governor.update(dt * 1000))) {
            const ratio = this.governor.ratio
            this.renderer.setSize(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio), false)
        }
        const { camera } = this
        const p = race.player
        const s = p.s + p.speed * lead
        const a = heading(s)
        const slope = grade(s)
        // Use the fractional tick for travel. Filter the lens and look-ahead independently of impacts.
        const blend = race.timeS === 0 ? 1 : 1 - Math.exp(-dt * 9)
        this.speed += ((p.speed - 40) / 50 - this.speed) * blend
        this.boost += (race.boost - this.boost) * blend
        this.look += (p.yaw - this.look) * blend
        const x = p.x + p.side * lead - this.look * 1.4
        const y = 2.31 + race.slip * 0.009 * Math.sin(37 * time.value)
        const back = 6.75 + 0.18 * this.speed
        camera.position.set(
            east(s) + x * Math.cos(a) - back * Math.sin(a),
            height(s) + y - back * slope,
            north(s) + x * Math.sin(a) + back * Math.cos(a),
        )
        const yaw = a + this.look * 0.105 + bend(s) * 7
        const pitch = Math.atan(slope) - 0.113
        camera.rotation.set(pitch, -yaw, bend(s) * 3.1 - this.look * 0.057, 'YXZ')
        camera.fov = Math.min(99, Math.max(52, 62 / camera.aspect)) + this.speed * 5 + this.boost * 4
        camera.updateProjectionMatrix()
        this.track(s)
        this.props(s)
        this.garage.draw(race, lead)
        this.renderer.render(this.world, camera)
    }
}
