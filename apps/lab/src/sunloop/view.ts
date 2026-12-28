import { Vector3, PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry } from 'three'
import type { BufferGeometry } from 'three'

import type { Gfx } from '@cutaway/gfx'

import { ease, wave, tau } from './bay.ts'
import { buoy, coast, kelp, shelf } from './coast.ts'
import { cap, lights } from './deep.ts'
import { Film } from './film.tsl.ts'
import { posts, pier, pen, kite, reel } from './floats.ts'
import { face } from './grip.ts'
import { hatch, cove } from './hatch.ts'
import { ridges, cape } from './hills.ts'
import { impression } from './holiday.ts'
import { Lens, snow } from './lens.tsl.ts'
import { Light } from './light.tsl.ts'
import { actions, strain, course, tide, reprieve, finalRun } from './pace.ts'
import { add, cream, gold, hash, ink, Paint, red } from './paint.ts'
import { Pleater } from './pleater.tsl.ts'
import { boat, launch, sails } from './rig.ts'
import { school } from './shoal.ts'
import { skin } from './skin.tsl.ts'
import { lace, droplets, sheet, spray } from './spray.tsl.ts'
import { strand, washing } from './strand.ts'
import { arm, nails, band, nick, reach } from './stroke.ts'
import type { Swim } from './swim.ts'

function birds(group: number) {
    const p = new Paint()
    for (let i = 0; i < 2; i++) {
        const x = i * 2.8 - 1.4
        const y = hash(i + 4 * group) * 1.45
        const z = hash(i + group * 9 + 5) * 5
        p.ball(cream, x, y, z, 0.096, 0.11, 0.32)
        p.ball(cream, x, y + 0.07, z + 0.27, 0.081)
        p.rod(gold, x, y + 0.05, z + 0.31, x, y + 0.055, z + 0.46, 0.023)
        for (const s of [-1, 1]) {
            const flap = 0.15 + 0.4 * Math.sin(23 * group + i * 8)
            for (let j = 0; j <= 12; j++) {
                const u = j / 12
                const h = y + Math.sin(3.6 * u) * 0.143 + flap * u
                const c = j > 9 ? ink : 0xcecfca
                const k = p.positions.length / 3
                const width = 0.16 * (1 - u * u)
                p.vertex(x + s * 0.89 * u, h, z + width, c)
                p.vertex(x + s * 0.89 * u, h - 0.083 * (1 - u), z - width, c)
                if (j > 0) {
                    p.indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
                }
            }
        }
    }
    return p.geometry()
}
function wake() {
    const p = new Paint()
    for (let i = 0; i < 72; i++) {
        const u = hash(i)
        const x = 3 + u * 7
        const z = (i % 2 === 0 ? 1 : -1) * (0.33 + u * 2 + hash(i + 92) * 0.46)
        p.tri(cream, x, 0, z, x + 0.6, 0, z + 0.1, x + 0.86, 0, z + 0.19)
    }
    return p.geometry()
}
function rope() {
    const p = new Paint()
    p.rod(0x674436, 0, 0, 0, 0, -1, 0, 0.035)
    return p.geometry()
}
function wristRing() {
    const p = new Paint()
    p.ring(gold, 0.058, 0.008)
    for (const sign of [-1, 1]) {
        p.ball(red, sign * 0.058, 0, 0, 0.009, 0.014, 0.009)
    }
    return p.geometry()
}
function tow() {
    const p = new Paint()
    p.rod(cream, 2.9, 0.52, 0, 5.6, 0, 1, 0.035)
    p.rod(red, 2.91, 0.52, 0, 5.6, 0, 0.93, 0.023)
    return p.geometry()
}
function hoop() {
    const p = new Paint()
    // The vinyl skin swells ever so slightly between the welded sections.
    for (let i = 0; i <= 208; i++) {
        const u = (tau * i) / 208
        const a = Math.cos(u)
        const b = Math.sin(u)
        const rib = (i + 13) % 26 === 0
        for (let j = 0; j < 36; j++) {
            const v = (tau * j) / 36
            const size = rib ? 0.087 : 0.096
            const r = 1.18 + size * Math.cos(v)
            const edge = 0.5 + 0.5 * Math.sin(v)
            const k = p.positions.length / 3
            const m = k + (j === 35 ? -35 : 1)
            const tone = j === 9 ? 0xffd670 : rib ? 0xe88412 : 0xffad0b
            p.vertex(r * a, r * b, Math.sin(v) * size, tone, 0.978 + edge * 0.075)
            if (i > 0) {
                p.indices.push(k - 36, k, m, m, m - 36, k - 36)
            }
        }
    }
    for (const s of [-1, 1]) {
        const x = 1.18 * s
        p.drum(0xffeab7, x, 0, 0, 0.142, 0.142, 0.426)
        for (const up of [-1, 1]) {
            p.drum(0xb44b1b, x, up * 0.2, 0, 0.149, 0.15, 0.034)
            p.drum(cream, x, up * 0.232, 0, 0.148, 0.148, 0.04)
            p.drum(gold, x, up * 0.267, 0, 0.114, 0.114, 0.036)
        }
        p.drum(red, x, 0, 0, 0.145, 0.145, 0.226)
        p.ball(gold, x, 0, 0.144, 0.035, 0.035, 0.008)
    }
    return p.geometry()
}
// Build the lighter meshes on first use. Switching quality keeps every bream,
// beach chair and mooring in place and needs no changes to the swim.
function levels(build: (simple: boolean) => BufferGeometry) {
    const full = build(false)
    let coarse: BufferGeometry | undefined
    return (simple: boolean) => (simple ? (coarse ??= build(true)) : full)
}
export class View {
    readonly scene = new Scene()
    readonly camera = new PerspectiveCamera(66, 1, 0.024, 410)
    readonly film = new Film()
    readonly light = new Light()
    readonly cove = hatch(this.scene, this.light.paint, this.light.patina, this.light.glimmer)
    readonly left = add(this.camera, 'port', arm, skin(this.light, -1))
    readonly right = add(this.camera, 'starboard', arm, skin(this.light, 1))
    readonly tear = add(this.right, 'crease', nick(), this.light.hands)
    readonly lens = new Lens(this.light)
    readonly dust = add(this.scene, 'plankton', snow(1600), this.lens.dust)
    readonly beads = add(this.scene, 'beads', snow(104), this.lens.spray)
    readonly drops = add(this.scene, 'lens', new PlaneGeometry(2, 2), this.lens.glass)
    readonly sky = add(this.scene, 'sky', new SphereGeometry(300, 40, 24), this.light.sky)
    readonly fine = this.grid(272)
    readonly coarse = this.grid(116)
    readonly water = add(this.scene, 'water', this.fine, this.light.sea)
    readonly wake = add(this.scene, 'wake', wake(), this.light.paint)
    readonly pen = add(this.scene, 'swim-pen', pen(), this.light.paint)
    readonly kite = add(this.scene, 'kite', kite(), this.light.linen)
    readonly reel = add(this.scene, 'reel', reel(), this.light.paint)
    readonly line = add(this.scene, 'silk', rope(), this.light.paint)
    readonly spots = add(this.scene, 'lanterns', lights(), this.light.paint)
    readonly pier = add(this.scene, 'pier', pier(), this.light.hull)
    readonly ship = add(this.scene, 'day-boat', boat(), this.light.hull)
    readonly bell = add(this.scene, 'bell', buoy(), this.light.paint)
    readonly ring = add(this.scene, 'gold', hoop(), this.light.vinyl)
    readonly bracelet = add(this.left, 'saved-ring', wristRing(), this.light.paint)
    readonly trailing = add(this.scene, 'tow', tow(), this.light.paint)
    readonly loose = add(this.scene, 'loose', this.ring.geometry, this.light.vinyl)
    readonly bream = levels(school)
    readonly pilings = levels(posts)
    readonly sandbar = levels(strand)
    readonly beach = add(this.scene, 'tide-line', this.sandbar(false), this.light.dune)
    readonly school = add(this.scene, 'minnows', this.bream(false), this.light.fish)
    readonly gulls = [0, 1, 2].map((i) => add(this.scene, `gulls-${i}`, birds(i), this.light.paint))
    readonly animal = new Pleater(this.light)
    readonly skyline = add(this.scene, 'headlands', ridges(), this.light.paint)
    readonly reef = add(this.scene, 'breakwater', cove(), this.light.coast)
    readonly dock = add(this.scene, 'posts', this.pilings(false), this.light.hull)
    readonly bank = coast()
    readonly backshore = [
        add(this.scene, 'light-station', cape(), this.light.paint),
        add(this.scene, 'shore', this.bank.geometry, this.light.coast),
        this.beach,
        add(this.scene, 'line-drying', washing(), this.light.linen),
    ]
    readonly floor = add(this.scene, 'sand', shelf(), this.light.sand)
    readonly grass = add(this.scene, 'grass', kelp(), this.light.grass)
    readonly folds = new PlaneGeometry(1, 1, 14 * 24, 82)
    readonly deep = add(this.scene, 'pleats', this.animal.geometry, this.animal.material)
    readonly sinking = add(this.scene, 'escaped-air', snow(128), this.lens.trail)
    readonly bubbles = add(this.scene, 'bubbles', snow(144), this.lens.trail)
    readonly spill = add(this.scene, 'spill', snow(1560), this.lens.sand)
    readonly cap = add(this.scene, 'swim-cap', cap(), this.light.paint)
    readonly echo = add(this.scene, 'reply', hoop(), this.light.vinyl)
    readonly cable = add(this.scene, 'line', rope(), this.light.paint)
    readonly palm = new Vector3()
    readonly handprint = impression()
    readonly prints = [
        ['boat', this.ship, 1.34, 0.505, 1.095, 0],
        ['pier', this.pier, -0.14, 0.505, -0.825, Math.PI],
        ['pen', this.pen, 0.44, 0.17, -2, 0],
        ['bell', this.bell, 0, 0.39, 0.53, 0],
        ['kite', this.reel, 0, -0.016, -0.435, Math.PI],
    ] as const
    readonly stains = this.prints.map(([name, parent, x, y, z, turn]) => {
        const stain = add(parent, `print-${name}`, this.handprint, this.light.paint)
        stain.position.set(x, y, z)
        stain.rotation.y = turn
        return { name, parent, stain }
    })
    readonly gfx: Gfx
    reduced = false
    low = false
    constructor(gfx: Gfx) {
        this.gfx = gfx
        this.scene.name = 'sunloop-pippin-bay'
        this.camera.name = 'sunloop-swimmer'
        this.scene.add(this.camera)
        add(this.ship, 'hull', launch, this.light.hull)
        add(this.ship, 'linen', sails, this.light.linen)
        this.sky.renderOrder = -10
        this.water.renderOrder = 1
        this.right.scale.x = -1
        const sleeves = lace()
        const drops = droplets()
        for (const side of [-1, 1]) {
            const hand = side < 0 ? this.left : this.right
            add(hand, `foam-${side}`, sleeves, sheet(this.light, side)).renderOrder = 3
            add(hand, `spray-${side}`, drops, spray(this.light, side)).renderOrder = 3
        }
        this.beads.renderOrder = 4
        add(this.left, 'nails-left', nails, this.left.material).renderOrder = 2
        add(this.right, 'nails-right', nails, this.right.material).renderOrder = 2
        add(this.left, 'band', band(), this.light.hands).renderOrder = 2
        this.tear.renderOrder = 2
        this.left.renderOrder = 2
        this.right.renderOrder = 2
        this.dust.renderOrder = 2
        this.drops.renderOrder = 3
        this.reef.position.set(-14, 0, 12)
        this.dock.position.set(-14, 0, 12)
        // Split only the overhead view. Each mesh still goes into one atlas.
        this.scene.traverse((node) => node.layers.enable(1))
        for (const hull of [this.ship, this.bell, this.pier, this.pen, this.reel, this.dock, this.cove.line]) {
            hull.traverse((node) => {
                node.layers.disable(1)
                node.layers.enable(2)
            })
        }
        this.cove.flare.layers.set(3)
        this.camera.layers.enable(3)
    }
    grid(segments: number) {
        const g = new PlaneGeometry(2, 2, segments, segments).rotateX(-Math.PI / 2)
        const p = g.getAttribute('position')
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i)
            const z = p.getZ(i)
            p.setXYZ(i, x * 5 + 140 * x ** 5, 0, z * 5 + 140 * z ** 5)
        }
        return g
    }
    resize(w: number, h: number, ratio: number) {
        this.deep.geometry = this.low ? this.folds : this.animal.geometry
        this.dock.geometry = this.pilings(this.low)
        this.beach.geometry = this.sandbar(this.low)
        this.school.geometry = this.bream(this.low)
        this.bank.geometry.setDrawRange(0, this.low ? this.bank.simple : Infinity)
        this.light.optics.resize(this.low)
        this.light.sunlight.resize(this.low)
        this.light.focus.resize(this.low)
        this.gfx.resize(w, h, ratio)
        this.film.resize(this.low ? 1 : this.gfx.canvas.width, this.low ? 1 : this.gfx.canvas.height)
        this.camera.aspect = w / h
        this.camera.fov = Math.min(105, Math.max(65, 87 - 30 * (w / h - 0.7) + 10 * (1 - ease(w / h, 0.45, 0.72))))
        this.camera.updateProjectionMatrix()
    }
    hitsWheel(x: number, y: number, radius = 0.97) {
        const p = this.camera.position
        const v = this.cove.ray.set(x, y, 0.5).unproject(this.camera).sub(p)
        if (v.x >= 0) {
            return false
        }
        const k = (face.x + face.hub - p.x) / v.x
        return Math.hypot(p.y + v.y * k - face.y, p.z + v.z * k - face.z) < radius
    }
    draw(s: Swim, title: boolean) {
        const t = s.time
        const clock = s.clock.timeS
        const cam = this.camera
        const amplitude = this.reduced ? 0 : 1
        const wreck =
            s.choice === 'boat'
                ? ease(t, finalRun.release, finalRun.framing) *
                  (1 - ease(t, tide.gather + finalRun.lookUpS, tide.below + 2))
                : 0
        this.cove.update(s)
        const bob =
            amplitude * (1 - s.hand.grip) * (0.026 * Math.cos(2 * clock) + 0.047 * Math.sin(s.stroke * 2) * s.effort)
        const rung =
            s.attached === 'pier' ? ease(clock - s.arrived, 0.66, 2.3) * (1 - ease(t, tide.gather, tide.below)) : 0
        // Keep the eye over the coaming as the deck rolls under the swimmer.
        const rail = s.aboard
            ? (1 - s.boarding) * ease(clock - s.arrived, 0, 0.85) * (1 - ease(t, tide.gather, tide.below))
            : 0
        cam.position.set(s.x, title ? 1.14 : s.y + bob + 0.436 * rung, s.z + 0.237 * rail - 0.124 * rung)
        cam.rotation.set(
            title
                ? cam.aspect > 1
                    ? 0.158
                    : 0.064
                : s.pitch + amplitude * 0.046 * s.hand.recoil + 0.146 * wreck * ease(cam.aspect, 0.78, 1.32),
            -s.yaw,
            amplitude * (0.033 * s.hand.recoil + 0.019 * Math.cos(s.stroke) * s.effort),
            'YXZ',
        )
        const climbing = s.aboard && s.hand.hurt && clock - s.arrived < strain.boardS
        this.left.visible = !title && (!s.aboard || climbing) && !s.finished
        this.tear.visible = s.hand.hurt
        const climbingPier = rung * ease(-Math.cos(s.yaw), 0.82, 0.98) * (1 - ease(Math.abs(s.pitch + 0.53), 0.1, 0.4))
        this.light.squeeze.value = s.hand.grip + climbingPier
        const age = clock - s.arrived
        this.light.brace.value = climbing ? ease(age, 0.58, 1.35) * (1 - ease(age, strain.printS, 2.44)) : 0
        this.light.cycle.value = s.stroke
        this.light.swimming.value = s.effort * (1 - s.hand.grip) * (1 - ease(Math.abs(s.pitch), 0.32, 0.92))
        this.right.visible = this.left.visible

        this.sky.position.copy(cam.position)
        this.water.geometry = this.low ? this.coarse : this.fine
        this.water.position.set(s.x, 0, s.z)
        this.light.time.value = clock
        this.light.below.value = ease(s.surface - cam.position.y, -0.065, 0.065)
        this.dust.visible = this.light.below.value > 0.01
        this.dust.geometry.setDrawRange(0, this.low ? 3000 : 9600)
        this.lens.drift.value = -clock * 0.087 - s.offset - 1.3 * Math.sin(t * 0.16)
        this.lens.beads.value = clock >= s.gasp ? 1 - ease(clock - s.gasp, 0.4, 4.4) : 0
        this.lens.crossing.value = ease(cam.position.y - s.surface, -0.25, 0.23)
        this.drops.visible = !this.reduced && (this.lens.beads.value > 0 || Math.abs(cam.position.y - s.surface) < 0.25)
        this.beads.visible = this.drops.visible && this.lens.beads.value > 0
        this.light.flow.value = ease(t, tide.slack, tide.slack + 6)
        this.light.lift.value = s.lift
        this.light.hem.value = t < tide.back ? 11 - (t - tide.hem) * 1.32 : -22 + (t - tide.back) * 1.87
        const fit = 0.78 * Math.tan((cam.fov * Math.PI) / 360) * Math.min(cam.aspect, 1)
        this.light.windowRadius.value = 1.13 + (fit - 1.13) * ease(s.pitch, 0.52, 1.38)
        this.light.iris.value = s.isLast('float') ? ease(t, tide.gather, tide.dark) : 0
        this.light.hollow.value = s.inPen ? ease(clock - s.arrived, 11, 18) : 0
        this.light.swell.value = s.swell
        this.light.sounding.value = Math.min(9, -s.floor(s.x, s.z))
        this.light.shadow.value = t < tide.shade ? 100 : s.shadeZ
        this.light.width.value = course.shadeWidthM / 2
        // The painted distance stays beyond the headlands, even in the outflow.
        this.skyline.position.z = -s.offset
        this.skyline.position.y = -48 * ease(s.offset, 15, 81)
        this.light.gulf.value = ease(t, tide.open, tide.measure)
        this.light.close.value = ease(t, tide.dark - finalRun.dimS, tide.dark)
        this.light.boat.value.set(s.shipX, s.shipY, s.shipZ)
        this.ship.position.set(s.shipX, s.shipY + s.swell * wave(s.shipX, s.shipZ, clock), s.shipZ)
        const heel = s.choice === 'boat' ? ease(t, finalRun.release, tide.below) : 0
        this.ship.rotation.set(0.03 * Math.sin(clock) + heel * 1.3, -0.16, 0.04 * Math.cos(clock) - heel * 0.82)
        if (climbing) {
            // Follow the rail itself in the swell, including the heel of the hull.
            this.ship.localToWorld(this.palm.set(1.34, 0.505, 1.095))
            cam.worldToLocal(this.palm)
        }
        if (climbingPier) {
            cam.worldToLocal(this.palm.set(s.pierX + 0.337, s.pierY + 0.91, s.pierZ - 0.75))
        }
        reach(this.left, cam, s, -1, amplitude, this.palm, climbingPier)
        if (climbingPier) {
            cam.worldToLocal(this.palm.set(s.pierX - 0.337, s.pierY + 0.91, s.pierZ - 0.75))
        }
        reach(this.right, cam, s, 1, amplitude, this.palm, climbingPier)
        this.wake.visible = (t >= tide.stern && t < tide.undertow) || s.aboard
        this.wake.position.set(s.shipX + (clock % 1), s.shipY + 0.052, s.shipZ)
        const clear = s.choice === 'pen' ? 0 : ease(t, tide.gather + 8, tide.below)
        this.pen.position.set(s.penX + 18 * clear, s.penY + s.swell * wave(s.penX, s.penZ, clock), s.penZ)
        this.pen.rotation.y = 0.2 * Math.sin(clock * 0.21) + s.sink * 0.9
        this.reel.position.set(s.kiteX, s.kiteY + s.swell * wave(s.kiteX, s.kiteZ, clock), s.kiteZ)
        const paid = ease(clock - s.began.kite, 0, reprieve.kite)
        this.kite.position.set(
            s.kiteX + Math.sin(clock) * 1.4 + 6.64,
            8.08 + paid * 5 + Math.cos(clock * 0.7),
            s.kiteZ + 4 + 8 * paid,
        )
        if (s.isLast('kite')) {
            const pull = ease(t, finalRun.release, finalRun.framing)
            // The reel falls to port. Keep the paper and its tail clear of the sail behind them.
            this.kite.position.x += (s.x - 1.08 + 0.68 * Math.sin(t * 0.33) - this.kite.position.x) * pull
            this.kite.position.z += (s.z - 5.8 - this.kite.position.z) * pull
            this.kite.position.y += (s.y + 6.8 - 10 * s.sink - this.kite.position.y) * pull
        }
        this.kite.rotation.z = Math.sin(clock * 0.63) * 0.33
        this.line.position.copy(this.kite.position)
        const lengthM = this.line.position.distanceTo(this.reel.position)
        this.line.scale.set(0.39, lengthM, 0.39)
        this.line.lookAt(this.reel.position)
        this.line.rotateX(-Math.PI / 2)
        this.spots.visible = s.probing
        const sweep = ease(clock - s.arrived, reprieve.dive - 3, reprieve.dive + 5)
        this.spots.position.set(s.x - 10 + 10 * sweep, s.y - 3 + 4 * sweep, s.z + (clock % 1.08))
        this.spots.rotation.z = sweep * 0.48 + 1.9 * s.sink
        this.pier.position.set(s.pierX, s.pierY, s.pierZ)
        const turn = s.isLast('pier') ? ease(t, finalRun.release, tide.below) : 0
        this.pier.rotation.set(-turn * 0.42, turn * 0.61, -turn * 1.29)
        this.bell.position.set(s.bellX, s.bellY + s.swell * wave(s.bellX, s.bellZ, clock), s.bellZ)
        this.cable.position.copy(this.bell.position)
        this.cable.scale.y = 6 + 5 * ease(t, tide.anchor, tide.anchor + 7)
        this.cable.rotation.z = -s.lineAngle
        const toll = clock - s.arrived
        this.echo.visible = s.attached === 'bell' && toll < actions.replyS + 1
        const length = (1 - ease(toll, 1, actions.replyS)) * this.cable.scale.y
        this.echo.position.set(
            s.bellX + length * Math.sin(this.cable.rotation.z),
            s.bellY - length * Math.cos(this.cable.rotation.z),
            s.bellZ,
        )
        this.echo.scale.setScalar(0.14 + 1.5 * ease(toll, actions.replyS, actions.replyS + 1))
        this.echo.rotation.x = Math.PI / 2
        this.bell.rotation.z = s.isLast('bell')
            ? -s.sink * 0.73
            : s.attached === 'bell'
              ? Math.sin(toll * 7) * 0.28 * (Math.exp(-toll) + 0.71 * Math.exp(-Math.abs(toll - actions.replyS)))
              : 0
        this.ring.visible = s.showRing
        this.ring.rotation.x = s.leg === 10 || (s.leg === 6 && !s.pair) ? Math.PI / 2 : 0
        this.ring.scale.setScalar(s.leg >= 5 && s.leg <= 7 && !s.pair ? 0.49 : s.leg === 10 ? 1.7 : 1)
        this.floor.visible = s.offset < 76
        this.grass.visible = s.offset < 48
        this.grass.geometry.setDrawRange(0, this.low ? 59328 : Infinity)
        this.deep.visible = t >= tide.measure
        this.deep.position.set(0, -2, -course.sweepM - 24)
        this.animal.update(s)
        this.bubbles.visible = (t >= tide.backwash && t < tide.lull) || s.inPen
        this.bubbles.position.set(s.startX + Math.min(7, (t - tide.backwash) * 0.58), 0, s.startZ - 5)
        if (s.inPen) {
            this.bubbles.position.set(s.penX, s.penY - 0.25, s.penZ - 1.4)
        }
        this.bubbles.renderOrder = 2
        this.sinking.renderOrder = 2
        this.sinking.visible = t > finalRun.release && s.shipY < -0.52 && s.depth > 0.42 && s.depth < 21
        this.sinking.position.set(s.shipX - 1.11, s.shipY + 5.49, s.shipZ)
        this.sinking.scale.set(0.74, 0.93, 0.84)
        this.bracelet.visible = s.holding && !s.trip && !s.attached
        this.bracelet.position.z = -0.041
        this.bracelet.rotation.y = Math.sin(clock * 3.5) * 0.09
        this.trailing.visible = s.leg === 12
        this.trailing.position.copy(this.ship.position)
        this.loose.visible = s.leg === 13
        this.loose.position.set(s.bellX - 3 - 2 * Math.sin(t), 0, s.bellZ - (((t - tide.undertow) * 1.45) % 17))
        this.loose.rotation.set(1.2 + 0.3 * Math.cos(clock), 0.25, clock * 0.33)
        this.loose.scale.setScalar(0.78)
        if (s.pair && s.showRing) {
            const bottom = s.leg === 6
            this.loose.visible = true
            this.loose.position.set(s.pairX, bottom ? s.floor(s.pairX, s.pairZ) + 0.44 : -2.14, s.pairZ)
            this.loose.rotation.set(bottom ? Math.PI / 2 : 0, bottom ? 0 : -s.angle, 0)
            this.loose.scale.setScalar(bottom ? 0.46 : 0.89)
        }
        if (s.leg === 12 && s.done && !s.trip && !s.attached) {
            this.ring.visible = true
        }
        this.spill.visible = t >= tide.lip && t < tide.open
        this.spill.position.set(s.startX, -6.1, -19.5)
        this.cap.visible = t >= tide.lip && t < tide.dark
        const plunge = ease(t, tide.measure, tide.measure + course.foldS)
        const sample = ease(t, finalRun.pull, tide.measure + 2)
        const drift = ease(t, tide.lip, tide.open)
        const lost = ease(t, tide.gather, tide.dark)
        this.cap.position.set(
            s.startX * (1 - drift) + 0.73 * Math.sin(clock * 0.63),
            0.023 + s.swell * 0.048 * Math.cos(clock * 1.7) - lost * lost * 43,
            -21 - s.offset + drift * 4 + lost * lost * 4 - 21 * lost,
        )
        // Let the cap turn and dive through the field of view before its
        // color is gone. The folds travel much farther in the same beat.
        if (sample > 0) {
            const sink = sample * (1 - ease(t, tide.measure + course.foldS, finalRun.release))
            this.cap.position.x += (s.x - 1.82 + plunge * 3.72 - this.cap.position.x) * sink
            this.cap.position.z += (s.z + 2.05 - 3.61 * plunge - this.cap.position.z) * sink
            this.cap.position.y -= sink * (0.25 + 9.32 * Math.sqrt(plunge) + 6.32 * plunge ** 2)
        }
        this.cap.rotation.x = plunge * 2.77
        this.cap.rotation.z = 0.21 * Math.cos(clock * 2.1) + 4 * lost
        this.ring.position.set(s.targetX, s.targetY + wave(s.targetX, s.targetZ, clock), s.targetZ)
        this.light.loop.value.set(s.targetX, s.showRing && this.ring.rotation.x === 0 ? 1 : 0, s.targetZ)
        this.light.course.value = s.angle
        this.ring.rotation.y = this.ring.rotation.x === 0 ? -s.angle : 0
        this.school.position.set(
            2 * Math.cos(t * 0.55) - 1.48,
            -1.61 + Math.sin(t) * 0.19,
            1.11 + 2.4 * Math.sin(t * 0.54),
        )
        this.school.rotation.y = t < tide.minnows ? t * 0.54 : Math.PI
        if (s.leg === 1) {
            this.school.position.copy(this.ring.position)
            this.school.position.z += 0.77 * Math.sin(clock * 2.3)
        }
        this.school.visible = t < tide.offWatch || s.attached === 'pen'
        if (s.attached === 'pen') {
            this.school.position.set(s.penX + 4, -0.8 + Math.cos(clock) * 0.4, s.penZ)
        }
        for (let i = 0; i < this.gulls.length; i++) {
            const pair = this.gulls[i]
            if (!pair) {
                continue
            }
            const peeling = Math.max(0, t - tide.offWatch - i * course.pairS)
            pair.position.set(
                i * 6 - 5 + 3 * Math.sin(clock * 0.17) - peeling * 3.8,
                5 + Math.cos(clock * 0.71 + i) + peeling * 0.42,
                -14 - i + peeling,
            )
            pair.rotation.z = 0.12 * Math.sin(clock * 1.3 + i) - 0.6 * ease(peeling, 0, 3)
            pair.rotation.y = ease(peeling, 0, 5)
            pair.visible = peeling < 21
        }
        // At arm's length from the wheel, the sky and the distant buoys are behind the swimmer.
        const bent = s.hand.straining || s.hand.facing(s)
        this.kite.visible = !bent
        this.reel.visible = !bent
        this.line.visible = !bent
        if (bent) {
            this.ring.visible = false
            this.loose.visible = false
            this.school.visible = false
            this.bracelet.visible = false
        }
        for (const mark of this.stains) {
            mark.stain.visible = s.hand.prints.has(mark.name) && mark.parent.position.distanceTo(cam.position) < 9
        }
        // At sea these objects sit far beyond the band of visibility. Omit
        // them from the shadow and reflection passes as well as the eye view.
        const out = s.offset > 80 && this.light.below.value === 1
        const distant = out || s.depth > 9
        for (const item of this.backshore) {
            item.visible = !distant
        }
        this.reef.visible = !distant
        this.dock.visible = !distant
        this.skyline.visible = !distant
        this.gfx.renderer.info.reset()
        this.light.sunlight.on.value = 1 - ease(s.depth, 10, 16)
        if (this.light.sunlight.on.value > 0) {
            this.light.bearing.value = s.yaw
            const drops = this.drops.visible
            const beads = this.beads.visible
            this.beads.visible = false
            const dust = this.dust.visible
            this.water.visible = false
            this.drops.visible = false
            this.dust.visible = false
            this.camera.visible = false
            this.skyline.visible = false
            this.sky.visible = false
            this.light.focus.render(this.gfx.renderer, cam)
            this.light.sunlight.render(this.gfx.renderer, this.scene, cam.position)
            // Most of the coast cannot intersect a 20 m square of water.
            const isolated = Math.abs(s.x) < 13 && s.z > -18 && s.z < 10
            if (isolated || s.offset > 78) {
                for (const item of this.backshore) {
                    item.visible = false
                }
                this.dock.visible = false
                this.reef.visible = false
            }
            this.light.optics.refract(this.gfx.renderer, this.scene, cam.position, this.light.mapping)
            this.sky.visible = true
            this.skyline.visible = !distant
            for (const item of this.backshore) {
                item.visible = !distant
            }
            this.dock.visible = !distant
            this.reef.visible = !distant
            if (this.light.below.value < 1) {
                const bed = this.floor.visible
                const plants = this.grass.visible
                const fish = this.school.visible
                this.floor.visible = false
                this.grass.visible = false
                this.school.visible = false
                this.light.mirroring.value = 1
                this.light.optics.reflect(this.gfx.renderer, this.scene, cam.position, s.yaw)
                this.light.mirroring.value = 0
                this.floor.visible = bed
                this.grass.visible = plants
                this.school.visible = fish
            }
            this.camera.visible = true
            this.water.visible = true
            this.beads.visible = beads
            this.drops.visible = drops
            this.dust.visible = dust
        }
        if (this.low) {
            this.gfx.renderer.render(this.scene, cam)
        } else {
            this.film.render(this.gfx.renderer, cam, this.scene)
        }
    }
}
