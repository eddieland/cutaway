import { cargo } from './west/cargo.ts'
import { westRoad } from './west/road.ts'
import { beatSec } from './clock.ts'
import { measure } from './bodies.ts'
import { east, index, places, region, south } from './land.ts'
import { clamp, dice, shade } from './mesh.ts'
import { impact, parries, period as cycle, swingTime } from './motion.ts'
import { Splats } from './splats.ts'
import { thing } from './world.ts'
import type { Thing, World } from './world.ts'

const coats = [0xebb02a, 0x5c9326, 0x2244cb, 0x873790, 0xd33416, 0x116957, 0xd0ba95, 0x974023, 0x465981, 0x81203e]
const skins = [0xeeaf74, 0xc68452, 0x925637, 0xf2c193, 0xa7764c, 0x714533, 0xd6a27b, 0x9d6746]
const hair = [0x492312, 0x171218, 0xb55d18, 0xe8bd57, 0x666159, 0xaca69d, 0x6b3126, 0x362524]
const first = [
    'egg',
    'will',
    'big',
    'xX',
    'mud',
    'bess',
    'Sir',
    'No',
    'tea',
    'its',
    'Lil',
    'dr',
    'Mrs',
    'old',
    'me',
    'the',
    'i',
    'plz',
]
const last = [
    'Badger',
    'Boi',
    'Tax',
    'Pie',
    'Lad',
    'Moss',
    'Gloves',
    'Soup',
    'Dirt',
    'Bucket',
    'Meat',
    'Sock',
    'Rat',
    'Knife',
    'Fish',
]
export const chatter = [
    'buying left boots',
    'is this the queue',
    'free ashes',
    'nice cape',
    'dance tax pls',
    'who moved my tree',
    'meet u north gate',
    'selling 1 egg',
    'wave if u lag',
    'brb tea',
    'i was here first',
    'horn again??',
    'lost my mate',
    'he ate BOTH pies',
    'can i pet it',
    'trimming hedges',
    'any1 seen a roof',
    'its behind u',
    'what year is it',
    'selling trout hats',
    'that hill just moved',
    'trade me',
    'where bank',
    'fish 4 logs',
    'thx mate',
    'one more swing',
]
export const limit = 5000
const pick = (a: number[], r: number) => a[Math.floor(a.length * r)] ?? 0
function resident(i: number, random: () => number, world: World, nearby: number[]) {
    const station = Math.floor(random() * world.jobs.length)
    const n = i % 29 ? (nearby[station] ?? station) : station
    const name =
        (first[i % first.length] ?? '') +
        (last[Math.floor(i / first.length) % last.length] ?? '') +
        Math.floor(i / 270 + 2)
    const alt = thing(0, 0, 0, 0.36, 1.92, name, 'Talk to', 'Has somewhere equally urgent to be.')
    const role = i < 36 ? i % 6 : -1
    const job = world.jobs[n] ?? world.horn
    const path = world.routes[n] ?? [index(0, 0)]
    const color = shade(pick(coats, random()), 0.69 + random() * 0.51)
    const pants = shade(pick(coats, random()), 0.42 + random() * 0.43)
    const skin = pick(skins, random())
    const locks = pick(hair, random())
    const hat = Math.floor(random() * 3)
    const forge = i === 4 || i === 10 || (role < 0 && job.verb === 'Smith')
    const crew = role < 0 && job.verb === 'Fish'
    const dairy = role === 3 || (role < 0 && i % 13 === 0 && !forge && !crew)
    const style = forge ? 5 : crew ? 6 : dairy ? 4 : hat
    const dye = forge ? 0xb8442d : crew ? 0xf1e2bd : 0x61a38d
    return {
        target: alt,
        style,
        body: measure(i + 1, style),
        mood: style === 4 ? Math.floor(((i * 0.618034) % 1) * 3) : i % 3,
        look: 0,
        load: 0,
        coat: style >= 4 ? shade(dye, 0.87 + 0.17 * Math.abs(Math.sin(i * 2.37))) : color,
        pants,
        skin,
        hair: locks,
        hat,
        angle: 0,
        step: 0,
        left: 0,
        right: 0,
        role,
        job,
        path,
        phase: Math.floor(random() * 180),
        tool: 0,
        u: random() - 0.5,
        v: random() - 0.5,
        line: chatter[i % chatter.length] ?? '',
        speech: -20,
        activity: '',
        moving: false,
    }
}
export type Resident = ReturnType<typeof resident>
export { beatSec }
export function crowd(world: World) {
    const random = dice(812)
    // Only an occasional worker takes the old road. Move the others to another
    // tree, pool or seam without changing their trades or the rest of town.
    const west = world.routes.map((route) => route.some((tile) => east(tile) < -21 && Math.abs(south(tile)) < 16))
    const stations = new Map<string, number[]>()
    for (const [i, job] of world.jobs.entries()) {
        if (west[i]) continue
        const choices = stations.get(job.verb)
        if (choices) choices.push(i)
        else stations.set(job.verb, [i])
    }
    const nearby = world.jobs.map((job, i) => {
        const choices = stations.get(job.verb)
        if (!west[i] || !choices) return i
        return choices[i % choices.length] ?? i
    })
    return Array.from({ length: limit }, (_, i) => resident(i, random, world, nearby))
}
export function act(person: Resident, i: number, t: number, call: number, world: World) {
    const a = person.target
    const beat = t / beatSec
    const s = Math.sin(beat * Math.PI * person.body.pace + i * 2.4)
    let walk = 0
    let tool = 0
    let dance = false

    let x: number
    let z: number
    const n = person.role
    const station = person.job
    if (i === 0 || i === 1) {
        x = i === 0 ? -1.53 : 1.48
        z = i === 0 ? 2.64 : 1.71
        person.angle = i === 0 ? 0.975 : -1.18
        person.activity = i === 0 ? 'Checking the wick' : 'Stacking firewood'
    } else if (n >= 0) {
        const row = Math.floor(i / 6)
        if (n === 0 || n === 1) {
            x = (n === 0 ? -1 : 1) * (1.8 + (row % 2)) + person.u * 0.85
            z = -6 + row * 1.5 + person.v
            person.angle = (n === 0 ? 1 : -1) * 1.54
            dance = row < 4
            person.activity = dance ? 'Dancing' : 'Trading'
        } else if (n === 2) {
            walk = 1
            z = Math.abs(((beat + row * 5) % 30) - 15) - 10
            // Turn behind Pell and pass the fire on the stall side.
            const bend = clamp((z + 2.8) / 3)
            x = 1 + person.u + 3.2 * bend
            const angle = bend > 0 && bend < 1 ? 0.82 : 0
            person.angle = angle + ((beat + row * 5) % 30 >= 15 ? 0 : Math.PI)
            person.activity = 'Running errands'
        } else if (n === 3) {
            x = row < 3 ? -5 : 5
            z = -5 + (row % 3) * 3
            person.angle = x > 0 ? 1.46 : -1.46
            person.activity = 'Trading'
        } else if (n === 4) {
            x = row < 4 ? -4 + (row % 2 === 0 ? -1 : 1) : row === 4 ? 4 : -4
            z = row === 0 || row === 1 ? 4 : row < 4 ? 7 : -10
            tool = row < 2 ? 5 : row < 4 ? 4 : 1
            person.angle = row % 2 === 0 ? Math.PI / 2 : -Math.PI / 2
            person.activity = tool === 4 ? 'Sparring' : tool === 5 ? 'Smithing' : 'Chopping'
        } else {
            x = row % 2 === 0 ? 5 : -5
            z = row < 2 ? 5 : row < 4 ? -9 : -15
            tool = row < 4 ? 1 : 0
            person.angle = row < 2 ? 0 : Math.PI
            person.activity = tool ? 'Chopping' : 'Guarding'
            if (tool === 1 && Math.floor(beat + row * 7) % 54 === 38) {
                const tree = world.trees[(row % 2 === 0 ? 2 : 0) + (row < 2 ? 0 : 1)]
                if (
                    row !== 1 &&
                    tree &&
                    tree.until + 4 < t &&
                    swingTime(t, i) % 1 >= impact &&
                    swingTime(t, i) % 1 < impact + 0.16
                ) {
                    tree.until = t + 17
                }
            }
        }
    } else {
        const path = person.path
        const end = path.length - 1
        const range = i % 19 === 0 ? end : Math.min(end, 5 + (i % 23))
        const period = 2 * range + 12
        const clock = (beat + person.phase) % period
        let d = end - Math.max(0, range - Math.abs(clock - range))
        const elapsed = t - call
        const joins = i % 5 === 0 || end < 38
        if (joins && elapsed >= 0 && elapsed < 37) {
            const before = (call / beatSec + person.phase) % period
            const at = end - Math.max(0, range - Math.abs(before - range))
            const meet = Math.min(at, 2 + (i % 9))
            const approach = Math.max(meet, at - elapsed * 5)
            const release = clamp((elapsed - 18) / 19)
            d = approach + (d - approach) * release
            dance = d === meet
        }
        const j = Math.floor(d)
        const p = path[j] ?? 0
        const q = path[j + 1] ?? p
        x = east(p) + (east(q) - east(p)) * (d - j)
        z = south(p) + (south(q) - south(p)) * (d - j)
        const gap = Math.min(
            Math.max(Math.abs(x + 4) - 1, Math.abs(z - 7)),
            Math.max(Math.abs(x) - 3, Math.abs(z - 4) - 3),
        )
        const scatter = Math.min(clamp((17 - d) * 0.61, 1.38, 6.3), 2 * Math.max(0, gap - 0.86))
        x += person.u * scatter
        z += person.v * scatter
        if (d < end && !dance) {
            walk = 1
            person.angle = Math.atan2(east(q) - east(p), south(q) - south(p)) + (clock < range ? Math.PI : 0)
            person.activity = 'On the road'
        } else {
            person.angle = Math.atan2(station.x - x, station.z - z)
            person.activity = dance ? 'Dancing' : station.verb
            if (!dance) {
                tool = station.verb === 'Chop' ? 1 : station.verb === 'Mine' ? 2 : station.verb === 'Fish' ? 3 : 0
                if (
                    tool === 1 &&
                    clock > range * 2 + 7 &&
                    station.until + 5 < t &&
                    swingTime(t, i) % 1 >= impact &&
                    swingTime(t, i) % 1 < impact + 0.16
                ) {
                    station.until = t + 17
                }
                if (station.verb === 'Light' && station.until + 5 < t) {
                    station.until = t + 18
                }
            }
        }
    }
    if (tool === 1) {
        const tree = n < 0 ? station : world.trees[(x > 0 ? 2 : 0) + (z < 0 ? 1 : 0)]
        if (tree && tree.until > t && tree.until < t + 16.76) {
            tool = 0
            person.activity = 'Stacking logs'
        }
    }
    if (n >= 0 && walk === 0 && t - call < 8) {
        tool = 0
        person.angle = Math.atan2(world.horn.x - x, world.horn.z - z)
        person.activity = 'Cheering'
        dance = true
    }
    a.x = x
    a.z = z
    a.y = world.land.height(x, z)
    person.moving = walk > 0
    person.load =
        !tool && !dance && walk && (n === 2 || i % 9 === 0) ? (person.style === 4 ? 3 : 1 + (Math.floor(i / 6) % 3)) : 0
    person.tool = tool
    person.step = walk * s * 0.69
    person.left =
        tool === 3
            ? -1.17 + s * 0.12
            : tool
              ? -1.42 + 0.91 * s
              : dance
                ? -2.21 + s * 0.68
                : walk
                  ? -person.step
                  : -0.61 - s * 0.49
    person.right = dance ? -2.3 - s * 0.61 : tool ? -0.65 : person.step
    if (dance) {
        person.angle += 0.72 * s
    }
}
function town(world: World, query: URLSearchParams) {
    const spawn = places.find((p) => p.id === query.get('region')) ?? places[0]
    if (!spawn) {
        throw new Error('No spawn')
    }
    const hero = thing(spawn.x, 0, spawn.z, 0.38, 2.16, 'You', 'Dance', 'Reliable boots. Good enough.')
    const { land } = world
    let route: number[] = []
    let progress = 0
    let next: Thing | undefined
    let until = -1
    let action: Thing | undefined
    const pack = cargo()
    const state = {
        hero,
        time: 0,
        angle: Math.PI - spawn.yaw,
        yaw: spawn.id === 'town' ? 0.11 : spawn.yaw,
        pitch: spawn.id === 'town' ? 0.14 : spawn.id === 'frost' ? 0 : 0.345,
        distance: spawn.id === 'town' ? 6.2 : spawn.id === 'frost' ? 17 : 14,
        altitude: 0,
        flight: !(query.has('skip') || query.has('region')),
        count: clamp(Number(query.get('people') || 1200) || 1, 1, limit),
        area: region(hero.x, hero.z),
        line: '',
        end: 0,
        pop: '',
        rise: -1,
        call: -100,
        bag: pack.bag,
        pack,
        dance: -1,
        walking: false,
        tool: 0,
        step: 0,
        people: crowd(world),
        destination: -1,
        sound: (_name: string) => {},
        lastStep: 0,
        started: 0,
        lastHit: -1,
        hits: new Splats(),
        target: hero,
        weather: 0,
        shift: query.has('night') ? 90 : 0,
    }
    function tell(line: string) {
        state.line = line
        state.end = state.time + 3.4
    }
    function learn(line: string, item: number, xp: number) {
        if (item >= 0 && !pack.add(item, 1, state.area === 0)) {
            tell('All twelve places are full.')
            return
        }
        tell(line)
        state.pop = `+${xp}`
        state.rise = state.time
    }
    function finish(o: Thing) {
        const t = state.time
        switch (o.verb) {
            case 'Blow': {
                state.call = t
                state.sound('horn')
                tell('The market answers your call.')
                break
            }
            case 'Chop': {
                if (o.until < t) {
                    o.until = t + 17
                }
                learn('You cut a log.', 4, 12)
                break
            }
            case 'Fish': {
                learn('You land a silver bream.', 5, 18)
                state.sound('water')
                break
            }
            case 'Mine': {
                learn('You pry out a lump of star ore.', 6, 14)
                break
            }
            case 'Smith': {
                if (pack.take(6)) {
                    learn('You hammer out a brooch.', 7, 24)
                } else {
                    tell('Needs ore. Try the red hills.')
                }
                break
            }
            case 'Trade': {
                if (pack.take(4)) {
                    learn('A log for an apple. Fair enough.', 8, 4)
                } else {
                    tell('Bring a log for an apple.')
                }
                break
            }
            case 'Light': {
                o.until = t + 24
                learn('A very small inferno.', -1, 8)
                break
            }
            case 'Enter': {
                o.until = t + 8
                tell('Mind the low beams.')
                break
            }
            case 'Climb': {
                hero.x = 5
                hero.z = -19
                state.altitude = 8
                state.distance = 16
                state.pitch = 0.53
                state.yaw = Math.PI
                tell('Tap the ground to climb down.')
                break
            }
            case 'Greet': {
                state.sound('horn')
                tell('Cairnback bows. Very slowly.')
                o.until = t + 6
                break
            }
            case 'Dance': {
                state.dance = t + 5
                break
            }
            default: {
                tell(o.note)
                break
            }
        }
    }
    function walk(x: number, z: number, target?: Thing, via: [number, number][] = []) {
        if (state.altitude > 0) {
            hero.x = 5
            hero.z = -16
            state.altitude = 0
            state.distance = 10
            state.pitch = 0.39
        }
        action = undefined
        state.dance = -1
        state.tool = 0
        next = target
        let start = index(hero.x, hero.z)
        route = [start]
        for (const [a, b] of via) {
            land.flood(start)
            route.push(...land.route(a, b, start).slice(1))
            start = route.at(-1) ?? start
        }
        land.flood(start)
        route.push(...land.route(Math.round(x), Math.round(z), start).slice(1))
        if (target?.verb === 'Greet') {
            route = land.route(2, -40, start)
            state.yaw = 0
            state.pitch = 0.17
            state.distance = 16
        }
        if (target?.verb === 'Climb') {
            route = land.route(5, -16, start)
        }
        if (target?.verb === 'Enter') {
            target.until = state.time + 90
            route = land.route(Math.round(x), Math.round(z) - 2, start)
        }
        progress = 0
        state.destination = route.at(-1) ?? -1
        state.walking = route.length > 1
    }
    function use(o: Thing) {
        if (o.verb === 'Look at') {
            tell(o.note)
        } else if (o.verb === 'Talk to') {
            const p = state.people.find((a) => a.target === o)
            if (p) {
                p.speech = state.time + 3.2
                tell(`${o.name} · ${p.activity}`)
            }
        } else if (o === hero) {
            state.dance = state.time + 5
        } else if (o.verb === 'Chop' && o.until > state.time) {
            tell('Give it a minute. Or less.')
        } else {
            walk(o.x, o.z, o)
        }
    }
    // Leave Nell and Pell at their work. The rest of town settles around the
    // lamplighter's space in identity order. Runners may pass through on the tick.
    const occupied = new Uint8Array(land.blocked.length)
    const offsets: number[] = []
    for (let i = 0; i <= 28; i++) {
        for (let dx = -i; dx <= i; dx++) {
            for (let dz = -i; dz <= i; dz++) {
                if (Math.max(Math.abs(dx), Math.abs(dz)) === i) {
                    offsets.push(index(dx, dz) - index(0, 0))
                }
            }
        }
    }
    function settle(a: Thing) {
        const i = index(a.x, a.z)
        if (occupied[i] === 0) {
            occupied[i] = 1
            a.x = east(i)
            a.z = south(i)
            return
        }
        for (const offset of offsets) {
            const j = i + offset
            if (occupied[j] === 0 && Math.abs(east(j) - a.x) < 29) {
                occupied[j] = 1
                a.x = east(j)
                a.z = south(j)
                return
            }
        }
    }
    let lastExchange = -1
    function update(t: number, dt: number) {
        state.time = t
        const beat = t / beatSec
        const cadence = pack.shoulder ? 1 : pack.stride > 0 ? 3 : 2
        if (route.length > 0) {
            const before = Math.floor(progress)
            progress = Math.min(route.length - 1, progress + (dt * cadence) / beatSec)
            if (cadence === 3) pack.stride = Math.max(0, pack.stride - (Math.floor(progress) - before))
            const j = Math.floor(progress)
            const p = route[j] ?? 0
            const q = route[j + 1] ?? p
            const dx = east(q) - east(p)
            const dz = south(q) - south(p)
            hero.x = east(p) + dx * (progress - j)
            hero.z = south(p) + dz * (progress - j)
            if (p !== q) {
                state.angle = Math.atan2(dx, dz)
            }
            if (progress === route.length - 1) {
                route.length = 0
                state.destination = -1
                if (next) {
                    state.angle = Math.atan2(next.x - hero.x, next.z - hero.z)
                    action = next
                    const v = action.verb
                    state.started = t
                    state.lastHit = -1
                    state.target = action
                    state.tool = v === 'Chop' ? 1 : v === 'Mine' ? 2 : v === 'Smith' ? 5 : v === 'Fish' ? 3 : 0
                    until = t + (state.tool ? 1.8 : 0)
                    next = undefined
                }
            }
        }
        if (action && state.tool && state.tool !== 3) {
            const hit = Math.floor((t - state.started) / cycle - impact)
            if (hit > state.lastHit && hit < 2) {
                state.lastHit = hit
                state.sound('axe')
                if (hit === 1 && state.tool === 1) {
                    action.until = t + 17
                }
            }
        }
        if (action && until <= t) {
            finish(action)
            action = undefined
            state.tool = 0
        }
        state.walking = route.length > 0
        if (Math.floor(beat * cadence) !== state.lastStep) {
            state.lastStep = Math.floor(beat * cadence)
            if (state.walking) {
                state.sound('step')
            }
        }
        state.step = state.walking ? (pack.shoulder ? 0.445 : 0.73) * Math.sin(beat * Math.PI * cadence) : 0
        const area = region(hero.x, hero.z)
        if (area === 0 && state.area !== 0) pack.loose.fill(0)
        state.area = area
        hero.y = land.height(hero.x, hero.z) + state.altitude
        occupied.set(land.blocked)
        occupied[index(hero.x, hero.z)] = 1
        for (let z = 1; z <= 7; z++) occupied.fill(1, index(-2, z), index(4, z))
        for (let i = 0; i < state.count; i++) {
            const person = state.people[i]
            if (!person) {
                continue
            }
            act(person, i, t, state.call, world)
            const a = person.target
            if (i >= 2 && !person.moving) {
                settle(a)
                a.y = land.height(a.x, a.z)
                if (person.role < 0 && person.tool) {
                    const dx = person.job.x - a.x,
                        dz = person.job.z - a.z
                    person.angle = Math.atan2(dx, dz)
                    if (dx * dx + dz * dz > 2.01) {
                        person.tool = 0
                        person.activity = 'Waiting'
                    }
                }
            }
        }
        const exchange = Math.floor(t / cycle - impact)
        if (exchange > lastExchange) {
            lastExchange = exchange
            const contact = (exchange + impact) * cycle
            const defender = state.people[parries(contact, 16) ? 16 : 22]
            if (
                state.count > 22 &&
                defender?.tool === 4 &&
                state.people[16]?.tool === 4 &&
                state.people[22]?.tool === 4
            ) {
                // A clean block every third exchange. The other guards give way.
                state.hits.add(defender.target, exchange % 3 === 1 ? 0 : 1 + (exchange % 8), contact)
            }
        }
    }
    return { state, update, tell, use, walk, finish }
}
export type Town = ReturnType<typeof town>
export function game(world: World, query: URLSearchParams) {
    const base = town(world, query)
    const west = westRoad(world, base)
    return { ...base, west, walk: west.walk, use: west.use, update: west.update }
}
export type Game = ReturnType<typeof game>
