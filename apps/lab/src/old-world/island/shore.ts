import { clamp } from '../mesh.ts'

export type Beast = 'Malt rook' | 'Kiln ram' | 'Prize bout' | 'Fen latch'
function spot(x: number, z: number, h: number, title: string, beast?: Beast) {
    return { x, z, h, title, beast }
}
export const sites = {
    wheel: spot(-2, -6, 7.7, 'Signal wheel'),
    boat: spot(2, -11, 3, 'Bellwick'),
    stem: spot(-3, 4, 1.38, 'Draw sap'),
    rook: spot(3, 4, 2, 'Malt rook', 'Malt rook'),
    cart: spot(-6, 0, 1.5, 'Take wood'),
    bench: spot(-3, -1, 1.3, 'Hot knife'),
    nell: spot(0, 0, 2.2, 'Nell'),
    cap: spot(-10, 4, 4, 'Sleeping cap'),
    field: spot(-10, -5, 1.5, 'Sheaves'),
    oven: spot(-6, -5, 2, 'Oven'),
    ram: spot(9, 3, 3.25, 'Kiln ram', 'Kiln ram'),
    prize: spot(9, -4, 3.4, 'Prize bout', 'Prize bout'),
    latch: spot(4, -6, 2, 'Fen latch', 'Fen latch'),
}
export type Site = keyof typeof sites
export const keys = Object.keys(sites).filter((k): k is Site => Object.hasOwn(sites, k))
export const trees = [
    [-8, 7],
    [-6, 7],
    [-12, 2],
    [-11, -2],
    [-8, -7],
    [-5, -7],
    [11, 6],
    [13, 1],
    [12, -3],
    [10, -7],
    [7, -8],
    [7, 7],
] as const
export function inland(x: number, z: number) {
    const lobe = (x / 14.4) ** 2 + (z / 9.5) ** 2
    return lobe < 1 + 0.065 * Math.sin(x * 1.1 + z * 0.3) + 0.063 * Math.cos(z * 1.45 - x * 0.5)
}
function ground(x: number, z: number) {
    if (!inland(x, z) && !(z >= -10 && z < 0 && x >= 1 && x <= 2)) {
        return false
    }
    for (const [u, v] of trees) {
        if (x === u && v === z) {
            return false
        }
    }
    for (const key of keys) {
        const s = sites[key]
        if (s.z === z && Math.abs(s.x - x) <= (key === 'wheel' || s.beast === 'Kiln ram' || key === 'prize' ? 1 : 0)) {
            return false
        }
    }
    return true
}
export interface Point2 {
    x: number
    z: number
}
const cells: Point2[] = []
for (let z = -10; z <= 10; z++) {
    for (let x = -15; x <= 15; x++) {
        if (ground(x, z)) {
            cells.push({ x, z })
        }
    }
}
function closest(x: number, z: number) {
    let best = Infinity
    let index = 0
    for (const [i, p] of cells.entries()) {
        const d = (p.x - x) ** 2 + (p.z - z) ** 2
        if (d < best) {
            best = d
            index = i
        }
    }
    return index
}
// A click on water walks to the shore. Only a fresh destination needs a flood.
export class Walker {
    x = 0
    z = 7
    yaw = 3
    steps = 0
    path: Point2[] = []
    destination: Site | undefined

    visit(key: Site) {
        const { x, z } = sites[key]
        this.walk(x, z + 1)
        this.destination = key
    }
    walk(x: number, z: number) {
        this.destination = undefined
        this.path.length = 0
        const start = closest(this.x, this.z)
        const end = closest(x, z)
        const queue = [start]
        const back = new Int16Array(cells.length).fill(-1)
        back[start] = start
        for (const at of queue) {
            const p = cells[at]
            if (!p || at === end) {
                break
            }
            for (const [i, q] of cells.entries()) {
                if (back[i] === -1 && Math.abs(q.x - p.x) + Math.abs(q.z - p.z) === 1) {
                    queue.push(i)
                    back[i] = at
                }
            }
        }
        let at = end
        while (at !== start && at >= 0) {
            const p = cells[at]
            if (p) {
                this.path.push(p)
            }
            at = back[at] ?? -1
        }
        if (cells[start]) {
            this.path.push(cells[start])
        }
    }
    move(dt: number): Site | undefined {
        let left = dt * 3.4
        while (left > 0) {
            const next = this.path.at(-1)
            if (!next) {
                break
            }
            const dx = next.x - this.x,
                dz = next.z - this.z
            const distance = Math.hypot(dx, dz)
            if (distance > 0.001) {
                this.yaw = Math.atan2(dx, dz)
                this.steps += Math.min(left, distance)
                const t = clamp(left / distance)
                this.x += dx * t
                this.z += dz * t
            }
            left -= distance
            if (left >= 0) {
                this.path.pop()
            }
        }
        if (this.path.length === 0 && this.destination) {
            const key = this.destination
            this.destination = undefined
            this.yaw = Math.PI
            return key
        }
        return void 0
    }
}
