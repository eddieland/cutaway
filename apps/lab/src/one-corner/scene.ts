/** One corner, printed: the road, the land around it, what stands on it, the cars and the lines drawn after a drive. */
import {
    BufferAttribute,
    BufferGeometry,
    Color,
    DynamicDrawUsage,
    InstancedBufferAttribute,
    InstancedBufferGeometry,
    InstancedMesh,
    Matrix4,
    Mesh,
    Quaternion,
    Scene,
    SphereGeometry,
    Vector3,
} from 'three'
import type { Object3D } from 'three'

import { createRng, valueNoise2 } from '@cutaway/core'
import type { Rng } from '@cutaway/core'

import { createCarModel } from './car-model.ts'
import type { CarModel } from './car-model.ts'
import type { Car } from './car.ts'
import { HALF_ROAD_M, placeOnRoad, readAt, smooth } from './corner.ts'
import type { Corner } from './corner.ts'
import type { Drive } from './driver.ts'
import { POSTERS } from './posters.ts'
import type { Poster, Thing } from './posters.ts'
import {
    createHillMaterial,
    createInks,
    createLandMaterial,
    createLineMaterial,
    createPrintMaterial,
    createPuffMaterial,
    createRainMaterial,
    createRoadMaterial,
    createSkyMaterial,
} from './print.tsl.ts'
import type { Inks } from './print.tsl.ts'
import { Shape } from './shapes.ts'

const CURB_M = 0.9
const VERGE_M = 9
const PUFFS = 90
const DROPS = 150
const MARK_POINTS = 1400

/** The nearest place on the road, found by looking at every fourth meter. */
function nearest(corner: Corner, x: number, y: number): { away: number; s: number; n: number } {
    let best = Infinity
    let at = 0
    for (let s = 0; s < corner.x.length; s += 4) {
        const away = (x - (corner.x[s] ?? 0)) ** 2 + (y - (corner.y[s] ?? 0)) ** 2
        if (away < best) {
            best = away
            at = s
        }
    }
    const heading = corner.heading[at] ?? 0
    const n = (y - (corner.y[at] ?? 0)) * Math.cos(heading) - (x - (corner.x[at] ?? 0)) * Math.sin(heading)
    return { away: Math.sqrt(best), s: at, n }
}

function landHeight(corner: Corner, poster: Poster, x: number, y: number): { height: number; sea: number } {
    const { away, s, n } = nearest(corner, x, y)
    const near = smooth(12, 75, away)
    const hills =
        (valueNoise2(7, x * 0.011, y * 0.011) - 0.42) * poster.rough * 2.4 +
        (valueNoise2(8, x * 0.035, y * 0.035) - 0.5) * poster.rough * 0.7
    const bank = readAt(corner.bank, s) * Math.max(-7, Math.min(7, n))
    const base = readAt(corner.height, s) + bank * (1 - near) - 0.7
    let height = base + hills * near + near * away * 0.02 * Math.sign(poster.rough - 3.5)
    let sea = 0
    if (poster.sea !== undefined && n * poster.sea > 0) {
        const out = smooth(16, 44, Math.abs(away))
        height = height * (1 - out) - 7 * out
        sea = out > 0.93 ? 1 : 0
    }
    return { height, sea }
}

function buildRoad(corner: Corner): BufferGeometry {
    // Across: verge, curb, line, and a few strips in between so that a bank bends well.
    const half = HALF_ROAD_M
    const across = [-half - VERGE_M, -half - CURB_M, -half, -half / 2, 0, half / 2, half, half + CURB_M, half + VERGE_M]
    const step = 2
    const rows = Math.floor((corner.x.length - 1) / step)
    const wide = across.length
    const position = new Float32Array(rows * wide * 3)
    const road = new Float32Array(rows * wide * 4)
    const index: number[] = []
    for (let r = 0; r < rows; r++) {
        const s = r * step
        for (const [i, n] of across.entries()) {
            const verge = Math.abs(n) > half + CURB_M
            const p = placeOnRoad(corner, s, n)
            const at = r * wide + i
            position.set([p.x, p.z - (verge ? 1.1 : 0), -p.y], at * 3)
            road.set([n, s, corner.bend[s] ?? 0, 0], at * 4)
            if (r > 0 && i > 0) {
                index.push(at, at - 1, at - wide, at - 1, at - wide - 1, at - wide)
            }
        }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    geometry.setAttribute('road', new BufferAttribute(road, 4))
    geometry.setIndex(index)
    return geometry
}

/** The slick band of a wet road as a strip of its own, laid a finger above it. */
function buildSlick(corner: Corner): BufferGeometry {
    const rows = Math.floor(corner.x.length / 2)
    const across = 24
    const position = new Float32Array(rows * across * 3)
    const road = new Float32Array(rows * across * 4)
    const index: number[] = []
    for (let r = 0; r < rows; r++) {
        for (let i = 0; i < across; i++) {
            const n = ((i / (across - 1)) * 2 - 1) * (HALF_ROAD_M - 0.3)
            const p = placeOnRoad(corner, r * 2, n)
            const slick = Math.max(0, (0.7 - (corner.spec.grip?.(r * 2, n) ?? 0.7)) / 0.24)
            const at = r * across + i
            position.set([p.x, p.z + 0.012, -p.y], at * 3)
            road.set([n, r * 2, 0, slick], at * 4)
            if (r > 0 && i > 0) {
                index.push(at, at - 1, at - across, at - 1, at - across - 1, at - across)
            }
        }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    geometry.setAttribute('road', new BufferAttribute(road, 4))
    geometry.setIndex(index)
    return geometry
}

function buildLand(corner: Corner, poster: Poster, middle: { x: number; y: number }): BufferGeometry {
    const size = 120
    const reach = 430
    const position = new Float32Array((size + 1) ** 2 * 3)
    const land = new Float32Array((size + 1) ** 2 * 2)
    const index: number[] = []
    // Cells grow with distance from the bend: small where the eye is.
    const spread = (i: number): number => {
        const t = (i / size) * 2 - 1
        return reach * (0.45 * t + 0.55 * t ** 3)
    }
    for (let r = 0; r <= size; r++) {
        for (let c = 0; c <= size; c++) {
            const x = middle.x + spread(c)
            const y = middle.y + spread(r)
            const { height, sea } = landHeight(corner, poster, x, y)
            const at = r * (size + 1) + c
            position.set([x, height, -y], at * 3)
            land.set([sea, 0], at * 2)
            if (r > 0 && c > 0) {
                index.push(at, at - 1, at - size - 1, at - 1, at - size - 2, at - size - 1)
            }
        }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    geometry.setAttribute('land', new BufferAttribute(land, 2))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    return geometry
}

function buildHills(poster: Poster, middle: { x: number; y: number }): BufferGeometry {
    const shape = new Shape()
    for (const [ring, ink] of poster.hills.toReversed().entries()) {
        const radius = 640 + ring * 95
        const count = 150
        const top = (i: number): number => {
            const turn = ((i % count) / count) * Math.PI * 2
            const [x, y] = [Math.cos(turn) * 9 + ring * 31, Math.sin(turn) * 9]
            const rise = valueNoise2(21, x * 0.42, y * 0.42) * 0.75 + valueNoise2(22, x * 1.3, y * 1.3) * 0.35
            return poster.hillsM * (0.25 + rise * (0.6 + ring * 0.3))
        }
        const at = (i: number, y: number): Vector3 => {
            const turn = (i / count) * Math.PI * 2
            return new Vector3(middle.x + Math.cos(turn) * radius, y, -middle.y + Math.sin(turn) * radius)
        }
        for (let i = 0; i < count; i++) {
            shape.quad(at(i, -60), at(i + 1, -60), at(i + 1, top(i + 1)), at(i, top(i)), ink)
        }
    }
    return shape.build()
}

/** A ring of points around the x axis, standing on the ground. */
function hoop(x: number, radius: number): Vector3[] {
    return Array.from({ length: 12 }, (_, i) => {
        const turn = (i / 12) * Math.PI * 2
        return new Vector3(x, 0.95 + Math.sin(turn) * radius, Math.cos(turn) * radius)
    })
}

function thingShape(thing: Thing, poster: Poster): BufferGeometry {
    const shape = new Shape()
    const leaf = new Color(poster.landB).lerp(new Color(poster.hills[0]), 0.55).getHex()
    const light = new Color(poster.landA).lerp(new Color(poster.hills[1]), 0.4).getHex()
    const trunk = poster.roadShade
    switch (thing) {
        case 'pine': {
            return shape
                .cone(0, 0, 0, 0.35, 0.3, 1.6, 5, trunk)
                .cone(0, 1.3, 0, 2.2, 0.7, 2.6, 7, leaf)
                .cone(0, 3.4, 0, 1.7, 0.5, 2.4, 7, light)
                .cone(0, 5.3, 0, 1.15, 0.001, 2.7, 7, leaf)
                .build()
        }
        case 'poplar': {
            return shape.cone(0, 0, 0, 0.25, 0.25, 1.2, 5, trunk).ball(0, 6, 0, 1.25, 5.3, leaf, 8, 7).build()
        }
        case 'tree': {
            return shape
                .cone(0, 0, 0, 0.35, 0.25, 2.4, 5, trunk)
                .ball(0, 4.2, 0, 2.4, 2.1, leaf)
                .ball(1.3, 5, 0.6, 1.6, 1.4, light)
                .build()
        }
        case 'bale': {
            return shape
                .loft([hoop(-0.8, 0.001), hoop(-0.8, 1), hoop(0.8, 1), hoop(0.8, 0.001)], (row) =>
                    row === 1 ? poster.landB : poster.paper,
                )
                .build()
        }
        case 'house': {
            return shape
                .box(0, -1, 0, 7, 5, 11, poster.paper, poster.curb)
                .box(1.6, 4.2, 2.6, 1, 3.4, 1, poster.shade)
                .box(3.52, 1, 2, 0.08, 1.5, 1.4, poster.shade)
                .box(3.52, 1, -2, 0.08, 1.5, 1.4, poster.shade)
                .box(-3.52, 1, 2, 0.08, 1.5, 1.4, poster.shade)
                .box(-3.52, 1, -2, 0.08, 1.5, 1.4, poster.shade)
                .build()
        }
        case 'cactus': {
            return shape
                .cone(0, 0, 0, 0.42, 0.36, 4.4, 7, leaf)
                .rod(new Vector3(0, 1.7, 0), new Vector3(1.2, 1.9, 0), 0.26, leaf)
                .cone(1.25, 1.8, 0, 0.27, 0.22, 1.6, 6, light)
                .rod(new Vector3(0, 2.3, 0), new Vector3(-1.1, 2.5, 0), 0.24, leaf)
                .cone(-1.1, 2.4, 0, 0.25, 0.2, 1.2, 6, light)
                .build()
        }
        case 'rock': {
            return shape
                .ball(0, 0.5, 0, 2.2, 1.7, poster.hills[1], 6, 4)
                .ball(1.7, 0.2, 0.9, 1.2, 1, poster.hills[2], 5, 4)
                .build()
        }
        case 'lamp': {
            return shape
                .cone(0, 0, 0, 0.12, 0.08, 5.6, 5, poster.shade)
                .rod(new Vector3(0, 5.5, 0), new Vector3(1.4, 5.7, 0), 0.07, poster.shade)
                .ball(1.5, 5.1, 0, 0.5, 0.62, poster.sun, 8, 6)
                .build()
        }
        case 'palm': {
            shape
                .rod(new Vector3(0, 0, 0), new Vector3(0.5, 3, 0), 0.24, trunk)
                .rod(new Vector3(0.5, 3, 0), new Vector3(1.3, 6, 0), 0.18, trunk)
            for (let i = 0; i < 8; i++) {
                const turn = (i / 8) * Math.PI * 2
                const [c, d] = [Math.cos(turn), Math.sin(turn)]
                const root = new Vector3(1.3, 6, 0)
                const bow = new Vector3(1.3 + c * 1.7, 6.5, d * 1.7)
                const tip = new Vector3(1.3 + c * 3.1, 5.2, d * 3.1)
                const side = new Vector3(-d * 0.55, 0, c * 0.55)
                const ink = i % 2 === 0 ? leaf : 0x3aa76d
                shape
                    .triangle(root, bow.clone().add(side), bow.clone().sub(side), ink)
                    .triangle(tip, bow.clone().sub(side), bow.clone().add(side), ink)
            }
            return shape.build()
        }
        case 'flag': {
            shape.cone(0, 0, 0, 0.09, 0.07, 6.4, 5, poster.paper)
            for (let i = 0; i < 3; i++) {
                shape.quad(
                    new Vector3(0, 6.3 - i * 0.05, i * 0.8),
                    new Vector3(0.1, 6.25 - i * 0.05, i * 0.8 + 0.8),
                    new Vector3(0.1, 4.75 + i * 0.12, i * 0.8 + 0.8),
                    new Vector3(0, 4.65 + i * 0.12, i * 0.8),
                    i % 2 === 0 ? poster.curb : poster.paper,
                )
            }
            return shape.build()
        }
    }
}

/** How close to the middle of the road a thing may stand, and how far away it is still worth drawing. */
const ROOM: Readonly<Record<Thing, readonly [number, number]>> = {
    pine: [16, 150],
    poplar: [15, 130],
    tree: [17, 150],
    bale: [14, 120],
    house: [26, 120],
    cactus: [13, 110],
    rock: [16, 120],
    lamp: [9.5, 10.5],
    palm: [14, 70],
    flag: [10, 13],
}

const move = new Matrix4()
const spot = new Vector3()
const turnTo = new Quaternion()
const sized = new Vector3()
const UP = new Vector3(0, 1, 0)

function plant(corner: Corner, poster: Poster, thing: Thing, count: number, rng: Rng): InstancedMesh {
    const mesh = new InstancedMesh(thingShape(thing, poster), undefined, count)
    const [from, to] = ROOM[thing]
    const beside = thing === 'lamp' || thing === 'flag'
    let placed = 0
    for (let tries = 0; tries < count * 14 && placed < count; tries++) {
        const s = beside
            ? corner.spec.turnInM - 60 + (placed / count) * (corner.spec.turnOutM - corner.spec.turnInM + 110)
            : rng.range(0, corner.x.length - 1)
        const outside = -Math.sign(readAt(corner.bend, Math.min(s, corner.spec.turnOutM - 8)) || 1)
        const side = beside ? outside : rng.chance(0.5) ? 1 : -1
        const n = side * (from + (to - from) * rng.next() ** 1.8)
        const p = placeOnRoad(corner, s, n)
        const { away } = nearest(corner, p.x, p.y)
        const { height, sea } = landHeight(corner, poster, p.x, p.y)
        if (away < from - 2.5 || sea > 0 || height < readAt(corner.height, s) - 4) {
            placed += beside ? 1 : 0
            continue
        }
        const heading = readAt(corner.heading, s)
        turnTo.setFromAxisAngle(UP, beside ? heading + Math.PI / 2 + (side > 0 ? Math.PI : 0) : rng.next() * 6.3)
        const scale = beside ? 1 : rng.range(0.75, 1.45)
        move.compose(spot.set(p.x, height - 0.1, -p.y), turnTo, sized.setScalar(scale))
        mesh.setMatrixAt(placed, move)
        placed += 1
    }
    mesh.count = placed
    mesh.name = `print-${thing}s`
    mesh.frustumCulled = false
    return mesh
}

/** Boards that count down to the braking: three, two, one stripes. */
function boards(corner: Corner, poster: Poster): BufferGeometry {
    const all = new Shape()
    const side = Math.sign(corner.spec.startN) || 1
    for (const [i, back] of [90, 60, 30].entries()) {
        const p = placeOnRoad(corner, corner.spec.turnInM - back, side * (HALF_ROAD_M + 2.4))
        const [x, y, z] = [p.x, p.z, -p.y]
        all.box(x, y - 1, z, 0.1, 2.9, 0.1, poster.shade).box(x, y + 1.1, z, 0.1, 1.5, 1.7, poster.paper)
        for (let b = 0; b < 3 - i; b++) {
            all.box(x - 0.08, y + 1.22 + b * 0.44, z, 0.06, 0.26, 1.4, poster.curb)
        }
    }
    return all.build()
}

/** A strip along a drive: used for the lines after it and for tire marks. */
class Strip {
    readonly mesh: Mesh
    readonly reveal: { value: number }
    private readonly material
    private readonly position: BufferAttribute
    private readonly color: BufferAttribute
    private readonly along: BufferAttribute
    private readonly most: number
    private next = 0
    private readonly ended = new Vector3()

    constructor(name: string, points: number, dashed: boolean) {
        const geometry = new BufferGeometry()
        this.most = points
        this.position = new BufferAttribute(new Float32Array(points * 6), 3)
        this.color = new BufferAttribute(new Float32Array(points * 6), 3)
        this.along = new BufferAttribute(new Float32Array(points * 2), 1)
        for (const attribute of [this.position, this.color, this.along]) {
            attribute.setUsage(DynamicDrawUsage)
        }
        geometry.setAttribute('position', this.position)
        geometry.setAttribute('color', this.color)
        geometry.setAttribute('along', this.along)
        const index: number[] = []
        for (let i = 0; i + 1 < points; i++) {
            index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
        }
        geometry.setIndex(index)
        const { material, reveal } = createLineMaterial(dashed)
        this.material = material
        this.reveal = reveal
        this.mesh = new Mesh(geometry, material)
        this.mesh.name = name
        this.mesh.frustumCulled = false
        this.clear()
    }

    clear(): void {
        this.next = 0
        this.mesh.geometry.setDrawRange(0, 0)
        this.mesh.visible = false
    }

    /** One more cross-piece of the strip. `gap` starts a new piece: its first triangle has no width. */
    put(left: Vector3, right: Vector3, ink: Color, along: number, gap = false): void {
        if (this.next >= this.most - 4) {
            // Full: the oldest marks have been driven over often enough.
            this.next = 0
        }
        const i = this.next
        if (gap) {
            // Close the old piece where it ended, whatever ended it, and open the new one where it begins.
            const from = Math.max(0, i - 1) * 6
            const last = this.position.array
            this.ended.set(last[from] ?? 0, last[from + 1] ?? 0, last[from + 2] ?? 0)
            this.write(i, this.ended, this.ended, ink, along)
            this.write(i + 1, left, left, ink, along)
            this.next += 2
            return
        }
        this.write(i, left, right, ink, along)
        this.next += 1
        this.mesh.visible = true
    }

    flush(): void {
        this.mesh.geometry.setDrawRange(0, Math.max(0, this.next - 1) * 6)
        this.position.needsUpdate = true
        this.color.needsUpdate = true
        this.along.needsUpdate = true
    }

    dispose(): void {
        this.mesh.geometry.dispose()
        this.material.dispose()
    }

    private write(i: number, left: Vector3, right: Vector3, ink: Color, along: number): void {
        this.position.setXYZ(i * 2, left.x, left.y, left.z)
        this.position.setXYZ(i * 2 + 1, right.x, right.y, right.z)
        this.color.setXYZ(i * 2, ink.r, ink.g, ink.b)
        this.color.setXYZ(i * 2 + 1, ink.r, ink.g, ink.b)
        this.along.setX(i * 2, along)
        this.along.setX(i * 2 + 1, along)
    }
}

/**
 * What the tires could still have given, as ink: cold blue with much to spare, through green to gold at the limit, and
 * hot pink past it. The page's legend repeats it.
 */
export const RAMP: readonly (readonly [used: number, ink: number])[] = [
    [0.35, 0x4d7cff],
    [0.65, 0x36c9e8],
    [0.85, 0x7de36b],
    [0.97, 0xffd21f],
]
export const SLID = 0xff2f6d

const rampInk = new Color()
const rampNext = new Color()
export function inkFor(used: number, push: number, out: Color): Color {
    if (push > 1.3) {
        return out.set(SLID)
    }
    let last = RAMP[0] ?? [0, 0xffffff]
    for (const stop of RAMP) {
        if (used <= stop[0]) {
            const t = Math.max(0, Math.min(1, (used - last[0]) / Math.max(1e-3, stop[0] - last[0])))
            return out.copy(rampInk.set(last[1])).lerp(rampNext.set(stop[1]), t)
        }
        last = stop
    }
    return out.set(last[1])
}

const left = new Vector3()
const right = new Vector3()
const ink = new Color()

export interface CornerScene {
    readonly scene: Scene
    readonly inks: Inks
    readonly car: CarModel
    readonly ghost: CarModel
    readonly poster: Poster
    /** The middle of the bend, for the view from above. */
    readonly middle: Vector3
    drawLines: (mine: Drive, better: Drive) => void
    revealLines: (upToM: number) => void
    /** A new try: the marks of the last one end here. */
    liftPen: () => void
    /** From above there is no haze to look through. */
    clearAir: (share: number) => void
    hideLines: () => void
    skid: (car: Car, height: number) => void
    puff: (x: number, y: number, z: number, land: boolean, rng: Rng, up: number) => void
    tick: (dtS: number, camera: Object3D) => void
    dispose: () => void
}

/** A coordinate folded into a box around a middle. */
function inBox(value: number, middle: number, size: number): number {
    return middle + ((((value * size - middle) % size) + size) % size) - size / 2
}

export function buildScene(corner: Corner): CornerScene {
    const poster = POSTERS[corner.spec.id]
    if (poster === undefined) {
        throw new Error(`no poster for ${corner.spec.id}`)
    }
    const inks = createInks()
    inks.skyTop.value.set(poster.skyTop)
    inks.skyLow.value.set(poster.skyLow)
    inks.sunInk.value.set(poster.sun)
    inks.shade.value.set(poster.shade)
    inks.road.value.set(poster.road)
    inks.roadShade.value.set(poster.roadShade)
    inks.paper.value.set(poster.paper)
    inks.curb.value.set(poster.curb)
    inks.landA.value.set(poster.landA)
    inks.landB.value.set(poster.landB)
    inks.markInk.value.set(poster.mark)
    inks.finishM.value = corner.lengthM
    inks.hazeM.value = poster.hazeM
    inks.wet.value = poster.wet === true ? 1 : 0
    const furrow = (poster.furrow[0] * Math.PI) / 180
    inks.furrow.value.set(Math.cos(furrow), Math.sin(furrow), poster.furrow[1])
    const sunTurn = (poster.sunAt[0] * Math.PI) / 180
    const sunLift = (poster.sunAt[1] * Math.PI) / 180
    inks.sun.value.set(Math.cos(sunTurn) * Math.cos(sunLift), Math.sin(sunLift), -Math.sin(sunTurn) * Math.cos(sunLift))

    const scene = new Scene()
    scene.name = `corner-${corner.spec.id}`
    const own: { dispose: () => void }[] = []
    const add = (name: string, geometry: BufferGeometry, material: ConstructorParameters<typeof Mesh>[1]): Mesh => {
        const mesh = new Mesh(geometry, material)
        mesh.name = name
        mesh.frustumCulled = false
        scene.add(mesh)
        own.push(geometry)
        return mesh
    }
    const keep = <T extends { dispose: () => void }>(thing: T): T => {
        own.push(thing)
        return thing
    }

    const { turnInM, turnOutM } = corner.spec
    const middleAt = Math.round((turnInM + turnOutM) / 2)
    const middle = { x: corner.x[middleAt] ?? 0, y: corner.y[middleAt] ?? 0 }
    const sky = add('print-sky', new SphereGeometry(1500, 40, 24), keep(createSkyMaterial(inks)))
    sky.renderOrder = -2
    sky.position.set(middle.x, 0, -middle.y)
    add('print-hills', buildHills(poster, middle), keep(createHillMaterial(inks)))
    add('print-land', buildLand(corner, poster, middle), keep(createLandMaterial(inks)))
    const roadMaterial = keep(createRoadMaterial(inks, HALF_ROAD_M))
    add('print-road', buildRoad(corner), roadMaterial)
    if (poster.wet === true) {
        add('print-slick', buildSlick(corner), roadMaterial)
    }
    const print = keep(createPrintMaterial(inks))
    add('print-boards', boards(corner, poster), print)
    const rng = createRng(5).fork(corner.spec.id)
    for (const [thing, count] of poster.things) {
        const mesh = plant(corner, poster, thing, count, rng.fork(thing))
        mesh.material = print
        scene.add(mesh)
        own.push(mesh.geometry, mesh)
    }

    const car = keep(createCarModel(inks, poster.car[0], poster.car[1], false))
    const ghost = keep(createCarModel(inks, poster.car[0], poster.car[1], true))
    ghost.root.visible = false
    scene.add(car.root, ghost.root)

    const mineStrip = keep(new Strip('line-yours', corner.lengthM + 12, false))
    const betterStrip = keep(new Strip('line-better', corner.lengthM + 12, true))
    const marks = [0, 1].map((i) => keep(new Strip(`tire-marks-${i}`, MARK_POINTS, false)))
    scene.add(mineStrip.mesh, betterStrip.mesh, ...marks.map((strip) => strip.mesh))
    const markInk = new Color(poster.roadShade).multiplyScalar(0.55)
    let marking = false
    let sinceMark = 0

    // Smoke and dust: quads that face the camera.
    const puffGeometry = new InstancedBufferGeometry()
    // It starts at Infinity, which WebGL 2 lets pass and WebGPU refuses, together with the whole frame.
    puffGeometry.instanceCount = PUFFS
    puffGeometry.setAttribute(
        'position',
        new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    )
    puffGeometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2))
    const puffData = new InstancedBufferAttribute(new Float32Array(PUFFS * 2), 2)
    puffGeometry.setAttribute('puff', puffData)
    const puffs = new InstancedMesh(puffGeometry, keep(createPuffMaterial(inks)), PUFFS)
    puffs.name = 'smoke-and-dust'
    puffs.frustumCulled = false
    scene.add(puffs)
    own.push(puffGeometry, puffs)
    const puffState = new Float32Array(PUFFS * 6).fill(9)
    let nextPuff = 0

    // Rain falls in a box that travels with the camera.
    const dropGeometry = new BufferGeometry()
    dropGeometry.setAttribute(
        'position',
        new BufferAttribute(
            new Float32Array([-0.012, 0, 0, 0.012, 0, 0, 0.012, 1, 0, -0.012, 0, 0, 0.012, 1, 0, -0.012, 1, 0]),
            3,
        ),
    )
    const rain = new InstancedMesh(dropGeometry, keep(createRainMaterial(inks)), DROPS)
    rain.name = 'rain'
    rain.frustumCulled = false
    rain.visible = poster.wet === true
    scene.add(rain)
    own.push(dropGeometry, rain)
    const drops = Float32Array.from({ length: DROPS * 3 }, () => rng.next())
    let rainS = 0
    const moveRain = (dtS: number, eye: Vector3, facing: Quaternion): void => {
        rainS += dtS
        for (let i = 0; i < DROPS; i++) {
            const y = (drops[i * 3 + 1] ?? 0) - rainS * 1.7
            spot.set(
                inBox(drops[i * 3] ?? 0, eye.x, 26),
                eye.y - 5 + (y - Math.floor(y)) * 14,
                inBox(drops[i * 3 + 2] ?? 0, eye.z, 26),
            )
            move.compose(spot, facing, sized.set(1, 0.9, 1))
            rain.setMatrixAt(i, move)
        }
        rain.instanceMatrix.needsUpdate = true
    }

    const lineAt = (s: number, n: number, half: number, lift: number): void => {
        const a = placeOnRoad(corner, s, n + half)
        left.set(a.x, a.z + lift, -a.y)
        const b = placeOnRoad(corner, s, n - half)
        right.set(b.x, b.z + lift, -b.y)
    }

    return {
        scene,
        inks,
        car,
        ghost,
        poster,
        middle: new Vector3(middle.x, readAt(corner.height, middleAt), -middle.y),
        drawLines(mine, better) {
            mineStrip.clear()
            betterStrip.clear()
            const paper = new Color(poster.paper)
            for (let s = 0; s <= corner.lengthM; s++) {
                lineAt(s, mine.n[s] ?? 0, 0.85, 0.09)
                mineStrip.put(left, right, inkFor(mine.used[s] ?? 0, mine.push[s] ?? 0, ink), s)
                lineAt(s, better.n[s] ?? 0, 0.26, 0.12)
                betterStrip.put(left, right, paper, s)
            }
            mineStrip.flush()
            betterStrip.flush()
        },
        revealLines(upToM) {
            mineStrip.reveal.value = upToM
            betterStrip.reveal.value = upToM
        },
        liftPen() {
            marking = false
        },
        clearAir(share) {
            inks.hazeM.value = poster.hazeM * (1 + share * 12)
        },
        hideLines() {
            mineStrip.mesh.visible = false
            betterStrip.mesh.visible = false
        },
        skid(at, height) {
            const sliding = at.pushRear > 1.28 || at.pushFront > 1.45
            sinceMark += 1
            if (sinceMark % 3 !== 0 && sliding === marking) {
                return
            }
            const heading = at.heading
            for (const [i, strip] of marks.entries()) {
                const side = i === 0 ? 0.86 : -0.86
                const x = at.x - Math.cos(heading) * 1.2 - Math.sin(heading) * side
                const y = at.y - Math.sin(heading) * 1.2 + Math.cos(heading) * side
                left.set(x - Math.sin(heading) * 0.13, height + 0.04, -(y + Math.cos(heading) * 0.13))
                right.set(x + Math.sin(heading) * 0.13, height + 0.04, -(y - Math.cos(heading) * 0.13))
                if (sliding) {
                    strip.put(left, right, markInk, 0, !marking)
                    strip.flush()
                } else if (marking) {
                    strip.put(left, left, markInk, 0)
                    strip.flush()
                }
            }
            marking = sliding
        },
        puff(x, y, z, land, random, up) {
            const at = nextPuff * 6
            nextPuff = (nextPuff + 1) % PUFFS
            puffState.set([x, y, z, 0, random.range(0.5, 1.2), up], at)
            puffData.setX(at / 6, land ? 1 : 0)
        },
        tick(dtS, camera) {
            for (let i = 0; i < PUFFS; i++) {
                const at = i * 6
                const age = (puffState[at + 3] ?? 9) + dtS * 1.25
                puffState[at + 3] = age
                puffState[at + 1] = (puffState[at + 1] ?? 0) + dtS * (puffState[at + 5] ?? 0)
                const size = age > 1 ? 0 : (0.35 + age * 1.9) * (puffState[at + 4] ?? 1)
                spot.set(puffState[at] ?? 0, puffState[at + 1] ?? 0, puffState[at + 2] ?? 0)
                move.compose(spot, camera.quaternion, sized.setScalar(size))
                puffs.setMatrixAt(i, move)
                puffData.setY(i, Math.min(1, age))
            }
            puffs.instanceMatrix.needsUpdate = true
            if (rain.visible) {
                moveRain(dtS, camera.position, camera.quaternion)
            }
            puffData.needsUpdate = true
        },
        dispose() {
            for (const thing of own) {
                thing.dispose()
            }
        },
    }
}
