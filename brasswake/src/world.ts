import { bench, lampStand } from './west/timber.ts'
import { caps, foot, posts, westBed } from './west/places.ts'
import { Land, east, index, landing, places, region, river, south } from './land.ts'
import { gate, tower, wall } from './masonry.ts'
import { fabric } from './materials.ts'
import { Mesh, TAU, dice, iron, oak, timber } from './mesh.ts'
import { bridge, door, house, lamp, square, well } from './town.ts'
import { kindling, obelisk, peak, shrine, mushroom, stilt } from './wild.ts'

export interface Thing {
    x: number
    y: number
    z: number
    w: number
    h: number
    name: string
    verb: string
    note: string
    until: number
    shake: number
    kind: number
}
export const thing = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    name: string,
    verb: string,
    note: string,
    kind = 0,
): Thing => ({ x, y, z, w, h, name, verb, note, until: -100, shake: -100, kind })
export function build() {
    const land = new Land()
    const roll = dice(172)
    const scenery = new Mesh()
    // The near towers can leave the camera pass with the arch while still casting shadows.
    const watch = new Mesh()
    const trees: Thing[] = []
    const objects: Thing[] = []
    const houses: { wall: Mesh; roof: Mesh; door: Mesh; target: Thing }[] = []
    const fires: Thing[] = []
    const lamps: { x: number; y: number; z: number }[] = []
    const ores: Thing[] = []
    const pools: Thing[] = []
    const m = scenery
    function add(x: number, z: number, w: number, h: number, name: string, verb: string, note: string, kind = 0) {
        const t = thing(x, land.height(x, z), z, w, h, name, verb, note, kind)
        objects.push(t)
        return t
    }
    function plant(x: number, z: number, type: number) {
        const h = 4 + roll() * 1.8
        const name =
            type === 4
                ? 'Blasted oak'
                : type === 1
                  ? 'Hoarfir'
                  : type === 3
                    ? 'Bog willow'
                    : type === 2
                      ? 'Gilt acacia'
                      : 'Crook oak'
        trees.push(add(x, z, 1.29, h, name, 'Chop', 'The rings are on the inside. Typical.', type))
        land.fence(x, z, 0.4, 0.4)
    }
    bench(m)
    square(m)
    lampStand(m)
    const lantern = add(-1, 3, 0.43, 2, 'Cart lantern', 'Inspect', 'A blackened wick.')
    land.fence(-1, 3, 0, 0)
    const horn = add(-4, -2, 1.35, 2.37, 'Muster horn', 'Blow', 'The town has one volume.')
    land.fence(-4, -2, 1, 0.6)
    for (const s of [-1, 1]) {
        for (const z of [1, -5]) {
            const x = s * (z === 1 ? 7 : 8)
            land.fence(x, z, 1.5, 1)
            add(x, z, 1.75, 2.6, 'Apple stand', 'Trade', 'Every apple polished on the same sleeve.')
        }
        lamps.push({ x: s * 3.8, y: 2.34, z: -7 }, { x: s * 12, y: 2.34, z: -1 })
        m.at(s * 2.91, 1, -17.52)
        lamp(m)
        lamps.push({ x: s * 2.91, y: 3.34, z: -17.52 })
        m.at(s * 7.6, 0, 9.62)
        lamp(m)
        lamps.push({ x: s * 7.6, y: 2.34, z: 9.62 })
        land.fence(s * 4, -7, 0.3, 0.3)
        add(s * 3.8, -7, 0.45, 2.83, 'Brass lantern', 'Look at', 'A moth has put down a deposit.')
        for (const j of [0, 1, 2, 3]) {
            const x = s * (j === 1 || j === 2 ? 14 : 9)
            const z = j === 0 ? -12 : j === 1 ? -6 : j === 2 ? 5 : 13
            const walls = new Mesh()
            const roof = new Mesh()
            const panel = new Mesh()
            walls.at(x, 0, z)
            roof.at(x, 0, z)
            panel.at(x, 0, z + 2.38)
            house(walls, roof, (s === 1) === (j % 2 === 0) ? 0xa6391c : 0x4e5359, (j + (s > 0 ? 1 : 0)) % 4)
            door(panel)
            const target = add(x, z + 2.38, 0.79, 2.4, 'Oak door', 'Enter', 'No lock. No valuables either.')
            for (const side of [-1, 1]) {
                lamps.push({ x: x + side * 1.5, y: 1.72, z: z + 2.96 })
            }
            houses.push({ wall: walls, roof, door: panel, target })
            add(x, z, 2.49, 5.7, 'Weaver’s house', 'Look at', 'The rent includes the draft.')
            for (let k = -2; k <= 2; k++) {
                land.fence(x + k, z - 2, 0, 0)
                if (k !== 0) {
                    land.fence(x + k, z + 2, 0, 0)
                }
                land.fence(x - 2, z + k, 0, 0)
                land.fence(x + 2, z + k, 0, 0)
            }
        }
        for (const side of [-1, 1]) {
            m.at(s * 12, 0, side * 19)
            wall(m)
            land.fence(s * 12, side * 19, 7, 0.5)
            add(s * 12, side * 19, 7, 4, 'Curtain wall', 'Look at', 'Still waiting for the curtains.')
            m.at(side * 19, 0, s * 12, Math.PI * 0.5)
            wall(m)
            land.fence(side * 19, s * 12, 0.5, 7)
            add(side * 19, s * 12, 2, 4, 'Curtain wall', 'Look at', 'The moss has a firm grip.')
            for (const x of [s * 5, s * 19]) {
                const stone = side === -1 && Math.abs(x) === 5 ? watch : m
                stone.at(x, 0, side * 19)
                tower(stone, Math.abs(x) === 5 ? 8 : 6, x === -5 && side === -1)
                land.fence(x, side * 19, 2, 2)
                add(x, side * 19, 2.25, 8, 'Watchtower', 'Look at', 'Drafty at both ends.')
            }
        }
        plant(s * 5, 6, 0)
        plant(s * 5, -10, 0)
        m.at(s * 12, 0, -1)
        lamp(m)
        add(s * 12, -1, 0.39, 2.9, 'Brass lantern', 'Look at', 'So far, no genie.')
        for (let j = 0; j < 7; j++) {
            m.at(s * (4 + j), 0, 9)
            m.box(0, 0, 0, 0.14, 1.11, 0.14, timber)
            m.box(0, 0.49, 0, 1, 0.16, 0.081, oak)
            m.box(0, 0.86, 0, 1, 0.16, 0.081, oak)
            land.fence(s * (4 + j), 9, 0, 0)
        }
        add(s * 7, 9, 3, 1.2, 'Paddock fence', 'Look at', 'It keeps the grass in.')
    }
    const arch = new Mesh()
    gate(arch, -19)
    m.at(5, 0, -16.64)
    for (const s of [-1, 1]) {
        m.box(s * 0.49, 0, 0, 0.13, 8.54, 0.15, oak)
    }
    for (let i = 0; i < 21; i++) {
        m.box(0, i * 0.39 + 0.2, 0, 1, 0.086, 0.11, timber)
    }
    m.surface = fabric.plank
    const ladder = add(5, -16.53, 0.73, 8.2, 'Tower ladder', 'Climb', 'Twenty-one chances to reconsider.')
    m.at(4, 0, -3)
    well(m)
    land.fence(4, -3, 1, 1)
    add(4, -3, 1.18, 2.85, 'Town well', 'Look at', 'There is a wish stuck halfway down.')
    m.at(0, 0, 28)
    bridge(m)
    add(0, 28, 2, 0.76, 'Toll bridge', 'Look at', 'The collector went fishing.')
    for (const p of places) {
        land.fence(p.x, p.z, 0, 0)
    }
    for (let x = -65; x <= 65; x += 5) {
        if (Math.abs(x) > 2) {
            const z = Math.round(river(x))
            pools.push(add(x, z, 2.8, 0.56, 'River bream', 'Fish', 'It looks just as surprised as you.'))
            for (let j = 0; j < 4; j++) {
                m.at(x + roll(), -0.57, z + roll())
                m.tube([0, 0, 0], [0, 0.024, 0], 0.31, 0.32, 0x9ad6e5)
                m.tube([0, 0.026, 0], [0, 0.028, 0], 0.23, 0.24, 0x247dad)
            }
        }
    }
    const giant = add(2, -51, 7.4, 22, 'Cairnback', 'Greet', 'The last tenant left the chimney.')
    land.fence(2, -51, 5, 5)
    for (let i = -60; i <= 60; i += 12) {
        const ridge = -64 + Math.floor(Math.sin(i * 2.7) * 4)
        const scale = 0.54 + roll() * 1.12
        const notch = i === -12 ? 0.13 : i === -24 || i === 0 ? scale * 0.52 : scale
        m.at(i, land.height(i, ridge) - 3, ridge, roll() * 4, notch)
        peak(m, true)
        land.fence(i, ridge, 6, 6)
        add(i, ridge, 6, 16, 'Frost peak', 'Look at', 'Quite a long way down.')
    }
    for (let i = 0; i < 5; i++) {
        const x = -58 + i * 8
        const z = 58 + Math.round(roll() * 6)
        m.at(x, land.height(x, z), z, 2.52 + roll() * 0.45, 0.71 + roll() * 0.57)
        peak(m, false)
        land.fence(x, z, 8, 9)
        add(x, z, 6, 17, 'Cinder vent', 'Look at', 'Excellent for toast.')
    }
    const moved: [number, number, number, number][] = []
    for (let j = 0; j < 14; j++) {
        const column = 36 + Math.round(roll() * 28)
        // Clear the hollow, the left arm and the approach to the Well.
        const raw = Math.round(roll() * 40) - 19
        const x = column === 46 && raw === -5 ? 51 : column
        const z = x === 38 && raw === -6 ? -17 : x < 41 && Math.abs(raw) < 10 ? raw * 2 : raw
        if (Math.abs(raw) < 4) {
            continue
        }
        m.at(x, land.height(x, z), z, roll(), 0.71 + roll() * 0.72)
        obelisk(m)
        // Plant against the old footprint so this change doesn't redraw the rest of the island.
        land.fence(column, raw, 1, 1)
        if (z !== raw || column !== x) moved.push([column, raw, x, z])
        add(x, z, 1.46, 8, 'Sun needle', 'Look at', 'A sundial with very ambitious plans.')
    }
    m.at(60, land.height(60, 0) - 0.46, 0, -Math.PI * 0.5)
    shrine(m)
    land.fence(60, 0, 8, 8)
    add(60, 0, 7.5, 10, 'Solar vault', 'Look at', 'Closed on sunny days.')
    for (const [x, z] of [
        [37, 46],
        [33, 52],
        [45, 39],
        [48, 53],
        [39, 61],
    ] as const) {
        m.at(x, 0, z, 0.6)
        stilt(m)
        lamps.push({ x: x - 1.44, y: 3.12, z: z - 1.72 })
        land.fence(x, z, 2, 2)
        add(x, z, 2.25, 8, 'Lantern lodge', 'Look at', 'The stairs washed away last winter.')
    }
    for (const p of places) {
        if (p.id === 'town' || p.id === 'wood') {
            continue
        }
        const x = p.id === 'fen' ? 22.5 : p.x + 0.5 + Math.round(Math.sin(p.yaw) * 4 + Math.cos(p.yaw) * 2.68)
        const z = p.id === 'fen' ? 41.5 : p.z + 0.5 + Math.round(-Math.cos(p.yaw) * 4 + Math.sin(p.yaw) * 2.68)
        const y = land.height(x, z)
        if (land.blocked[index(x, z)] === 0) {
            m.at(x, y, z)
            lamp(m)
            lamps.push({ x, y: y + 2.34, z })
        }
    }
    m.surface = fabric.plain
    for (let j = 0; j < 29; j++) {
        const x = -45 - Math.round(roll() * 18)
        const z = Math.round(roll() * 42) - 19
        if (Math.abs(z) < 3) {
            continue
        }
        const scale = 0.42 + roll() * 1.41
        const turn = roll()
        if (westBed(x, z) && (z < 3 || x < -47)) continue
        m.at(x, land.height(x, z), z, turn, scale)
        mushroom(m)
        land.fence(x, z, 1, 1)
        add(x, z, scale, scale * 3.5, 'Roost cap', 'Look at', 'Enough mushroom for a very large pie.')
    }
    m.surface = fabric.plain
    for (let i = 0; i < 147; i++) {
        const x = Math.floor(roll() * 60) + 7
        const z = Math.floor(roll() * 32) + 34
        if (land.wet[index(x, z)] === 1) {
            m.at(x, -0.56, z, roll())
            m.patch(0, 0, 0, 0.68, 0.46, 0x469855)
            m.tube([0, 0, 0], [0, 0.31, 0], 0.08, 0.21, 0xf197af, 5)
        }
    }
    for (let i = 0; i < 1060; i++) {
        const x = Math.floor(roll() * 136) - 68
        const z = Math.floor(roll() * 132) - 64
        const v = region(x, z)
        if (
            v === 0 ||
            land.blocked[index(x, z)] === 1 ||
            Math.abs(x) < 4 ||
            Math.abs(z) < 4 ||
            (z >= 37 && z <= 41 && Math.abs(x) < 38) ||
            (x > 9 && z > 31 && Math.abs(z - 40 - (x - 24) * 0.58) < 4)
        ) {
            continue
        }
        const y = land.height(x, z)
        m.at(x, y, z, roll() * TAU)
        if (landing(x, z) || westBed(x, z)) {
            // Consume the omitted fir's height so other regions keep the same planting.
            if (i % 8 !== 0) roll()
            continue
        }
        if (i % 8 === 0 || v === 4) {
            m.tube([0, -0.26, 0], [0.26, 0.92, 0.12], 0.91, 0.54, iron, 5)
            m.tube([0.36, 0.26, 0.15], [0.42, 1.14, 0.22], 0.37, 0.183, v === 4 ? 0xc7511b : 0x88acb6, 4)
            ores.push(add(x, z, 0.91, 1.22, 'Star ore', 'Mine', 'Mostly rock, if we are honest.'))
            land.fence(x, z, 0.4, 0.4)
        } else if (v !== 2 || roll() < 0.13) {
            plant(x, z, (v === 5 || v === 3) && i % 6 === 0 ? 4 : v === 5 ? 0 : v)
        }
    }
    for (const p of places) {
        land.blocked[index(p.x, p.z)] = 0
    }
    for (let i = 0; i < 48; i++) {
        const x = i === 0 ? 3 : Math.round(roll() * 110 - 55)
        const z = i === 0 ? 1 : Math.round(roll() * 110 - 55)
        if (land.blocked[index(x, z)] === 1) {
            continue
        }
        if (landing(x, z) || westBed(x, z)) continue
        m.at(x, land.height(x, z), z)
        kindling(m)
        fires.push(add(x, z, 0.63, 1.16, 'Kindling', 'Light', 'Someone sorted the sticks by length.'))
    }
    for (const [column, old, x, z] of moved) {
        for (let i = column - 1; i <= column + 1; i++) {
            for (let j = old - 1; j <= old + 1; j++) land.blocked[index(i, j)] = 0
        }
        land.fence(x, z, 1, 1)
    }
    // The Pure passes under the shelf of caps. A pair of posts point up the long path.
    m.surface = fabric.plain
    for (const [x, z] of caps) land.fence(x, z, 0.5, 0.5)
    for (const x of posts) {
        m.at(x, land.height(x, -3), -3)
        m.box(0, 0, 0, 0.16, 1.55, 0.17, timber)
        m.box(0, 1.21, 0, 0.2, 0.27, 1.42, oak)
        m.box(0, 1.28, -0.59, 0.22, 0.12, 0.37, 0xffc167)
    }
    m.surface = fabric.metal
    m.at(-4, 0, 4)
    m.box(0, 0, 0, 0.74, 0.59, 0.7, timber)
    m.box(0, 0.59, 0, 1.08, 0.17, 0.72, iron)
    m.box(0, 0.76, 0, 0.61, 0.23, 0.43, iron)
    m.box(0, 0.97, 0, 1.31, 0.19, 0.65, iron)
    const anvil = add(-4, 4, 0.83, 1.21, 'Anvil', 'Smith', 'Has heard all the hits.')
    land.fence(-4, 4, 0, 0)
    m.at()
    // Submit the sky at the end of the ground batch. Buildings and people can then reject hidden sky pixels.
    const sky = land.paving
    sky.at()
    sky.part = 10
    sky.quad([-1, -1, 0], [1, -1, 0], [1, 0, 0], [-1, 0, 0], 0)
    sky.quad([-1, 0, 0], [1, 0, 0], [1, 1, 0], [-1, 1, 0], 0)
    m.part = 3
    // Keep the market and the north gate visible between clouds on the descent.
    for (const [x, y, z, r] of [
        [-32, 30, 34, 4.1],
        [-3, 28, 36, 3.2],
        [-26, 26, 32, 2.1],
        [-6, 28.6, 38, 1.7],
    ] as const) {
        m.at(x, y, z)
        m.tube([0, 0, 0], [0, 0.91, 0], r, r * 0.63, 0xfaf7eb, 7)
        m.tube([r * 0.64, 0.12, 0], [r * 0.69, 1.43, 0], r * 0.57, r * 0.32, 0xfaf7eb, 5)
    }
    // Keep resident routes out of the duel. Restore the tiles for the fencers and the player.
    land.fence(foot - 4, 0, 2, 3)
    land.fence(-9, -1, 1, 0)
    const lane = index(-5, 7)
    // Leave the lamplighter a working space on the edge of the market.
    const saved = land.blocked.slice()
    land.fence(0, 4, 3, 3)
    land.blocked.fill(1, lane, lane + 3)
    land.flood(index(0, 0))
    const routes: number[][] = []
    const jobs: Thing[] = []
    const stations = [horn, anvil, ...ores, ...trees.slice(1), ...pools, ...fires]
    for (const station of stations) {
        const path = land.route(station.x, station.z, index(0, 0))
        const end = path.at(-1) ?? 0
        if (Math.hypot(east(end) - station.x, south(end) - station.z) < 4.4) {
            routes.push(path)
            jobs.push(station)
        }
    }
    land.blocked.set(saved)
    return {
        land,
        lamps,
        arch,
        watch,
        scenery,
        houses,
        objects,
        trees,
        giant,
        horn,
        lantern,
        ladder,
        fires,
        pools,
        anvil,
        routes,
        jobs,
    }
}
export type World = ReturnType<typeof build>
