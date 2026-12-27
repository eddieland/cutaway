import { keeper } from './west/lodge.ts'
import { westView } from './west/render.ts'
import { beatSec, FrameClock } from './clock.ts'
import { figure, fragments, pose, tools } from './actors.ts'
import { playerBody } from './bodies.ts'
import { roadNotes, roadside } from './beasts/field.ts'
import { panel } from './beasts/panel.ts'
import { sow } from './beasts/road.ts'
import { carter } from './beasts/east.ts'
import { models } from './beasts/render.ts'
import { Contacts } from './contact.ts'
import { still } from './menus/roll.ts'
import { hud } from './hud.ts'
import { controls } from './input.ts'
import { index } from './land.ts'
import { game, limit } from './life.ts'
import { Lights } from './lights.ts'
import { clamp } from './mesh.ts'
import { Rig, maxRigs, swingTime, impact, period, parries, lampPose, shoulderLadder } from './motion.ts'
import { music } from './music.ts'
import { Quality, levels } from './quality.ts'
import { View, renderer } from './renderer.ts'
import type { Batch } from './renderer.ts'
import { isolate, poseName } from './studies/scene.ts'
import { tuft, pebble, verge } from './verge.ts'
import { detailAt, wardrobe } from './wardrobe.ts'
import { colossus, fire, stump, tree } from './wild.ts'
import type { Thing } from './world.ts'
import { westPanel } from './west/panel.ts'
import { remember } from './west/save.ts'
import { build } from './world.ts'

function surface(id: string) {
    const c = document.querySelector<HTMLCanvasElement>(id)
    if (!c) {
        throw new Error('Missing canvas')
    }
    return c
}
const canvas = surface('#land')
const ink = surface('#ink')
const view = new View()
const gpu = renderer(canvas, view)
const world = build()
const lights = new Lights()
const field = new Contacts()
const leaves = gpu.upload(tuft(), 729)
const rocks = gpu.upload(pebble(), 729)
const ground = gpu.landscape(world.land.paving)
const scenery = gpu.landscape(world.scenery)
const arch = gpu.upload(world.arch)
const watch = gpu.upload(world.watch)
const houses = world.houses.map((h) => ({
    walls: gpu.upload(h.wall),
    roof: gpu.upload(h.roof),
    door: gpu.upload(h.door),
    o: h.target,
}))
const people = gpu.upload(figure(3, true), 1)
const hands = gpu.upload(tools(), limit + 1)
const chips = gpu.upload(fragments(1), maxRigs)
const dust = gpu.upload(fragments(2), maxRigs)
const sparks = gpu.upload(fragments(4), maxRigs)
const rig = new Rig()
const rows = new Float32Array(limit)
const trees = [0, 1, 2, 3, 4].map((k) => gpu.upload(tree(k, false), world.trees.length))
const canopies = [0, 1, 2, 3].map((k) => gpu.upload(tree(k, true), world.trees.length))
const stumps = gpu.upload(stump(), world.trees.length)
const giant = gpu.upload(colossus(), 1)
const flames = gpu.upload(fire(), world.fires.length)
const query = new URLSearchParams(location.search)
const quality = new Quality()
quality.select(levels.findIndex((name) => name.toLowerCase() === query.get('quality')))
const townGame = game(world, query)
const { state } = townGame
const song = music(state)
const save = remember(townGame, query)
const play = roadside(world, townGame, query, (contest, result, ate) => {
    song.out.battle(roadNotes(contest, result, ate))
})
const west = westView(gpu, view, world, play)
const beasts = models(gpu, view, world, play)
play.west.setAudio((notes) => song.out.battle(notes))
const town = wardrobe(gpu, state.people)
const { hero } = state
state.sound = song.sound
const input = controls(canvas, view, world, play, song.unlock)
const paint = hud(ink, view, world, play, input.ui, song, gpu.counts, quality)
const notices = panel(ink, view, play, input.ui, song.unlock, () => song.out.clear())
const westMenu = westPanel(play, input.ui, song.unlock)
const clock = new FrameClock()
document.addEventListener('visibilitychange', () => {
    clock.pause()
    if (document.hidden && (play.fight || play.west.fight)) song.out.silence()
})
function resize() {
    canvas.width = ink.width = view.width = innerWidth
    canvas.height = ink.height = view.height = innerHeight
}
resize()
globalThis.addEventListener('resize', resize)
function instance(b: Batch, x: number, y: number, z: number, a: number, scale: number, fall: number, value: number) {
    const i = b.size++ * 12
    const d = b.data
    d[i] = x
    d[i + 1] = y
    d[i + 2] = z
    d[i + 3] = a
    d[i + 4] = scale
    d[i + 5] = fall
    d[i + 6] = value
}
// Tilt up over steep banks and curtain walls when the line to the player would go through them.
let lift = 0
function clearance(yaw: number, pitch: number, distance: number, dt: number) {
    const dx = -Math.sin(yaw)
    const dz = Math.cos(yaw)
    let needed = 0
    for (let d = 0.5; d < distance * Math.cos(pitch) + 0.5; d += 0.5) {
        const x = hero.x + d * dx
        const z = hero.z + d * dz
        const a = Math.abs(x)
        const b = Math.abs(z)
        let y = world.land.height(x, z)
        if (Math.abs(b - 19) < 2.17 && (Math.abs(a - 5) < 2.17 || Math.abs(a - 19) < 2.17)) {
            y = a < 8 ? 8.9 : 6.9
        } else if ((Math.abs(a - 19) < 0.75 && b > 4.65 && b < 19) || (Math.abs(b - 19) < 0.75 && a > 4.65 && a < 19)) {
            y = 4.9
        }
        // Returning from Ochre Reach, the blue awning can fill the
        // entire lens. Clear both rows as we pass through the market.
        if ((Math.abs(a - 7) < 1.9 && Math.abs(z - 1) < 1.56) ||
            (Math.abs(a - 8) < 1.9 && Math.abs(z + 5) < 1.56)) {
            y = Math.max(y, 2.85)
        }
        if (Math.abs(x - world.giant.x) < 4.6 && z > -57 && z < -43) {
            y = 15
        }
        needed = Math.max(needed, Math.atan2(y - hero.y - 0.52, d) - pitch)
    }
    lift = Math.max(needed, lift - dt * 1.8)
    return Math.min(pitch + lift, 1.46)
}
function strike(o: Thing, target: Thing, angle: number, tool: number, phase: number, t: number) {
    const age = (phase - impact) * period
    if (age < 0 || age > 0.31 || tool === 0 || tool === 3 || tool === 6) {
        return
    }
    const b = tool === 1 ? chips : tool === 2 ? dust : sparks
    const h = tool === 1 ? 0.79 : tool === 2 ? 0.42 : tool === 4 ? 1.35 : 1.17
    const reach = tool === 1 ? 0.86 : tool === 2 ? 0.94 : 1
    if (tool === 1) {
        target.shake = t - age
    }
    instance(b, o.x + Math.sin(angle) * reach, o.y + h, o.z + Math.cos(angle) * reach, angle, 1 - age * 2, 0, 1)
    b.data[b.size * 12 - 5] = age
}
let facing = Number.NaN
const lastAngle = new Float32Array(limit + 1).fill(Number.NaN)
const inertia = new Float32Array(limit + 1)
const trails = new Float32Array(limit + 1)
function garmentMotion(id: number, yaw: number, moving: boolean, dt: number) {
    const last = lastAngle[id] ?? yaw
    const delta = Number.isNaN(last) ? 0 : yaw - last
    const turn = Math.abs(delta) <= Math.PI ? delta : Math.atan2(Math.sin(delta), Math.cos(delta))
    inertia[id] = clamp((inertia[id] ?? 0) * Math.exp(-dt * 5) + turn, -1, 1)
    trails[id] = moving ? 1 : (trails[id] ?? 0) * Math.exp(-dt * 4.7)
    lastAngle[id] = yaw
}
function rigRadius(level: number) {
    return 14 + level * 3
}
// Keep the two porters, Mira and her guests clear of the equipment fade at the sill.
function atSill(i: number) {
    return i >= keeper - 2 && i <= keeper + 2 && play.west.data.open && hero.x < -42
}
function angleByte(angle: number) {
    return Math.round(((angle + 4) * 255) / 8)
}
// Reconsider attention five times a second. The coarse cells avoid comparing
// every face against all the other people, and the neck eases between samples.
const runners = new Int16Array(world.land.blocked.length)
const cells = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((z) => index(x, z) - index(0, 0)))
const attention = new Float32Array(limit + 1)
let nextLook = 0
let playerLook = 0
function passing(observer: Thing, yaw: number) {
    let target = hero
    let best = Math.min(16, (hero.x - observer.x) ** 2 + (hero.z - observer.z) ** 2)
    if (observer === hero || best > 4) {
        if (observer === hero) {
            best = 16
        }
        const center = index(observer.x * 0.4, observer.z * 0.4)
        for (const cell of cells) {
            const id = runners[center + cell] ?? 0
            if (!id) {
                continue
            }
            const o = state.people[id - 1]?.target
            if (!o || o === observer) {
                continue
            }
            const d = (o.x - observer.x) ** 2 + (o.z - observer.z) ** 2
            if (d < best) {
                best = d
                target = o
            }
        }
    }
    if (best >= 16 || best < 0.04) {
        return 0
    }
    const angle = Math.atan2(target.x - observer.x, target.z - observer.z) - yaw
    return Math.sin(angle) * clamp(0.64 + Math.cos(angle)) * clamp((16 - best) * 0.1)
}
function animate(t: number, swing: number, dt: number) {
    rig.count = 0
    const scan = t >= nextLook
    const tracking = 1 - Math.exp(-dt * 6)
    if (scan) {
        nextLook = t + 0.2
        runners.fill(0)
        for (let i = 0; i < state.count; i++) {
            const p = state.people[i]
            if (p?.moving) {
                runners[index(p.target.x * 0.4, p.target.z * 0.4)] = i + 1
            }
        }
        attention[0] = state.tool ? 0 : passing(hero, state.angle)
    }
    playerLook += ((attention[0] ?? 0) - playerLook) * tracking
    const dance = state.dance > t
    const { work } = play.west
    const load = play.west.data.resting ? 4 : work === 'raise' ? 7 : work === 'climb' || work === 'down' ? 8 :
        play.west.tending ? play.west.atStove < 0.55 ? 8 : 10 :
        work === 'ride' ? 9 : work === 'gather' || play.west.fitting || work === 'balance' ||
        work === 'bread' || work === 'peat' ? 10 : state.pack.shoulder && !play.fight?.wheel ? shoulderLadder : 0
    const phase = play.fight ? play.phase : play.west.fight ? Math.min(1, play.west.hit * 2.4) :
        work === 'raise' ? play.west.progress : ((t - state.started) / period) % 1
    // A loaded turn takes a little of the tick. Keep movement and combat on the clock.
    const delta = state.angle - facing
    facing = load === shoulderLadder && !state.tool && Number.isFinite(facing)
        ? state.angle - Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.exp(-dt * 12)
        : state.angle
    garmentMotion(0, facing, state.walking, dt)
    rig.pose(
        state.step,
        dance ? -2.2 + swing : -state.step,
        dance ? -2.2 - swing : state.step,
        state.tool,
        phase,
        t,
        inertia[0],
        trails[0],
        load,
        playerBody,
        playerLook,
        0,
        false,
        play.down || play.west.down,
    )
    if (!play.fight && !play.west.fight) {
        strike(hero, state.target, state.angle, state.tool, phase, t)
    }
    beasts.animate(rig, t)
    const radius = rigRadius(quality.level)
    for (let i = 0; i < state.count; i++) {
        const a = state.people[i]
        if (!a) {
            continue
        }
        rows[i] = a.step
        const o = a.target
        const r = (o.x - view.x) ** 2 + (o.z - view.z) ** 2 + (o.y - view.y) ** 2
        if (rig.count >= maxRigs || r > (atSill(i) ? 20 : a.tool ? 18 : radius) ** 2) {
            continue
        }
        const clock = swingTime(t, i) % 1
        const tool = a.tool === 4 && parries(t, i) ? 6 : a.tool
        garmentMotion(i + 1, a.angle, a.moving, dt)
        if (scan) {
            attention[i + 1] = tool || a.load === lampPose ? 0 : passing(o, a.angle)
        }
        a.look += ((attention[i + 1] ?? 0) - a.look) * tracking
        const point = !a.moving && a.speech > t - 1.6 ? 1 : 0
        rows[i] = rig.pose(
            a.step,
            a.left,
            a.right,
            tool,
            clock,
            t + i * 1.71,
            inertia[i + 1],
            trails[i + 1],
            a.load,
            a.body,
            a.look,
            point,
            a.style === 4,
        )
        const target = a.role < 0 ? a.job : (world.trees[(o.x > 0 ? 2 : 0) + (o.z < 0 ? 1 : 0)] ?? a.job)
        strike(o, target, a.angle, tool, clock, t)
    }
    gpu.uploadRig(rig)
}
function frame(ms: number) {
    if (document.hidden) {
        requestAnimationFrame(frame)
        return
    }
    const dt = clock.advance(ms)
    const t = clock.time
    quality.sample(Math.min(500, clock.elapsedMs))
    song.out.updateCaptions(t)
    for (const a of play.actors) a.still = still.matches
    play.update(t, dt)
    input.update(dt)
    song.update(Boolean(play.fight || play.west.fight))
    const arrival = state.flight ? clamp(t / 20) : 1
    if (arrival >= 1) {
        state.flight = false
    }
    const fly = (1 - arrival) ** 2 * (1 + arrival)
    let indoors = false
    for (const h of houses) {
        if (Math.abs(hero.x - h.o.x) < 2.4 && Math.abs(hero.z - h.o.z + 2.38) < 2.47) {
            indoors = true
        }
    }
    const focus = clamp((Math.hypot(hero.x - world.giant.x, hero.z - world.giant.z) - 9) / 14)
    const base = state.pitch + 0.487 * fly - 0.145 * (1 - focus)
    const distance = indoors ? 8 : state.distance + fly * 45 + (1 - focus) * 7
    const pitch = indoors ? 1.21 : state.flight || play.focus ? base : clearance(state.yaw, base, distance, dt)
    view.orbit(
        hero.x,
        hero.y + (indoors ? 1 : clamp(distance * 0.24, state.pack.shoulder ? 1.44 : 0, 2.76) + 2.25 * (1 - focus)),
        hero.z,
        state.yaw + fly * 0.533,
        pitch,
        distance,
    )
    view.f = Math.min(view.width * 1.52, view.height * 0.89)
    beasts.camera()
    west.camera()
    const phase = ((t + state.shift) * Math.PI) / 90
    const day = clamp(0.48 + Math.cos(phase) * 0.78)
    if (t > 32 && Math.floor(t / 74) !== Math.floor((t - dt) / 74)) {
        state.weather = 1
    }
    if (Math.floor((t + 52) / 74) !== Math.floor((t - dt + 52) / 74)) {
        state.weather = 0
    }
    animate(t, Math.sin((t * Math.PI) / beatSec), dt)
    scene(t, day, phase, distance, true)
    scene(t, day, phase, distance, false)
    paint(t, clock.elapsedMs, day)
    notices()
    westMenu(Boolean(play.fight || play.seen || play.destination))
    save()
    requestAnimationFrame(frame)
}

function placeTree(b: Batch, o: Thing, t: number) {
    const remain = o.until - t
    instance(
        b,
        o.x,
        o.y,
        o.z,
        o.x * 4.23,
        (o.h / 5.2) * clamp(-remain / 3 + 0.02, 0.02, 1) + (remain > 0 ? 0.87 : 0),
        remain > 0
            ? clamp((17 - remain) * 0.78) * 1.51
            : o === play.oak
              ? (play.actors[0]?.shake ?? 0) * 0.11
              : 0.043 * Math.sin((t - o.shake) * 36) * clamp(1 - (t - o.shake) * 3),
        0.84 + Math.abs(o.x % 7) * 0.046,
    )
}
function scene(t: number, day: number, phase: number, distance: number, depth: boolean) {
    const level = quality.level
    gpu.begin(t, day, phase, distance, depth, level)
    if (!depth) {
        lights.update(world, view, t, day)
        west.light(lights, t, day)
        gpu.illuminate(lights, state.area === 1 ? 0 : state.weather, level)
    }
    if (!depth && level > 0) {
        field.update(world, state)
        beasts.contacts(field)
        gpu.occlusion(field)
    }
    if (!depth && level === 2) {
        verge(world.land, view, leaves, rocks)
        gpu.draw(leaves, 2)
        gpu.draw(rocks, 2)
    }
    scenery()
    if (depth || !play.audience) {
        if (gpu.visible(0, 4, -19, 10)) gpu.draw(watch)
        if (gpu.visible(0, 4, -19, 5.6) && (depth || state.flight || !view.obstructs(0, -19, 3.2, distance))) {
            gpu.draw(arch)
        }
    }
    for (const h of houses) {
        const inside = Math.abs(hero.x - h.o.x) < 2.58 && Math.abs(hero.z - h.o.z + 2.38) < 2.58
        if (!gpu.visible(h.o.x, 3, h.o.z - 2.38, 5.4)) {
            continue
        }
        if (!depth && !inside && !state.flight && view.obstructs(h.o.x, h.o.z - 2.38, 3.1, distance)) {
            continue
        }
        gpu.draw(h.walls)
        if (depth || !inside) {
            gpu.draw(h.roof)
        }
        if (!inside && h.o.until < t) {
            gpu.draw(h.door)
        }
    }
    let fadingOak: Batch | undefined
    for (const o of world.trees) {
        const near = level > 0 && (o.x - view.x) ** 2 + (o.z - view.z) ** 2 < (level === 2 ? 31 : 21) ** 2
        const b = near ? (canopies[o.kind] ?? trees[o.kind]) : trees[o.kind]
        if (
            !b ||
            !gpu.visible(o.x, o.y + 2.3, o.z, 3.4) ||
            (!depth && view.obstructs(o.x, o.z, 2.45, play.audience ? 24 : distance))
        ) {
            continue
        }
        const remain = o.until - t
        if (remain > -1.6 && remain < 16.6) {
            instance(stumps, o.x, o.y, o.z, o.x * 4.23, 1, 0, 1)
        }
        if (remain > 0 && remain < 15.65) {
            continue
        }
        if (!depth && o === play.oak && play.oakOpacity < 1) {
            if (play.oakOpacity > 0) fadingOak = b
        } else {
            placeTree(b, o, t)
        }
    }
    for (const b of trees) {
        gpu.draw(b, 2)
    }
    for (const b of canopies) {
        gpu.draw(b, 2)
    }
    gpu.draw(stumps, 2)
    const g = world.giant
    if (gpu.visible(g.x, g.y + 9, g.z, 16)) {
        instance(
            giant,
            g.x,
            g.y + 0.2 * Math.sin(t * 2.8),
            g.z,
            0.21,
            0.8,
            g.until > t ? 0.105 * Math.sin((g.until - t) * 0.52) : 0,
            1,
        )
        gpu.draw(giant, 2)
    }
    if (!depth) {
        for (const o of world.fires) {
            if (t < o.until) {
                instance(flames, o.x, o.y, o.z, t * 2, 1 + Math.sin(t * 14 + o.x) * 0.17, 0, 1)
            }
        }
    }
    const swing = Math.sin((t * Math.PI) / beatSec)
    const dance = state.dance > t
    pose(
        people,
        hero.x,
        hero.y,
        hero.z,
        facing + (dance ? swing : 0),
        0x435d72,
        0x364057,
        0xe1ac7f,
        0x473326,
        -2,
        0,
        0,
        3 + 4 * state.tool,
    )
    const pixels = view.f * (level === 0 ? 1.54 : level === 1 ? 1.87 : 2.23)
    view.project(hero.x, hero.y + 1, hero.z)
    const stage = play.audience
    const repair = play.west.atPulley
    const wellView = stage?.site.id === 'well'
    const eastView = stage?.site === sow && (play.focus || (play.seen && !state.walking))
    const focusY = view.sy
    const focusDepth = view.depth
    for (let i = 0; i < state.count; i++) {
        const a = state.people[i]
        if (!a) {
            continue
        }
        const o = a.target
        if (
            // Keep the camera side of the ring clear, including packs and polearms.
            // Only the carter and occasional distant walkers cross the charge silhouette.
            (repair && Math.abs(o.x - 5) < 3 && Math.abs(o.z + 3) < 3) ||
            (wellView && (i % 53 || Math.abs(o.z + 13) < 10)) ||
            (eastView && i !== carter && (i % 29 || Math.abs(o.z) < 12)) ||
            (!depth && stage && o.z > hero.z + 0.3) ||
            !gpu.visible(o.x, o.y + 0.9, o.z, 1.26) ||
            (!view.project(o.x, o.y + 0.9, o.z) && !depth) ||
            view.depth > 82 ||
            (!depth &&
                stage && !(eastView && i === carter) &&
                (view.depth < focusDepth - 0.6 ||
                    (view.depth < focusDepth + 10 &&
                        Math.abs(view.sx - view.width / 2) * view.depth < (play.focus ? 3.75 : 4.2) * view.f))) ||
            (view.depth > 0 &&
                view.depth < focusDepth &&
                Math.abs(view.sx - view.width * 0.5) * view.depth < 0.52 * view.f &&
                Math.abs(view.sy - focusY) * view.depth < 1.29 * view.f) ||
            (Math.abs(hero.x - o.x) < 0.59 && Math.abs(hero.z - o.z) < 0.83)
        ) {
            continue
        }
        const range = (o.x - view.x) ** 2 + (o.z - view.z) ** 2 + (o.y - view.y) ** 2
        if (depth && range > (22 + level * 7) ** 2 && !state.flight) {
            continue
        }
        const row = rows[i] ?? a.step
        const posed = row < -1
        const meters = Math.sqrt(range)
        const px = pixels / meters
        const detail = depth ? clamp((px - 125) / 18) : atSill(i) && meters < 18 ? 1 : detailAt(px)
        const blend = posed ? clamp(1 - ((atSill(i) ? 20 : a.tool ? 18 : rigRadius(level)) - meters) * 0.5) : 0
        const propFade = Math.floor(blend * 7)
        const distant = !posed || blend > 0
        const angles = distant ? angleByte(a.step) * 65536 + angleByte(a.left) * 256 + angleByte(a.right) : a.right
        const tool = a.tool && posed ? a.tool : 0
        const load = posed ? a.load : 0
        if (tool) {
            const prop = beasts.props(i, hands)
            pose(prop, o.x, o.y, o.z, a.angle, 0, 0, 0, 0, row, a.left, a.right, a.hat + tool * 4, i + 1, 0, propFade)
        }
        town.wear(
            a.style,
            detail,
            o.x,
            o.y,
            o.z,
            a.angle,
            a.coat,
            a.pants,
            a.skin,
            a.hair,
            row,
            distant ? 8 + 2 * a.body.distant + blend : a.left,
            angles,
            tool,
            a.body.seed,
            tool ? 2 : a.mood,
            load,
            propFade,
        )
    }
    town.draw()
    west.draw(depth, people)
    beasts.draw(depth)
    beasts.player(people, hands)
    if (!depth || level > 0) {
        ground()
    }
    if (!depth) {
        gpu.draw(chips, 2)
        gpu.draw(dust, 2)
        gpu.draw(sparks, 2)
        if (fadingOak) {
            placeTree(fadingOak, play.oak, t)
            gpu.fade(fadingOak, play.oakOpacity)
        }
        gpu.flames(flames)
    }
}
if (poseName === 'quiet') {
    isolate(canvas)
    state.flight = false
}

requestAnimationFrame(frame)
