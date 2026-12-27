import { grip } from '../combat/grip.ts'
import { sleeve, fragments, pose, tools } from '../actors.ts'
import { blueBody, measure, playerBody, nellBody, visitorBody } from '../bodies.ts'
import { feathers, fenLatch, kilnRam, maltRook, pincer } from '../combat/quarry.ts'
import { Contacts } from '../contact.ts'
import { freight, onShoulder } from '../freight.ts'
import { Lights } from '../lights.ts'
import { fabric } from '../materials.ts'
import { label, still } from '../menus/roll.ts'
import { clamp, Mesh } from '../mesh.ts'
import { impact, period, Rig } from '../motion.ts'
import { renderer, View } from '../renderer.ts'
import type { Batch } from '../renderer.ts'
import { beat } from '../skills/cut.ts'
import { bead, cap, pole, sleeper, stem } from '../skills/wharf.ts'
import { Splats } from '../splats.ts'
import { wardrobe, detailAt } from '../wardrobe.ts'
import { tree, fire } from '../wild.ts'
import { thing } from '../world.ts'
import { bellwick, ferry, sail, shore, wheel } from './harbor.ts'
import type { Passage, Result } from './passage.ts'
import { sites, trees } from './shore.ts'
import type { Walker, Site } from './shore.ts'

const coats = [0xe17020, 0x2854c1, 0x8a4698, 0x17856a] as const

function model(b: Batch, x: number, y: number, z: number, yaw: number, size: number, tilt = 0, age = 0) {
    const i = b.size++ * 12
    b.data[i] = x
    b.data[i + 1] = y
    b.data[i + 2] = z
    b.data[i + 3] = yaw
    b.data[i + 4] = size
    b.data[i + 5] = tilt
    b.data[i + 6] = 1
    b.data[i + 7] = age
}

function courier(count: number) {
    const m = sleeve(count)
    // The seal on the post bag belongs to the courier, even under borrowed sleeves.
    m.dye = 0
    m.bone = m.part = 0
    m.surface = fabric.plank
    m.tube([-0.17, 1.47, -0.13], [0.15, 1.02, -0.16], 0.041, 0.042, 0x8a4c28)
    m.box(0.055, 0.98, -0.19, 0.48, 0.35, 0.22, 0x6c341a, 0.95)
    m.box(0.055, 1.03, -0.3, 0.49, 0.21, 0.045, 0xd59143)
    m.box(0.055, 1.13, -0.24, 0.37, 0.14, 0.075, 0xfff0bf)
    m.tri([-0.165, 1.13, -0.327], [0.055, 0.98, -0.33], [0.275, 1.13, -0.327], 0xffedba)
    m.tube([0.055, 1, -0.33], [0.055, 1, -0.37], 0.066, 0.066, 0xd12516, 8)
    return m
}

export function scene(canvas: HTMLCanvasElement, ink: CanvasRenderingContext2D, p: Passage, w: Walker) {
    const view = new View()
    const gpu = renderer(canvas, view)
    const field = new Contacts()
    const lights = new Lights()
    const rig = new Rig()
    const far = gpu.upload(bellwick())
    const land = gpu.upload(shore())
    const pine = gpu.upload(tree(0, true), 12)
    const yellow = gpu.upload(tree(2, true), 12)
    const disk = gpu.upload(wheel(), 1)
    const hull = gpu.upload(ferry(), 1)
    const sheet = gpu.upload(sail(), 1)
    const staff = gpu.upload(pole(true), 2)
    const carried = gpu.upload(onShoulder(pole(true)), 1)
    const stump = gpu.upload(stem(), 1)
    const drop = gpu.upload(bead(), 2)
    const mushroom = gpu.upload(cap(), 1)
    const roost = [0, 1, 2].map((i) => gpu.upload(sleeper(i), 1))
    const oven = gpu.upload(fire(), 1)
    const chips = gpu.upload(fragments(1), 1)
    const log = new Mesh()
    log.tube([-0.8, 0, 0], [0.8, 0, 0], 0.119, 0.104, 0xe19646)
    const wood = gpu.upload(log, 12)
    const heroes = [0, 1, 2].map((n) => gpu.upload(courier(n), 1))
    const kit = gpu.upload(tools(), 1)
    const bow = gpu.upload(grip(true), 2)
    const rod = gpu.upload(grip(false), 1)
    const crowd = wardrobe(gpu, 10)
    const cargo = [gpu.upload(freight(1), 1), gpu.upload(freight(2), 1)]
    const riders = [measure(4, 1), blueBody, measure(6, 1)]
    const passengers = new Float32Array(3)
    const skipper = measure(7, 6)
    let helm = 0
    const greeters = Array.from({ length: 4 }, (_, i) => measure(9 + i, i === 3 ? 6 : 1))
    const arrivals = new Float32Array(greeters.length)
    let nell = 0
    let load = 0
    function onBoard(i: number) {
        return p.installed && !state.away && (i === 0 ? p.booked('roll') : i === 1 ? p.booked('shafts') : p.sold.scale)
    }
    function detail(x: number, z: number, depth: boolean) {
        const d = Math.hypot(x - view.x, z - view.z, 1 - view.y)
        const px = (2.46 * view.f) / d
        return depth ? clamp((px - 68) / 20) : detailAt(px)
    }
    const bird = gpu.upload(maltRook(), 1)
    const wing = gpu.upload(feathers(), 2)
    const ram = gpu.upload(kilnRam(), 2)
    const shell = gpu.upload(fenLatch(), 1)
    const claw = gpu.upload(pincer(), 2)
    const props = [
        pine,
        yellow,
        disk,
        hull,
        sheet,
        staff,
        stump,
        drop,
        mushroom,
        ...roost,
        chips,
        wood,
        bird,
        wing,
        ram,
        shell,
        claw,
    ]
    const bodies = [...heroes, kit, bow, rod, carried, ...cargo]
    const splats = new Splats()
    const hero = thing(0, 0, 0, 1, 2, 'You', '', '')
    const target = thing(0, 0, 0, 1, 2, '', '', '')
    const cam = { x: 0, y: 1, z: 5, yaw: 0, pitch: 0.38, r: 10, zoom: 1 }
    const state = {
        site: undefined as Site | undefined,
        overview: false,
        yaw: 0,
        pitch: 0.38,
        zoom: 1,
        sailing: 0,
        opening: true,
        away: 0,
        fraction: 0,
        start: true,
    }
    function resize() {
        const scale = Math.min(1.5, devicePixelRatio)
        view.width = ink.canvas.width = canvas.clientWidth
        view.height = ink.canvas.height = canvas.clientHeight
        canvas.width = Math.round(view.width * scale)
        canvas.height = Math.round(view.height * scale)
    }
    // Resize the backing store in the draw pass to avoid a blank frame as a panel opens.
    let resized = false
    new ResizeObserver(() => {
        resized = true
    }).observe(canvas)
    resize()
    let time = 0
    let struck = -1
    let angle = 0
    let lift = 0
    let progress = 0
    let sx = 0
    let sy = 0
    let sz = 0
    let hx = 0
    let hz = 0
    let tx = 0
    let tz = 0
    let swing = 0
    let recoil = 0
    let poseId = 0
    let visitor = 0
    let tool = 0
    let moving = 0
    let fallen = 0
    let sunk = 0
    let elapsed = 0
    let beforeHero = 0
    let beforeFoe = 0
    let boatYaw = 0
    function camera(dt: number) {
        const f = p.game
        const small = view.width < 650
        const s = state.site
        const focused = Boolean(s && w.path.length === 0)
        const overview = state.overview
        const sailing = state.sailing > 0
        const wide = s === 'wheel' || s === 'boat'
        let x = w.x,
            y = 1.24,
            z = w.z - 1.42
        let pitch = state.pitch - (small ? 0 : 0.115),
            r = small ? 9 : 10,
            yaw = state.yaw,
            zoom = state.zoom * (small ? 1 : 0.85)
        // A glance past the broken wheel to the ferry. The first input takes the camera back.
        if (state.opening && !still.matches && time < 10) {
            const t = clamp(Math.min((time - 2.45) / 1.85, (10 - time) / 2.9))
            const glance = t * t * (3 - 2 * t)
            x += 1.65 * glance
            z -= 21 * glance
            y += 1.78 * glance
            pitch += (0.29 - pitch) * glance
            yaw = -0.045 * glance
        }
        if (overview) {
            x = 0
            z = 0
            y = 0
            pitch = 1.36
            yaw = 0
            r = 40
            zoom = (Math.min(view.width / 34, view.height / 30) * r) / Math.min(view.width * 1.22, view.height)
        } else if (sailing) {
            x = sx
            z = sz - 0.7
            y = 2.36
            r = small ? 9.5 : 12
            pitch = 0.24
            yaw = 0.47 - 0.21 * progress
            zoom = 1
        } else if (f) {
            const extra = f.right.home === 'Hoof' ? 1.4 : 0
            x = (hx + tx + extra) / 2 - fallen * 0.88
            z = tz
            y = 0.87
            pitch = 0.41
            yaw = 0.22
            r = 8
            zoom =
                (Math.min(view.height * (extra ? 0.139 : 0.185), view.width / (tx - hx + extra + 2.63)) * 8) /
                Math.min(view.width * 1.22, view.height)
        } else if (focused && s) {
            const a = sites[s]
            x = a.x
            z = a.z + 0.56
            y = wide ? 2.23 : 0.84
            pitch = wide ? 0.16 : 0.37
            yaw = wide ? 0.21 : s === 'cap' ? -0.94 : -0.58
            r = wide ? 10 : s === 'cap' || s === 'prize' || s === 'ram' ? 6.4 : 5.3
            if (s === 'wheel') {
                // Leave room above the spoke for the missing flag, below for the courier.
                y = 3.76
                r = Math.max(r, 16 * Math.min(1, (view.width * 1.22) / view.height))
            }
            zoom = 1
            if (s === 'prize' || s === 'ram' || s === 'rook' || s === 'latch') {
                x += 0.46
                yaw = 0.35
                r = 7.6
            }
            if (s === 'cap') {
                y = 1.39
            }
        }
        const n = state.start ? 1 : clamp(dt * (f ? 7 : 4.6))
        state.start = false
        cam.x += (x - cam.x) * n
        cam.y += (y - cam.y) * n
        cam.z += (z - cam.z) * n
        cam.r += (r - cam.r) * n
        cam.zoom += (zoom - cam.zoom) * n
        cam.pitch += (pitch - cam.pitch) * n
        cam.yaw += Math.atan2(Math.sin(yaw - cam.yaw), Math.cos(yaw - cam.yaw)) * n
        view.f = Math.min(view.width * 1.22, view.height) * cam.zoom
        view.orbit(cam.x, cam.y, cam.z, cam.yaw, cam.pitch, cam.r)
    }
    function pass(depth: boolean) {
        gpu.begin(time, 0.93, 0.19, cam.r, depth, state.overview ? 0 : 1)
        if (!depth) {
            lights.count = 0
            lights.add(view, -6, 1.3, -4, 1)
            lights.add(view, -3, 1.2, -0.8, 0.5)
            gpu.illuminate(lights, 0, 1)
            gpu.occlusion(field)
            gpu.draw(far)
        }
        gpu.draw(land)
        for (const [x, z] of trees) {
            if (!state.overview && view.obstructs(x, z, p.game ? 4 : 2.2, cam.r)) {
                continue
            }
            model(x % 3 === 0 ? yellow : pine, x, 0, z, z * 2, 0.73 + Math.abs(x % 4) * 0.08)
        }
        if (state.overview || !view.obstructs(-2, -6, 3.5, cam.r - 1)) {
            model(disk, -2, 4.21, -6, 0, 1, angle)
            if (p.installed) {
                model(staff, -2 + 0.94 * Math.sin(angle), 4.21 + 0.94 * Math.cos(angle), -6, 0, 1.15, angle)
            }
        }
        model(hull, sx, sy, sz, boatYaw, 1)
        if (p.installed || state.away < 1) {
            model(sheet, sx, sy, sz, boatYaw, 1)
        }
        if (p.pole && p.game) {
            model(staff, tz === 4 ? 0.5 : tx - 2.4, 0.05, tz + 0.8, 0, 1, 1.56)
        }
        model(stump, -3, 0, 4, 0, 1)
        const falling = p.job === 'stem' ? 1 - p.remaining / 5.4 : time % 1
        model(drop, -2.84, 0.74 - falling * 0.39, 4.57, 0, 0.86)
        model(mushroom, -10, 0, 4, 0, 1)
        const sleeping = roost[Math.min(p.flask.eyes, 2)]
        if (sleeping) {
            model(sleeping, -9.71, 3.41, 4, 0.71, 0.75)
        }
        if (p.job === 'cap') {
            model(
                drop,
                -8.52,
                2.33 - 1.76 * (1 - p.remaining / p.total),
                4.71,
                0,
                p.remaining <= p.total - p.flask.ripe ? 2.2 : 1.4,
            )
        }
        if (p.job && time - struck < 0.5) {
            model(chips, hx, 1, hz - 0.68, 0, 1, 0, time - struck)
        }
        for (let i = 0; i < p.cart; i++) {
            model(wood, -6, 0.59 + Math.floor(i / 4) * 0.21, -0.36 + (i % 4) * 0.25, 0.15, 1)
        }
        const f = p.game
        const at = f ? state.site : undefined
        const flap = at === 'rook' ? lift : 0.38 + Math.sin(time * 4) * 0.25
        const bx = at === 'rook' ? tx : 3
        const by = 0.12 - (at === 'rook' ? sunk * 0.48 : 0) + flap * 0.26 + Math.sin(time * 5) * 0.052
        model(bird, bx, by, 4, 0, 1, flap * 0.33 - (at === 'rook' ? sunk * 1.31 : 0))
        for (let i = -1; i <= 1; i += 2) {
            model(wing, bx, by + 0.91, 4 + i * (0.32 + 0.24 * flap), -i * 0.55, 1, 0.14 - flap * 1.55)
        }
        model(ram, (at === 'ram' ? tx : 9) + 1.58, 0.176, 3, 0, 0.126, at === 'ram' ? lift * 0.34 - sunk * 1.42 : 0)
        model(
            ram,
            (at === 'prize' ? tx : 9) + 1.58,
            0.176,
            -4,
            0,
            0.126,
            at === 'prize' ? lift * 0.34 - sunk * 1.42 : 0,
        )
        const cx = at === 'latch' ? tx + 0.3 : 4
        model(shell, cx, 0.08, -6, 0, 1, at === 'latch' ? -sunk * 1.28 : 0)
        const open = f?.beat !== undefined && f.beat > 0 && f.beat <= f.right.openUntil ? -0.56 : 0.12
        const big = f?.right.weapon === 'Crush'
        const raise = at === 'latch' ? lift : 0
        model(claw, cx - 0.27, 0.78, -6.51, 0, 0.85, open + (big ? 0 : raise))
        model(claw, cx - 0.26, 0.8, -5.44, 0, 1.16, open + (big ? raise * 1.56 : 0))
        for (const b of props) {
            gpu.draw(b, 2)
        }
        const outfit = heroes[f ? f.left.bells : p.build === 'Pure' ? 2 : p.build === 'Half' ? 1 : 0]
        const color = p.style === 'Blade' ? 0xe13519 : p.style === 'Bow' ? 0x109582 : 0x873cc2
        const yaw = f ? 1.57 : state.sailing ? -2.86 : w.yaw
        if (outfit) {
            pose(
                outfit,
                hx,
                hero.y,
                hz,
                yaw,
                color,
                0x404354,
                0xebae77,
                0x532f1f,
                poseId,
                0,
                0,
                (p.build === 'Round' ? 2 : 0) + tool * 4,
                17,
                f ? 2 : 1,
            )
            if (tool) {
                pose(
                    tool === 6 ? bow : tool === 7 ? rod : kit,
                    hx,
                    hero.y,
                    hz,
                    yaw,
                    color,
                    0x404354,
                    0xebae77,
                    0x532f1f,
                    poseId,
                    0,
                    0,
                    4 * tool,
                    17,
                )
            }
        }
        const pack = load === 5 ? carried : cargo[load - 1]
        if (pack) {
            pose(pack, hx, hero.y, hz, yaw, color, 0, 0, 0, poseId, 0, 0, 0, 17)
        }
        crowd.wear(1, detail(0, 0, depth), 0, 0, 0, -0.36, 0x258771, 0x49332e, 0xbc7e45, 0x67371a, nell, 0, 0, 0, 3, 1)
        crowd.wear(
            1,
            detail(7.37, -5.61, depth),
            7.37,
            0,
            -5.61,
            1.26,
            0x2f60b6,
            0x584f33,
            0xd29051,
            0x683a1f,
            visitor,
            0,
            0,
            6,
            23,
            2,
        )
        pose(bow, 7.37, 0, -5.61, 1.26, 0x2f60b6, 0x584f33, 0xd29051, 0x683a1f, visitor, 0, 0, 24, 23)
        // Keep the helmsman at the tiller on the empty run as well as the return.
        const helmX = sx - 2.27 * Math.cos(boatYaw)
        const helmZ = sz + 2.27 * Math.sin(boatYaw)
        crowd.wear(
            1,
            detail(helmX, helmZ, depth),
            helmX,
            sy,
            helmZ,
            boatYaw + 1.57,
            0x267860,
            0x49332e,
            0xbc7e45,
            0x67371a,
            helm,
            0,
            0,
            0,
            skipper.seed,
            0,
        )
        // Each booking empties one place on shore and fills a particular seat.
        for (let i = 0; i < 3; i++) {
            const aboard = onBoard(i)
            const u = i === 1 ? -1.96 : 1.05 + (i === 2 ? 0.97 : 0)
            const v = i === 1 ? 0.62 : -0.61
            const x = aboard
                ? sx + u * Math.cos(boatYaw) + v * Math.sin(boatYaw)
                : i === 0
                  ? -4.44
                  : i === 1
                    ? 6.2
                    : 5.5
            const z = aboard
                ? sz - u * Math.sin(boatYaw) + v * Math.cos(boatYaw)
                : i === 0
                  ? -1
                  : i === 1
                    ? -6.8
                    : -7.05
            crowd.wear(
                1,
                detail(x, z, depth),
                x,
                aboard ? sy : 0,
                z,
                aboard ? 0.16 : i === 2 ? -1.2 : 1.1,
                coats[i] ?? 0,
                0x483c4e,
                0xdb9057,
                0x33251b,
                passengers[i] ?? 0,
                0,
                0,
                0,
                i + 4,
                aboard ? 1 : i === 1 ? 2 : 0,
            )
        }
        if (p.installed && !state.sailing) {
            // The answering flag above Bellwick's pier.
            model(staff, 1.85, 1.02, -39, 0, 1.38)
            gpu.draw(staff, 2)
        }
        if (state.sailing) {
            // A coat on the pier for each arrival. The postmaster waits even for a solo crossing.
            for (let i = 0; i < 4; i++) {
                if ((i === 0 && !p.booked('roll')) || (i === 1 && !p.booked('shafts')) || (i === 2 && !p.sold.scale)) {
                    continue
                }
                const x = i % 2 === 0 ? -1.41 : 1.42
                const z = -38.6 - (i < 3 ? i : 0) * 1.46
                crowd.wear(
                    i === 3 ? 6 : 1,
                    detail(x, z, depth),
                    x,
                    0,
                    z,
                    0.2 * i,
                    i === 3 ? 0xf1e2bd : (coats[i] ?? 0),
                    0x303c49,
                    0xd8a57c,
                    0x59321b,
                    arrivals[i] ?? 0,
                    0,
                    0,
                    0,
                    9 + i,
                    1,
                )
            }
        }
        crowd.draw()
        for (const b of bodies) {
            gpu.draw(b, 1)
        }
        if (!depth) {
            model(oven, -6, 0.68, -4.12, 0, 0.64)
            gpu.flames(oven)
        }
    }
    function draw(dt: number) {
        if (resized) {
            resize()
            resized = false
        }
        time += dt
        const f = p.game
        progress = clamp(state.sailing / 9)
        const trip = state.sailing ? progress : state.away
        const sailTime = trip * trip * (3 - 2 * trip)
        sx = 1.59 - 1.59 * sailTime
        sz = -12.36 - 22 * sailTime
        sy = 0.047 * Math.sin(time * 2)
        boatYaw = state.sailing ? 1.55 * clamp(state.sailing / 2.4) : (p.installed ? -1 : 1) * 1.55 * clamp(trip * 4)
        if (p.installed) {
            angle += dt * 0.59
        }
        moving = w.path.length > 0 ? Math.sin(w.steps * 3.7) * 0.6 : 0
        hx = state.sailing ? sx - 0.77 * Math.cos(boatYaw) : w.x
        hz = state.sailing ? sz + 0.77 * Math.sin(boatYaw) : w.z
        hero.y = state.sailing ? sy : 0.035
        tool = p.job ? (p.job === 'bake' || p.job === 'bind' || p.job === 'wax' ? 5 : 1) : 0
        swing = p.job ? ((p.total - p.remaining) / (p.job === 'cap' ? beat : period)) % 1 : 0
        lift = 0
        if (f && state.site) {
            const site = sites[state.site]
            const phase = state.fraction
            const a = f.left,
                b = f.right
            const weight = clamp(phase / 0.44)
            const shift = weight * weight * (3 - 2 * weight)
            const left = f.beat ? beforeHero + (a.tile - beforeHero) * shift : a.tile
            const right = f.beat ? beforeFoe + (b.tile - beforeFoe) * shift : b.tile
            elapsed += dt
            fallen = a.hp ? 0 : clamp(elapsed * 2.86)
            sunk = b.hp ? 0 : clamp(elapsed * 2.86)
            recoil = clamp(1 - phase * 3)
            hx = site.x + left - 4 - ((p.last?.b.damage ?? 0) ? 0.18 * recoil : 0)
            tx = site.x + right - 4 - (p.last?.b.attempt ? 0.21 * recoil : 0)
            tz = hz = site.z
            tool = p.style === 'Blade' ? 4 : p.style === 'Bow' ? 6 : 7
            if (!p.verdict) {
                const span = b.home === 'Hoof' || b.weapon === 'Crush' ? 2 : 1
                lift = clamp(1 - (b.due - f.beat - phase) / span)
                swing =
                    a.due <= f.beat + 1 || p.order === 'answer'
                        ? phase * impact
                        : p.last?.a.attempt
                          ? clamp(impact + (phase * beat) / period)
                          : 0
                moving = weight * (1 - weight) * 2.3 * clamp(Math.abs(beforeHero - a.tile))
            }
            target.x = tx
            target.z = tz
        }
        if (!f) {
            fallen = 0
            sunk = 0
        }
        hero.x = hx
        hero.z = hz
        camera(dt)
        rig.count = 0
        const pieces = p.stock.wood + p.stock.sheaf
        load = p.pole ? 5 : pieces >= 4 ? 2 : pieces > 0 ? 1 : 0
        if (f || tool || state.sailing) {
            load = 0
        }
        poseId = rig.pose(moving, -moving, moving, tool, swing, time, 0, Math.abs(moving), load, playerBody)
        if (fallen) {
            hero.y += 0.2 * fallen
            rig.fall(fallen)
        }
        visitor = rig.pose(
            0,
            0,
            0,
            6,
            f?.guest?.due === (f?.beat ?? 0) + 1 ? state.fraction * impact : 0,
            time,
            0,
            0,
            0,
            visitorBody,
        )
        nell = rig.pose(0, 0.08, Math.sin(time * 2) * 0.34, 0, 0, time, 0, 0, 0, nellBody)
        for (let i = 0; i < 3; i++) {
            const aboard = onBoard(i)
            passengers[i] = rig.pose(
                0,
                0.1,
                0.25 * Math.cos(time * 2 + i),
                0,
                0,
                time + i,
                0,
                0,
                aboard ? 4 : 0,
                riders[i],
            )
        }
        helm = rig.pose(0, 0.12, 0.13, 0, 0, time, 0, 0, 0, skipper)
        if (state.sailing) {
            for (let i = 0; i < greeters.length; i++) {
                const wave = 0.76 * Math.sin(time * 4 + i) - 0.88
                arrivals[i] = rig.pose(0, 0.22, wave, 0, 0, time + i, 0, 0, 0, greeters[i])
            }
        }
        gpu.uploadRig(rig)
        field.x = -16
        field.z = -16
        field.pixels.fill(0)
        field.stamp(hx, hz, 0.26, 0.24, 0.47, 172)
        field.stamp(0, 0, 0.32, 0.3, 0.52, 160)
        pass(true)
        pass(false)
        ink.clearRect(0, 0, view.width, view.height)
        if (state.opening && time >= 3.7 && time < 7.4 && !still.matches && view.project(0, 8.5, -46)) {
            label(ink, 'Bellwick', view.sx, Math.max(92, view.sy), '#ffdf87')
        }
        if (f) {
            if (p.last?.a.ringing && elapsed < 0.59) {
                view.project(hx, 1.04, hz)
                ink.beginPath()
                ink.arc(view.sx, view.sy, 19 + elapsed * 74, 0, Math.PI * 2)
                ink.strokeStyle = p.last.a.first ? '#ffe089' : '#c9c7bd'
                ink.lineWidth = 4 - elapsed * 6
                ink.stroke()
            }
            if (f.guest) {
                view.project(7.37, 2.15, -5.61)
                label(ink, 'mudPie', view.sx, view.sy, '#c0ecff')
                if (p.last?.shot && elapsed < 0.19) {
                    view.project(7.37, 1.24, -5.61)
                    ink.beginPath()
                    ink.moveTo(view.sx, view.sy)
                    view.project(tx, 1.42, tz)
                    ink.lineTo(view.sx, view.sy)
                    ink.strokeStyle = '#ffeda7'
                    ink.lineWidth = 3
                    ink.stroke()
                }
            }
        } else if (w.path.length > 0) {
            const end = w.path[0]
            if (end && view.project(end.x, 0.02, end.z)) {
                ink.strokeStyle = '#ffe173'
                ink.lineWidth = 3
                ink.beginPath()
                ink.ellipse(view.sx, view.sy, 14, 6, 0, 0, Math.PI * 2)
                ink.stroke()
            }
        }
        splats.draw(ink, view, time)
    }
    function settle(result: Result) {
        elapsed = 0
        const site = state.site
        if (site) {
            beforeHero = hero.x - sites[site].x + 4
            beforeFoe = target.x - sites[site].x + 4
        }
        if (result.a.attempt || result.a.first) {
            splats.add(target, result.a.damage, time)
        }
        if (result.b.attempt) {
            splats.add(hero, result.b.damage, time)
        }
        if (result.shot) {
            splats.add(target, result.shot.damage, time + 0.11)
        }
    }
    function knock() {
        struck = time
    }
    return { view, state, draw, settle, knock }
}
