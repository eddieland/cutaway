import type { Stage } from '../beasts/well.ts'
import { finishes } from '../beasts/road.ts'
import type { Finish } from '../beasts/road.ts'
import { beatSec } from '../clock.ts'
import { bout, builds } from '../combat/bout.ts'
import type { Bout, Build, Order, Style } from '../combat/bout.ts'
import type { Town } from '../life.ts'
import { clamp } from '../mesh.ts'
import { fightBeat } from '../sound/bout.ts'
import type { Note } from '../sound/mix.ts'
import { thing } from '../world.ts'
import type { Thing, World } from '../world.ts'
import { braid, bush, coins, fibre, fish, logs, roll, truffle, wick } from './cargo.ts'
import {
    basket, dawn, deliver, deliveries, evening, isDelivery, isRun, keeper, lodgings, nextCut, orderFor, runs, supplied,
    supper, transfer,
} from './lodge.ts'
import type { Delivery, Run } from './lodge.ts'
import { needs, neighbors, offer } from './residents.ts'
import { floor, foot, fork, liftAngle, ropeHeight, shell } from './places.ts'

const ticks = { cut: 9, bind: 8, raise: 6, climb: 6, down: 6, gather: 6, ride: 10, listen: 3, hew: 100 }
type Work = keyof typeof ticks | Delivery | Run
function duration(job: Work) {
    if (isRun(job)) return runs[job].interval * (runs[job].count + Number(job === 'boards'))
    return isDelivery(job) ? deliveries[job].ticks : ticks[job]
}
type Spot = [number, number]
type Way = 'tree' | 'jig' | 'fork' | 'lodge' | 'trail' | 'echo' | 'home' | 'load' | 'market' | Run | 'hew' | 'baker'
const destinations: Record<Exclude<Way, 'load'>, Spot> = {
    coppice: [-26, -11], cast: [-5, 22], boards: [-5, 5], hew: [-9, 0], baker: [0, 3],
    tree: [-5, 5], jig: [-9, 0], fork: [fork, 0], lodge: [foot, 0], trail: [foot, 0], echo: [foot, 0],
    market: [0, 3], home: [-1, 2],
}
export function westRoad(world: World, town: Town) {
    const { state, tell } = town
    const { hero, pack, bag } = state
    const { land } = world
    const height = land.height(foot, 0)
    const deck = height + floor
    const oak = world.trees[0]
    const deadwood = world.trees.find((o) => o.x === -26 && o.z === -12)
    const pool = world.pools.find((o) => o.x === -5)
    const chest = thing(foot - 2.2, height, -3.69, 0.76, 1, 'Mira’s chest', 'Open', 'Dry as a bone.')
    const jig = thing(-9, 0, -1, 1.46, 1.4, 'Binding jig', 'Bind at', 'Two logs. One strip of bark for the knots.')
    const lodge = thing(foot - 1.3, height, 0, 2.9, 5.6, 'West lodge', 'Visit', 'The landing is a storey up.')
    const latch = thing(shell, land.height(shell, 0), 0, 1.1, 2.45, 'Fen latch', 'Watch', 'It hears every loose rung.')
    const load = thing(0, 0, 0, 1.9, 0.64, 'Ladder', 'Shoulder', 'Bound with a double turn.')
    world.objects.push(jig, lodge, latch)
    const residents = neighbors(state, land)
    const inn = lodgings()
    const data = {
        inn,
        wellStage: 0 as Stage, well: 'dry' as 'dry' | 'water' | 'carried' | 'fitted',
        east: 'ruts' as Finish, dug: false, baked: false,
        met: false, open: false, roof: false, resting: false, cleared: false, fell: false,
        build: 'Pure' as Build, style: 'Blade' as Style, ground: null as Spot | null,
        purses: needs.map((n): number => n.budget), filled: [false, false],
    }
    let buyer = -1
    let opening = -100
    let drawer: 'put' | 'take' | undefined
    let way: Way | undefined
    let work: Work | undefined
    let pulleyAt = -100
    let start = 0
    let step = 0
    let twisted = false
    let lit = -100
    let fight: Bout | undefined
    let order: Order = 'wait'
    const turns: Order[] = []
    let ended = -100
    let lastHit = -100
    let enemyHit = -100
    let battle = (_notes: Note[]) => {}
    const near = (x: number, z: number, r = 1.1) => Math.hypot(hero.x - x, hero.z - z) <= r
    const greeting = () => !data.met && near(0, 4, 1.5) && state.count > 1
    const market = () => Math.hypot(hero.x + 1, hero.z - 2) <= 8
    const atFork = () => !data.cleared && !data.open && near(fork, 0, 1.5)
    const outside = () => data.open && !data.roof && near(foot, 0, 2)
    const tending = () => work === 'stack' || work === 'chowder'
    const isOpen = () => outside() && inn.stage === 3
    const at = (place: Run | 'hew') => near(...destinations[place], 0.5)
    const canHew = () => data.open && inn.stage === 2 && !data.ground && !pack.shoulder &&
        !!bag[0] && nextCut('boards', bag, inn) === undefined
    const ready = () => (bag[logs] ?? 0) >= 2 && Boolean(bag[fibre])
    function camera(yaw: number, pitch: number, distance: number) {
        Object.assign(state, { yaw, pitch, distance, flight: false })
    }
    function place(x: number, z: number, y = land.height(x, z)) {
        Object.assign(hero, { x, z, y })
    }
    function ground(at: Spot | null) {
        data.ground = at
        load.name = data.open ? 'Oak bar' : 'Ladder'
        load.note = data.open ? 'An oak bar for Mira’s door.' : 'Bound with a double turn.'
        const i = world.objects.indexOf(load)
        if (i >= 0) world.objects.splice(i, 1)
        if (at) {
            load.x = at[0]
            load.z = at[1]
            load.y = land.height(...at)
            world.objects.push(load)
        }
    }
    function drop() {
        if (!pack.shoulder || fight || work) return
        stop()
        pack.shoulder = false
        ground([Math.round(hero.x), Math.round(hero.z)])
        state.sound('lower')
        tell(data.open ? 'Bar down. Both hands free.' : 'Ladder down. Both hands free.')
    }
    function take() {
        if (!data.ground || !near(...data.ground) || pack.shoulder) return
        ground(null)
        pack.shoulder = true
        data.fell = false
        if (data.style === 'Bow') data.style = 'Blade'
        state.sound('lift')
    }
    function stop() {
        way = undefined
        work = undefined
        buyer = -1
        state.tool = 0
        town.walk(hero.x, hero.z)
    }
    function startEvening() {
        const sky = (state.time + state.shift) % 180
        if (!inn.nightRate && evening(sky)) inn.nightRate = (dawn - sky) / (16 * 60)
    }
    // Each cut lands independently. The binding and the lift commit on their last tick.
    function begin(task: Work) {
        data.resting = false
        work = task
        step = 0
        start = state.time
        state.started = start
        twisted = false
        if (isRun(task)) {
            state.angle = task === 'coppice' ? Math.PI : 0
            const target = task === 'cast' ? pool : task === 'coppice' ? deadwood : oak
            if (target) state.target = target
            state.tool = task === 'cast' ? 3 : 1
        }
        if (isDelivery(task)) {
            if (inn.stage === 0) startEvening()
            place(foot, 0)
            state.angle = -Math.PI / 2
            state.sound('lower')
        }
        if (task === 'cut' && oak) {
            data.fell = false
            state.angle = 0
            state.target = oak
            state.tool = 1
        }
        if (task === 'bind' || task === 'hew') {
            state.angle = Math.PI
            state.target = jig
            state.tool = 5
        }
        if (task === 'raise' || task === 'climb') {
            camera(-0.93, 0.19, 10.7)
            state.angle = -Math.PI / 2
            state.sound('lift')
        }
        if (task === 'gather') {
            camera(-1.16, 0.31, 5.7)
            state.angle = -Math.PI / 2
        }
        if (task === 'ride') {
            camera(1.3, 0.23, 9)
            state.angle = Math.PI / 2
            state.sound('lift')
        }
        if (task === 'listen') state.sound('echo')
    }
    function guarded(x: number, z: number) {
        return !data.open && !data.cleared && hero.x > shell && x <= shell &&
            Math.abs(z) <= 3 && (hero.x > fork || Math.abs(hero.z) <= 3)
    }
    const loadBeyondLatch = () => Boolean(data.ground && guarded(...data.ground))
    function go(to: Way) {
        if (fight || work || data.roof) return
        drawer = undefined
        if (isRun(to)) {
            if (!data.open || pack.shoulder || !bag[runs[to].tool]) return
            if (pack.full()) {
                tell('The bag’s full. Leave something behind first.')
                return
            }
        }
        const point = to === 'load' ? data.ground : destinations[to]
        if (!point) return
        const via: Spot[] = []
        if (to === 'trail' || to === 'echo') {
            if (!atFork() || (to === 'echo' && data.build !== 'Pure')) return
            const z = to === 'trail' ? -9 : 4
            via.push([fork, z], [shell - 7, z], [shell - 7, 0])
        }
        if ((to === 'lodge' || to === 'load') && guarded(...point)) {
            if (to === 'load' && atFork()) tell('Your ladder is beyond the latch. Choose a way around.')
            else go('fork')
            return
        }
        if ((to === 'fork' || to === 'lodge') && hero.x > -15) via.push([-15, 0])
        if (to === 'cast' && hero.x < -19) via.push([-15, 0], [0, 15])
        if (to === 'lodge' && hero.z > 18) via.unshift([0, 15])
        if (to === 'cast') camera(1.04, 0.32, 7.1)
        else if (to === 'coppice') {
            startEvening()
            camera(-0.46, 0.43, 8)
        }
        else if (to === 'tree' || to === 'boards') camera(-1.85, 0.47, 7.5)
        else if (to === 'jig' || to === 'hew') camera(-2.48, 0.72, 6.5)
        else if (to === 'market' || to === 'baker') camera(0.11, 0.14, 6.2)
        else if (to === 'home') camera(1.28, 0.27, 9)
        else camera(-1.28, 0.22, 9.4)
        buyer = -1
        way = to
        town.walk(...point, undefined, via)
    }
    function arrive(to: Way) {
        way = undefined
        switch (to) {
            case 'coppice': case 'boards': case 'cast':
                if (!at(to) || !bag[runs[to].tool] || pack.shoulder || nextCut(to, bag, inn) === undefined) break
                if (pack.full()) tell('No room in the bag.')
                else begin(to)
                break
            case 'hew':
                if (at('hew') && canHew()) begin('hew')
                else tell('Bring four logs and bark fibre to the jig.')
                break
            case 'baker':
                buyer = 2
                state.angle = 1.89
                break
            case 'tree':
                if (!bag[0] || pack.shoulder) tell('You need the hatchet and both hands.')
                else if (ready() || (data.open && (bag[logs] ?? 0) >= 2)) tell('You have enough timber.')
                else if (pack.full()) tell('Twelve places full. Free a place in the bag.')
                else if (oak && oak.until > state.time) tell('Let the oak grow back first.')
                else if (oak && near(oak.x, oak.z, 1.5)) begin('cut')
                break
            case 'jig':
                if (data.open || data.ground || pack.shoulder) tell('One ladder will do.')
                else if (!ready() || !bag[0]) tell('Bring your hatchet, two logs and bark fibre.')
                else if (near(jig.x, jig.z)) begin('bind')
                break
            case 'market':
                data.met = true
                buyer = data.open ? data.filled.findIndex((done) => !done) : 0
                state.angle = buyer === 1 ? 1.89 : -1.8
                break
            case 'home':
                camera(0, 0.2, 10)
                break
            case 'fork':
                state.angle = -Math.PI / 2
                camera(-1.04, 0.22, 9.6)
                state.sound('nip')
                break
            case 'load':
                take()
                break
            default:
                state.angle = -Math.PI / 2
                if (data.open) faceHouse()
                else camera(-0.94, 0.23, 12.5)
        }
    }
    function faceHouse() {
        state.angle = -1.02
        camera(-1.29, 0.1, 13.2)
    }
    function finishRun(task: Run) {
        const item = nextCut(task, bag, inn)
        if (item !== undefined && pack.add(item, 1, task === 'boards')) {
            state.sound(task === 'cast' ? 'water' : item === fibre ? 'split' : 'axe')
        }
        if (nextCut(task, bag, inn) === undefined || pack.full()) {
            if (nextCut(task, bag, inn) !== undefined) tell('The bag’s full. Make room to carry the rest.')
            else {
                const tree = task === 'boards' ? oak : task === 'coppice' ? deadwood : undefined
                if (tree) tree.until = state.time + 17
            }
            work = undefined
            state.tool = 0
        }
    }
    // One extra fish on a tight line. The unattended cast still lands its fish.
    const taut = () => work === 'cast' && step % runs.cast.interval >= runs.cast.interval - 5 && !twisted
    function workTick(task: Work) {
        if (isRun(task)) {
            if (task === 'cast' && step % runs.cast.interval === runs.cast.interval - 5) state.sound('echo')
            if (step % runs[task].interval === 0) {
                finishRun(task)
                twisted = false
            }
            return
        }
        if (task === 'hew' && step % 5 === 1) state.sound('peg')
        if (isDelivery(task)) {
            if (step < duration(task)) {
                if (tending() && (step <= 6 || step > duration(task) - 6)) state.sound('rung')
                else if (step % 8 === 1) state.sound(task === 'chowder' ? 'water' : 'peg')
                return
            }
            work = undefined
            if (outside() && deliver(task, inn, pack)) {
                state.sound(inn.stage === 3 ? 'ring' : 'lamp')
                if (inn.stage === 3) {
                    inn.nightRate = 0
                    opening = state.time
                    world.objects.push(chest)
                }
                faceHouse()
            }
            return
        }
        if (task === 'cut' && step % 3 === 0) {
            const item = (bag[logs] ?? 0) < 2 ? logs : fibre
            if (!pack.add(item, 1, true)) {
                tell('Twelve places full. Free a place in the bag.')
                work = undefined
            } else {
                state.sound(item === logs ? 'axe' : 'split')
                if (ready() || (data.open && (bag[logs] ?? 0) >= 2)) {
                    if (oak) oak.until = state.time + 17
                    work = undefined
                } else if (pack.full()) {
                    tell('Twelve places full. Free a place in the bag.')
                    work = undefined
                }
            }
        } else if (task === 'bind' && step % 2 === 1) state.sound('peg')
        else if (task === 'raise') state.sound(step === 1 ? 'lower' : step === 6 ? 'lamp' : 'peg')
        else if (task === 'climb' || task === 'down') state.sound('rung')
        else if (task === 'gather' && step === 3) state.sound('echo')
        else if (task === 'ride') state.sound('pulley')
        if (step < duration(task) && work) return
        state.tool = 0
        work = undefined
        switch (task) {
            case 'hew': case 'bind':
                if (task === 'hew' ? !canHew() || !at('hew') :
                    !ready() || !bag[0] || pack.shoulder || data.ground || data.open) return
                pack.take(logs, task === 'hew' ? runs.boards.count : 2)
                pack.take(fibre)
                pack.shoulder = true
                data.fell = false
                if (data.style === 'Bow') data.style = 'Blade'
                state.sound('lift')
                state.angle = -Math.PI / 2
                camera(-2.41, 0.58, 6.3)
                break
            case 'listen':
                go('echo')
                break
            case 'raise':
                pack.shoulder = false
                data.open = true
                removeLatch()
                lit = state.time
                faceHouse()
                place(foot, 0)
                break
            case 'climb':
                data.roof = true
                place(foot - 3, 0, deck)
                camera(-1.38, 0.14, 6.4)
                break
            case 'down':
                data.roof = false
                place(foot, 0)
                faceHouse()
                break
            case 'gather':
                camera(-1.38, 0.14, 6.4)
                if (pack.add(twisted ? braid : wick)) state.sound('split')
                else tell('No free place. The wicks are still on the line.')
                break
            case 'ride':
                data.roof = false
                place(-16, 1)
                state.sound('lower')
                go('home')
                break
        }
    }
    function workPose(task: Work, u: number) {
        if (task === 'raise') {
            hero.x = foot + Math.max(0, 1.83 * Math.sin(liftAngle(u)))
            state.step = Math.sin(4 * Math.PI * u) * 0.31
        }
        if (task === 'hang' || task === 'balance') {
            const v = clamp(Math.min(u, 1 - u) * 6)
            place(foot - 0.87 * v, -1.91 * v)
            state.step = v === 1 ? 0 : 0.51 * Math.sin(v * 2 * Math.PI)
        }
        // The long jobs use the same six ticks up and down as a visit to the roof.
        if (task === 'climb' || task === 'down' || tending()) {
            const elapsed = Math.min(u, 1 - u) * duration(task)
            const v = tending() ? clamp(elapsed / 6) : task === 'climb' ? u : 1 - u
            place(foot - v - 2 * clamp((v - 0.8) * 5), 0, height + floor * clamp(v * 1.25))
            state.angle = -Math.PI / 2
            state.step = Math.sin(v * 6 * Math.PI) * 0.54
            if (tending() && elapsed > 6) {
                const turn = clamp((elapsed - 6) / 3)
                place(foot - 3 - turn * 1.78, -0.99 * turn, deck)
                state.angle = -(1 + turn) * Math.PI / 2
                state.step = 0.5 * Math.sin(turn * 2 * Math.PI)
            }
        }
        if (task === 'gather') {
            const reach = clamp(Math.min(u, 1 - u) * 4.5)
            place(foot - 3 - 2.79 * reach, reach * 1.73, deck)
            state.step = reach === 1 ? 0 : Math.sin(6 * Math.PI * u) * 0.56
        }
        if (task === 'ride') {
            const x = foot - 2 + 37 * u
            place(x, 1, (ropeHeight(x) - 2.18) * clamp((1 - u) * 7))
        }
    }
    function challenge() {
        if (!atFork() || fight || (pack.shoulder && data.style === 'Bow')) return
        turns.length = 0
        fight = bout(data.style, data.build, 'Fen latch', 750)
        order = 'wait'
        ended = -100
        start = state.time
        camera(-0.44, 0.24, 9)
        battle(fightBeat(fight))
    }
    function removeLatch() {
        const i = world.objects.indexOf(latch)
        if (i >= 0) world.objects.splice(i, 1)
    }
    function leave() {
        fight = undefined
        state.tool = 0
        latch.x = shell
        latch.y = land.height(shell, 0)
        place(fork, 0)
        camera(-1.04, 0.22, 9.6)
    }
    function combat(g: Bout) {
        const beat = (state.time - start) / beatSec
        if (ended >= 0) {
            if (state.time - ended < 1.7) return
            leave()
            if (data.fell) {
                place(0, 4)
                camera(0, 0.2, 11)
            }
            return
        }
        if (beat >= g.tick + 1) {
            const food = g.left.food
            turns.push(order)
            const result = g.step(order, 'wait')
            battle(fightBeat(g, result, 'wait', food !== g.left.food))
            order = 'wait'
            if (result.a.attempt || result.a.first) {
                lastHit = state.time
                state.hits.add(latch, result.a.damage, state.time)
            }
            if (result.b.attempt) {
                enemyHit = state.time
                state.hits.add(hero, result.b.damage, state.time)
            }
            if (!g.left.hp || !g.right.hp) {
                ended = state.time
                data.fell = !g.left.hp
                if (data.fell) pack.fall()
                else {
                    data.cleared = true
                    removeLatch()
                }
            }
        }
        const approach = clamp(beat / 2)
        const x = fork - approach * (g.left.tile - 0.5)
        place(x, 0)
        latch.x = shell + approach * (6.5 - g.right.tile)
        latch.y = land.height(latch.x, 0)
        state.angle = -Math.PI / 2
        state.tool = data.style === 'Blade' ? 4 : data.style === 'Bow' ? 6 : 5
    }
    function turn(next: Order) {
        if (fight && ended < 0 && next !== 'Bow' && next !== 'Blade' && next !== 'Spark') {
            order = order === next ? 'wait' : next
        }
    }
    function pay(i: number) {
        if (!data.open || !market() || data.filled[i] || !needs[i]) return
        const bid = offer(i, bag)
        const cash = data.purses[i] ?? 0
        if (!bid || cash < bid.price || !pack.take(bid.item, bid.amount)) return
        // Every delivery frees at least one place, even if these are your first coins.
        const { price } = bid
        pack.add(coins, price, true)
        data.purses[i] = cash - price
        data.filled[i] = true
        tell(needs[i].name + ' paid ' + price + ' coins.')
        buyer = -1
        state.sound('ring')
    }
    function walk(x: number, z: number, target?: Thing) {
        if (fight || data.roof || work) return
        buyer = -1
        way = undefined
        if (guarded(x, z)) {
            go('fork')
            return
        }
        town.walk(x, z, target)
    }
    function openChest() {
        drawer = pack.places() === 4 && inn.chest.some(Boolean) ? 'take' : 'put'
    }
    function use(o: Thing) {
        if (fight || data.roof || work) return
        if (o === chest && isOpen()) {
            openChest()
            return
        }
        if (o === chest || data.open && o === state.people[keeper]?.target) {
            go('lodge')
            return
        }
        const i = o === world.lantern ? 0 : state.people.findIndex((p) => p.target === o)
        if (i === 0 && !data.met) {
            go('market')
            return
        }
        if (i === 0 || i === 1) {
            if (market()) {
                data.met = true
                buyer = data.filled[i] ? -1 : i
                if (data.filled[i]) tell(i ? 'Pell has bread in the oven.' : 'Nell has the night lamps burning.')
            } else go('market')
        } else if (o === world.horn && (pack.shoulder || hero.x < -20)) {
            tell('The horn is back in the square.')
        } else if (o === jig) go(data.open && inn.stage === 2 ? 'hew' : 'jig')
        else if (o === load) go('load')
        else if (o === latch) go('fork')
        else if (o === lodge) go('lodge')
        else if (pack.shoulder && ['Chop', 'Mine', 'Fish', 'Smith', 'Climb', 'Dance'].includes(o.verb)) {
            tell(data.open ? 'Set the bar down to free both hands.' : 'Set the ladder down to free both hands.')
        } else if (data.open && inn.stage === 0 && o === deadwood) go('coppice')
        else if (data.open && inn.stage === 2 && !data.ground && o === oak && nextCut('boards', bag, inn) !== undefined) go('boards')
        else if (data.open && inn.stage >= 1 && o === pool && nextCut('cast', bag, inn) !== undefined) go('cast')
        else if (o === oak && data.met && (!data.open ? !ready() : !data.filled[1] && (bag[logs] ?? 0) < 2)) {
            go('tree')
        } else {
            if (!['Talk to', 'Look at', 'Dance'].includes(o.verb)) {
                way = undefined
                buyer = -1
            }
            town.use(o)
        }
    }
    function update(t: number, dt: number) {
        // Give the keeper her first evening. Only the sky slows, until opening or dawn.
        // A player passing through without offering fuel keeps the ordinary town day.
        if (inn.nightRate) {
            state.shift = (state.shift + 180 - dt * (1 - inn.nightRate)) % 180
            if (!evening(t + state.shift)) inn.nightRate = 0
        }
        town.update(t, dt)
        if (data.resting) {
            place(foot - 3.18, -1.57, deck)
            state.angle = -1.84
        } else if (data.roof) place(foot - 3, 0, deck)
        if (way && !state.walking) arrive(way)
        if (fight) combat(fight)
        if (work) {
            const beat = (t - start) / beatSec
            workPose(work, clamp(beat / duration(work)))
            while (work && step + 1 <= beat) {
                step++
                workTick(work)
            }
        }
        if (!outside() || state.walking) drawer = undefined
        if (inn.served && !evening(t + state.shift)) inn.served = false
        residents(data, lit, greeting(), opening, tending() || data.resting)
    }
    function act(action: string) {
        if (fight) {
            if (action === 'leave' && ended < 0) leave()
            return
        }
        if (action === 'haul' && taut()) {
            twisted = true
            finishRun('cast')
            return
        }
        if (work === 'gather' && action === 'twist' && step >= 3 && step < 5) {
            twisted = true
            state.sound('ring')
        }
        if (work || way || (state.walking && action === 'stop')) {
            if ((!work || work === 'cut' || work === 'bind' || work === 'hew' || isRun(work)) && action === 'stop') stop()
            if (way && action === 'drop') drop()
            return
        }
        if (isDelivery(action)) {
            if (outside() && !data.ground && supplied(action, inn, pack)) begin(action)
            return
        }
        if (action.startsWith('move-') && drawer && isOpen()) {
            if (transfer(inn, pack, Number(action.slice(5)), drawer === 'take')) state.sound('lower')
            else tell('No room in the bag.')
            return
        }
        switch (action) {
            case 'coppice': case 'boards': case 'cast':
                if (data.open && !data.roof && nextCut(action, bag, inn) !== undefined &&
                    (action === 'cast' ? inn.stage === 1 || inn.stage === 3 : action === 'boards' ? inn.stage === 2 : inn.stage === 0)) go(action)
                break
            case 'hew': if (canHew()) go('hew'); break
            case 'pulley':
                if (!market() || state.walking || data.well !== 'carried' || !pack.take(bush)) break
                data.well = 'fitted'
                pulleyAt = state.time
                state.sound('pulley')
                tell('Rigger · A perfect fit. Listen to the town well now.')
                break
            case 'truffle':
                if (!market() || state.walking || !data.dug || data.baked || !pack.take(truffle)) break
                pack.add(roll, 1, true)
                data.baked = true
                state.sound('ring')
                tell('Pell · I’ll bake it under the loaf to catch the drips. Take a warm roll.')
                break
            case 'baker': if (data.open && inn.stage === 1 && !pack.shoulder) go('baker'); break
            case 'order':
                if (buyer !== 2 || !market() || !data.open || inn.stage !== 1 || (bag[roll] ?? 0) >= 2) break
                if (!pack.buy(2, basket)) tell((bag[coins] ?? 0) < basket ? 'Pell needs nine coins.' : 'Make room for two rolls.')
                else {
                    buyer = -1
                    state.sound('ring')
                }
                break
            case 'chest': if (isOpen()) openChest(); break
            case 'put': case 'take':
                if (isOpen()) drawer = action === 'take' ? 'take' : 'put'
                break
            case 'shut': drawer = undefined; break
            case 'sleep':
                if (!isOpen()) break
                inn.bed = !inn.bed
                state.sound('rung')
                tell(inn.bed ? 'Mira · I’ll keep this bed for you. You’ll wake here.' : 'Mira · Back to your own bed, then.')
                break
            case 'meal':
                if (!isOpen()) break
                if (pack.buy(1, supper)) {
                    state.sound('ring')
                    tell('A warm roll in your bag.')
                } else tell((bag[coins] ?? 0) < supper ? 'Mira · You’re short ' + (supper - (bag[coins] ?? 0)) + 'c. I buy bream at dusk.' : 'No room in the bag.')
                break
            case 'serve':
                if (!isOpen() || inn.served || !evening(state.time + state.shift) || !pack.take(fish, 2)) break
                pack.add(coins, 8, true)
                inn.served = true
                state.sound('ring')
                tell('Mira · Eight coins. That’ll feed both of them.')
                break
            case 'talk': case 'home': go(action === 'talk' ? 'market' : 'home'); break
            case 'tree': case 'jig': if (!data.open || action === 'tree') go(action); break
            case 'lodge': go('lodge'); break
            case 'load': go('load'); break
            case 'drop': drop(); break
            case 'long': go('trail'); break
            case 'listen': if (atFork() && data.build === 'Pure') begin('listen'); break
            case 'fight': challenge(); break
            case 'style':
                data.style = data.style === 'Blade' ? pack.shoulder ? 'Spark' : 'Bow' : data.style === 'Bow' ? 'Spark' : 'Blade'
                break
            case 'build':
                data.build = data.build === 'Pure' ? 'Half' : data.build === 'Half' ? 'Round' : 'Pure'
                break
            case 'raise': if (pack.shoulder && !data.open && near(foot, 0)) begin('raise'); break
            case 'climb': if (outside() && !pack.shoulder) begin('climb'); break
            case 'ride': case 'gather': case 'down':
                if (data.roof) {
                    if (action === 'gather' && pack.full()) tell('Free a place in the bag before cutting.')
                    else begin(action)
                }
                break
            case 'sell': pay(buyer); break
            case 'next':
                buyer = buyer === 1 ? 0 : 1
                state.angle = buyer ? 1.89 : -1.8
                break
            case 'rest':
                if (data.roof) {
                    data.resting = !data.resting
                    if (data.resting) camera(0.12, 0.15, 4.25)
                    else camera(-1.38, 0.14, 6.4)
                    state.sound('rung')
                }
                break
        }
    }
    function snapshot(clock = true) {
        // Replay the orders against the same dice. A resolved fall is already final.
        const fallen = fight && !fight.left.hp
        const x = fallen ? 0 : fight ? fork : work === 'ride' ? foot - 3 : hero.x
        const z = fallen ? 4 : fight ? 0 : hero.z
        return { data, x, z, bag, stride: pack.stride, loose: pack.loose, shoulder: pack.shoulder, way, work, step, twisted,
            duel: fight && ended < 0 ? { turns, order } : undefined,
            buyer, yaw: state.yaw, pitch: state.pitch, distance: state.distance,
            time: clock ? (state.time + state.shift) % 180 : undefined }
    }
    function restore(json: string) {
        const s = JSON.parse(json) as ReturnType<typeof snapshot>
        if (!s?.data || !Number.isFinite(s.x) || !Number.isFinite(s.z) || Math.max(Math.abs(s.x), Math.abs(s.z)) > 70 ||
            !Array.isArray(s.bag) || !Array.isArray(s.loose) || s.loose.length !== s.bag.length ||
            (s.bag.length !== bag.length && s.bag.length !== bush && s.bag.length !== truffle && s.bag.length !== roll) ||
            (s.data.wellStage !== undefined && ![0, 1, 2].includes(s.data.wellStage)) ||
            (s.data.well !== undefined && !['dry', 'water', 'carried', 'fitted'].includes(s.data.well)) ||
            (s.data.east !== undefined && !finishes.includes(s.data.east)) ||
            !Array.isArray(s.data.purses) || !Array.isArray(s.data.filled) ||
            typeof s.time !== 'number' || ![s.time, s.yaw, s.pitch, s.distance].every(Number.isFinite) ||
            !s.loose.every((n) => Number.isSafeInteger(n) && n >= 0) ||
            !s.bag.every((n, i) => Number.isSafeInteger(n) && n >= 0 && n >= (s.loose[i] ?? 0))) return
        if (s.stride !== undefined && (!Number.isInteger(s.stride) || s.stride < 0 || s.stride > 60)) return
        // Older visits predate the roll, truffle or axle bush. Never renumber the cargo.
        const oldLength = s.bag.length
        while (s.bag.length < bag.length) {
            s.bag.push(0)
            s.loose.push(0)
        }
        if (s.data.inn) {
            const { stage, chest, nightRate } = s.data.inn
            if (!Number.isFinite(nightRate) || nightRate < 0 || nightRate > 1) return
            if (!Number.isInteger(stage) || stage < 0 || stage > 3 || (!s.data.open && stage > 0) ||
                !Array.isArray(chest) || chest.length !== oldLength ||
                !chest.every((n) => Number.isSafeInteger(n) && n >= 0)) return
            while (chest.length < bag.length) chest.push(0)
            Object.assign(inn, s.data.inn)
        }
        Object.assign(data, s.data, { inn })
        pack.stride = s.stride ?? 0
        ground(data.ground)
        if (data.open || data.cleared) removeLatch()
        if (inn.stage === 3) world.objects.push(chest)
        pack.shoulder = s.shoulder
        bag.splice(0, bag.length, ...s.bag)
        pack.loose.splice(0, bag.length, ...s.loose)
        place(s.x, s.z, data.roof ? deck : land.height(s.x, s.z))
        camera(s.yaw, s.pitch, s.distance)
        state.shift = s.time
        buyer = s.buyer
        state.angle = s.x < -8 ? -Math.PI / 2 : Math.PI
        if (s.duel && atFork()) {
            challenge()
            for (const move of s.duel.turns) {
                turns.push(move)
                fight?.step(move, 'wait')
            }
            order = s.duel.order
            start = state.time - turns.length * beatSec
        } else if (s.work && (Object.hasOwn(ticks, s.work) || isRun(s.work) || isDelivery(s.work))) {
            begin(s.work)
            step = s.step
            twisted = s.twisted
            start = state.time - step * beatSec
        } else if (s.way) {
            if (s.way === 'trail' || s.way === 'echo') {
                // Continue round the bend on the same side, never backtrack through the claw.
                way = s.way
                const z = way === 'trail' ? -9 : 4
                const via: Spot[] = []
                if (s.x > shell - 7) via.push([Math.round(s.x), z], [shell - 7, z])
                if (s.x >= shell - 7) via.push([shell - 7, 0])
                town.walk(foot, 0, undefined, via)
            } else go(s.way)
        }
    }
    function wake(first = false) {
        if (first) {
            data.met = data.open = true
            removeLatch()
            state.shift = 54
            lit = 0
        } else if (!inn.bed || inn.stage !== 3 || work || way || data.roof || pack.shoulder) return
        place(foot, 0)
        buyer = -1
        faceHouse()
    }
    return {
        act, update, walk, use, data, latch, groundLoad: load, near, greeting, market, atFork, ready, loadBeyondLatch, outside, canHew, wake, taut,
        get drawer() { return drawer },
        get atPulley() {
            return !state.walking && !state.flight && state.time - pulleyAt < 3.4
        },
        get atStove() {
            if (!work || !tending()) return 0
            const elapsed = (state.time - start) / beatSec
            return clamp((Math.min(elapsed, duration(work) - elapsed) - 4) / 5)
        },
        get fitting() { return work === 'hang' && step >= 5 },
        get tending() { return tending() },
        save: (clock = true) => JSON.stringify(snapshot(clock)), restore, turn,
        setAudio(fn: typeof battle) { battle = fn },
        get buyer() { return buyer },
        get way() { return way },
        get work() { return work },
        get step() { return step },
        get progress() {
            if (!work) return 0
            const elapsed = (state.time - start) / beatSec
            if (!isRun(work)) return clamp(elapsed / duration(work))
            const { item, count, interval } = orderFor(work, inn)
            const bark = work === 'boards'
            const done = Math.min(bag[item] ?? 0, count) + Number(bark && !!bag[fibre])
            return clamp((done + (elapsed % interval) / interval) / (count + Number(bark)))
        },
        get lit() { return state.time - lit },
        get fight() { return fight },
        get order() { return order },
        get hit() { return state.time - lastHit },
        get enemyHit() { return state.time - enemyHit },
        get down() { return fight && !fight.left.hp ? clamp((state.time - ended) * 1.9) : 0 },
        get twisted() { return twisted },
        get bells() { return builds[data.build].bells },
    }
}
