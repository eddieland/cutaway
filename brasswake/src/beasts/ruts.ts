import { Mesh, oak, timber, shade } from '../mesh.ts'
import type { Batch, renderer } from '../renderer.ts'
import type { Road } from './field.ts'
import { cart } from './carving.ts'
import { hollow, lamps, tileX } from './east.ts'
import { sow } from './road.ts'

function cap(m: Mesh, x: number, z: number, size: number) {
    m.at(x, 0, z, 0, size)
    m.tube([0, 0, 0], [0.07, 0.76, 0], 0.155, 0.113, 0xffe3aa, 6)
    m.tube([0.07, 0.66, 0], [0.07, 0.75, 0], 0.51, 0.5, 0xfde8c2, 8)
    m.tube([0.07, 0.75, 0], [0.12, 1.12, 0], 0.53, 0.28, 0xe64224, 8)
    for (let i = 0; i < 5; i++) {
        const a = i * 1.256
        m.box(0.1 + 0.42 * Math.cos(a), 0.82, 0.42 * Math.sin(a), 0.122, 0.122, 0.122, 0xffedbf)
    }
    m.at()
}

function verge() {
    const m = new Mesh()
    cap(m, -2.6, -5.37, 1.21)
    cap(m, -3.31, -5.04, 0.72)
    cap(m, 5.8, -1.63, 1.59)
    cap(m, 5.26, -1.46, 0.94)
    cap(m, -6.2, 2.21, 0.74)
    cap(m, -2.62, -1.37, 0.88)
    cap(m, -1.92, -1.43, 0.46)
    for (const [x, z, h] of lamps) {
        m.at(x, 0, z)
        m.box(0, 0, 0, 0.13, h - 0.21, 0.15, timber)
        m.box(0, h - 0.29, 0, 0.49, 0.075, 0.46, oak)
        m.box(0, h - 0.21, 0, 0.28, 0.4, 0.31, 0xffedaf)
        m.box(0, h + 0.2, 0, 0.59, 0.27, 0.53, 0x344551, 0.24)
        if (h > 1) m.box(0.23, 1.38, 0.12, 1, 0.24, 0.07, oak)
    }
    return m
}

function ruts() {
    const m = new Mesh()
    for (const z of [-0.71, 0.71]) {
        m.patch(-1.25, 0.025, z, 3.55, 0.51, 0x613927)
        m.patch(-1.6, 0.036, z, 2.83, 0.32, 0x3c2725)
        m.patch(-1.84, 0.04, z, 2.04, 0.22, 0x856149)
        for (let i = 0; i < 9; i++) {
            m.at(-4 + i * 0.75, 0, 1.73 * z + 0.09 * Math.sin(i * 4), i * 0.49)
            m.tube([0, -0.06, 0], [0.06, 0.08 + 0.066 * (i % 3), 0], 0.46, 0.29, 0x855039, 5)
        }
        m.at()
    }
    return m
}

function mended() {
    const m = new Mesh()
    for (let i = 0; i < 14; i++) {
        m.at(i * 0.5 - 4.6, 0, 0, Math.sin(i) * 0.035)
        m.box(0, -0.04, 0, 0.495, 0.093, 2.76 + 0.08 * Math.sin(6 * i), shade(0xbf8652, 1 + 0.11 * Math.sin(i * 7)))
        for (const s of [-1, 1]) m.box(0, 0.053, 1.15 * s, 0.077, 0.018, 0.077, 0x554338)
    }
    return m
}

// Broken clods capped with sod. The middle is low enough to see boots on the ridge.
function bank() {
    const m = new Mesh()
    for (let i = -3; i <= 3; i++) {
        const h = 0.49 + 0.12 * Math.abs(i) + 0.12 * Math.sin(i * 7)
        m.at(Math.sin(i) * 0.07, 0, i * 0.48, i * 0.29)
        m.tube([0, -0.06, 0], [0.06, h, 0], 0.57, 0.367, 0x89422a, 5)
        m.tube([0.06, h - 0.08, 0], [0.04, h + 0.07, 0.02], 0.414, 0.31, 0xc47938, 5)
        m.tube([0.06, h + 0.055, 0], [0.04, h + 0.15, 0], 0.35, 0.25, 0x93a742, 5)
        m.tube([0, h, 0], [0.12, h + 0.37, 0.1], 0.08, 0, 0xc8bd55, 3)
    }
    return m
}

function truffle() {
    const m = new Mesh()
    m.tube([0, 0.03, 0], [0, 0.32, 0], 0.19, 0.35, 0x973a26)
    m.tube([0, 0.32, 0], [0, 0.59, 0], 0.35, 0.18, 0xe8762f)
    for (const s of [-1, 1]) {
        m.tube([0, 0.54, 0], [0.28 * s, 0.78, 0], 0.125, 0, 0x267476, 4)
        m.box(s * 0.16, 0.28, 0.28, 0.09, 0.12, 0.08, 0xffdc89)
    }
    return m
}

export function wheelRoad(gpu: ReturnType<typeof renderer>, road: Road) {
    const lane = gpu.upload(verge(), 1)
    const mud = gpu.upload(ruts(), 1)
    const turf = gpu.upload(bank(), 1)
    const patch = gpu.upload(mended(), 1)
    const wagon = gpu.upload(cart(), 1)
    const prize = gpu.upload(truffle(), 1)
    const lump = new Mesh()
    lump.tube([0, 0, 0], [0.05, 0.15, 0.04], 0.14, 0.093, 0x89422a, 4)
    const clods = gpu.upload(lump, 9)
    function scatter(x: number, z: number, t: number) {
        if (t < 0 || t > 0.85) return
        clods.size = 0
        const d = clods.data
        for (let i = 0; i < 9; i++) {
            const h = 0.14 + (2.3 + (i % 4) * 0.48) * t - 4.9 * t * t
            if (h <= 0) continue
            const k = clods.size++ * 12
            d[k] = x - t * (1 + Math.sin(7 * i))
            d[k + 1] = road.groundAt(x, z) + h
            d[k + 2] = z + Math.cos(3 * i) * (0.29 + t * 1.8)
            d[k + 3] = t * 9 + i
            d[k + 4] = 0.62 + 0.38 * Math.sin(6 * i)
            d[k + 5] = 5 * t
            d[k + 6] = 1
        }
        gpu.draw(clods, 2)
    }
    const crumbs = new Mesh()
    for (let i = 0; i < 5; i++) cap(crumbs, -1.2 + i * 0.24, -1.61 - i * 0.68, 0.42)
    const trail = gpu.upload(crumbs, 1)
    function put(batch: Batch, x: number, z: number, turn = 0, scale = 1) {
        const d = batch.data
        batch.size = 1
        d[0] = x
        d[1] = road.groundAt(x, z)
        d[2] = z
        d[3] = turn
        d[4] = scale
        d[6] = 1
        gpu.draw(batch, 2)
    }
    return () => {
        const { east, dug } = road.west.data
        const { x, z } = sow
        const g = road.fight?.site === sow ? road.fight : undefined
        put(lane, x, z)
        if (!g && east === 'mended') put(patch, x, z)
        else put(mud, x, z)
        if (!g && (east === 'driven' || east === 'led')) put(mud, hollow.x, hollow.z)
        if (road.caps || east === 'led') put(trail, x, z)
        const { body, still } = road.east.actor
        if (!g) scatter(body.x - 2.51, body.z, road.east.scoop())
        else if (!still) scatter(tileX(g.bank ?? g.right.tile), z, road.burst)
        if (g?.bank !== undefined) put(turf, tileX(g.bank), z)
        else if (g?.open) put(turf, tileX(g.right.tile) - 0.39, z, 0.14, 0.63)
        else if (!g && east === 'ruts') put(turf, tileX(3), z, -0.19, 0.74)
        if (!g && east !== 'ruts' && !dug) put(prize, road.east.hole.x, road.east.hole.z)
        const w = road.east.cart
        put(wagon, w.x, w.z, w.angle)
    }
}
