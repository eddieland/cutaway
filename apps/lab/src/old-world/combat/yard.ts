import { figure, fragments, pose, tools } from '../actors.ts'
import { text } from '../art.ts'
import { Contacts } from '../contact.ts'
import { beatSec } from '../life.ts'
import { Lights } from '../lights.ts'
import { wall } from '../masonry.ts'
import { fabric } from '../materials.ts'
import { clamp, dice, gold, Mesh, oak, timber } from '../mesh.ts'
import { bones, impact, period, Rig } from '../motion.ts'
import { renderer, View } from '../renderer.ts'
import type { Batch } from '../renderer.ts'
import { Splats } from '../splats.ts'
import { banner, door, house, lamp } from '../town.ts'
import { tree } from '../wild.ts'
import { thing } from '../world.ts'
import type { Blow, Bout, Fighter } from './bout.ts'
import { kilnRam, fenLatch, pincer, maltRook, feathers } from './quarry.ts'

const spacing = 1.29
const stone = (i: number) => (i - 3.5) * spacing
function scenery() {
    const m = new Mesh()
    m.part = 10
    m.quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], 0)
    m.surface = fabric.grass
    m.part = 11
    m.quad([-30, 0, -30], [30, 0, -30], [30, 0, 30], [-30, 0, 30], 0x868345)
    m.part = 0
    m.surface = fabric.plank
    for (let i = 0; i < 8; i++) {
        const x = stone(i)
        m.box(x, 0, 0, spacing - 0.022, 0.046, 1.4, i % 2 ? 0xbc9971 : 0xbda27e)
        for (const side of [-1, 1]) {
            m.box(x, 0.048, side * 0.62, 0.7, 0.008, 0.024, 0xf0d5a6)
            m.box(x, 0.048, side * 0.62, 0.09, 0.01, 0.07, 0xe9b663)
        }
    }
    for (const side of [-1, 1]) {
        m.at(side * 5.45, 0, -7)
        house(m, m, side === 1 ? 0x983b22 : 0x515767, side === 1 ? 3 : 1)
        m.at(side * 5.45, 0, -4.62)
        door(m)
        m.at(side * 7, 0, -11)
        wall(m)
    }
    m.at()
    for (const z of [-2.15, 2.85]) {
        m.surface = fabric.plank
        for (let i = -4; i <= 4; i++) {
            const x = i * 1.55
            const high = z < 0 ? 0.94 : 0.46
            m.box(x, 0, z, 0.17, high + 0.13, 0.17, timber)
            m.box(x, high + 0.13, z, 0.2, 0.095, 0.2, oak, 0.56)
            m.box(x, high + 0.22, z, 0.075, 0.05, 0.075, gold)
            if (i < 4) {
                m.box(x + 0.775, high - 0.18, z, 1.55, 0.145, 0.099, oak)
                m.box(x + 0.775, high - 0.37, z, 1.55, 0.095, 0.082, timber)
            }
        }
    }
    for (const s of [-1, 1]) {
        m.at()
        m.surface = fabric.plank
        m.box(s * 2.78, 0, -3.6, 0.12, 3.38, 0.12, timber)
        banner(m, s * 2.78, 1.34, -3.52, 1.62)
        m.at(s * 4.94, 0, -1.83)
        lamp(m)
        m.at(s * 5.42, 0, 0.2)
        for (let j = 0; j < 3; j++) {
            m.tube([0, 0.15, j * 0.75 - 0.77], [0, 1.14, j * 0.75 - 0.77], 0.12, 0.097, timber)
            m.tube([0, 1.14, j * 0.75 - 0.77], [0, 1.26, j * 0.75 - 0.77], 0.11, 0.055, gold)
        }
    }
    m.at()
    m.surface = fabric.grass
    const rand = dice(42)
    for (let i = 0; i < 380; i++) {
        const x = rand() * 15 - 7.5
        const z = rand() > 0.54 ? -rand() * 2.2 - 2.02 : rand() * 1.4 + 2.43
        const h = 0.08 + rand() * 0.18
        for (const s of [-1, 1]) {
            m.tri([x, 0, z], [x + 0.08 * s, 0, z], [x + 0.12 * s, h, z + 0.023], 0x4b4918, 0x71722e, 0xb9b850)
        }
    }
    return m
}

// Both grips share the resident's weapon joint. Give the bow a bent stave and the rod a hot glass tip.
function grip(bow: boolean) {
    const m = new Mesh()
    m.bone = 13
    m.surface = fabric.plank
    if (bow) {
        for (const s of [-1, 1]) {
            m.tube([0.28, 0.79, 0.092], [0.28, 0.79 + s * 0.42, 0.12], 0.039, 0.033, oak)
            m.tube([0.28, 0.79 + s * 0.42, 0.12], [0.28, 0.79 + s * 0.74, 0.32], 0.034, 0.017, 0xffc666)
            m.tube([0.28, 0.79 + s * 0.74, 0.32], [0.28, 0.79, 0.42], 0.008, 0.008, 0xffecc7, 3)
        }
    } else {
        m.tube([0.28, 1.55, 0.09], [0.28, 0.18, 0.09], 0.038, 0.03, timber)
        m.surface = fabric.metal
        m.box(0.28, 0.13, 0.09, 0.24, 0.09, 0.24, gold, 0.61)
        m.box(0.28, -0.07, 0.09, 0.16, 0.2, 0.16, 0x3adfda, 1.28)
        m.box(0.28, -0.2, 0.09, 0.02, 0.13, 0.02, 0xa5fff9, 8)
    }
    return m
}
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
function actor(dir: number) {
    return {
        dir,
        target: thing(0, 0, 0, 0.5, 2, '', '', ''),
        x: 0,
        from: 0,
        travel: 0,
        blow: undefined as Blow | undefined,
        taken: undefined as Blow | undefined,
        row: 0,
        tool: 0,
        telegraph: false,
        age: 10,
        drop: 0,
    }
}
type Actor = ReturnType<typeof actor>

export function yard(canvas: HTMLCanvasElement, ink: HTMLCanvasElement) {
    const pen = ink.getContext('2d')
    if (!pen) {
        throw new Error('Missing ink')
    }
    const c = pen
    const view = new View()
    const gpu = renderer(canvas, view)
    const field = new Contacts()
    field.x = field.z = -16
    const lights = new Lights()
    const rig = new Rig()
    const lane = gpu.upload(scenery())
    const treeBatch = gpu.upload(tree(0, true), 5)
    const crowd = gpu.upload(figure(0, true), 12)
    const mage = gpu.upload(figure(1, true), 2)
    const mail = gpu.upload(figure(2, true), 2)
    const guard = gpu.upload(figure(3, true), 2)
    const knife = gpu.upload(tools(), 2)
    const bow = gpu.upload(grip(true), 2)
    const rod = gpu.upload(grip(false), 2)
    const sparks = gpu.upload(fragments(4), 2)
    const ram = gpu.upload(kilnRam(), 1)
    const latch = gpu.upload(fenLatch(), 1)
    const claws = gpu.upload(pincer(), 2)
    const rook = gpu.upload(maltRook(), 1)
    const wings = gpu.upload(feathers(), 2)
    let windup = 0
    let gameBeat = 0
    let visitorRow = 0
    let visitorX = 0
    let shotAt = -1
    const splats = new Splats()
    const a = actor(1),
        b = actor(-1)
    const fans = [-5.45, -4.5, -3.82, -2, -1.26, 0.23, 1.52, 2.17, 3.76, 4.6]
    const dyes = [0xa64e1c, 0x415b69, 0xa02336, 0x376d46, 0x85518b, 0xe9a834, 0x455f9f, 0x873f21, 0xc3b481, 0x456831]
    let now = 0
    let zoom = 0
    let focus = 0
    let shout = ''
    let called = -10
    function resize() {
        canvas.width = ink.width = view.width = canvas.clientWidth
        canvas.height = ink.height = view.height = canvas.clientHeight
    }
    resize()
    new ResizeObserver(resize).observe(canvas)
    function say(line: string) {
        shout = line
        called = now
    }
    function reset(game: Bout) {
        for (const m of splats.marks) {
            m.at = -10
        }
        for (const p of [a, b]) {
            p.age = 10
            p.x = p.from = stone(p === a ? game.left.tile : game.right.tile)
            p.drop = 0
            p.blow = p.taken = undefined
        }
        focus = zoom = 0
        shotAt = -1
        shout = ''
    }
    function apply(p: Actor, blow: Blow, taken: Blow) {
        p.blow = blow
        p.taken = taken
        p.age = 0
        p.from = p.x
        if (taken.contact && taken.contact !== 'Hush') {
            splats.add(p.target, taken.damage, now, taken.damage >= 10 || taken.flare)
        }
    }
    // Advance before resolution so a fresh splat and the weapon both start at contact age zero.
    function advance(dt: number) {
        now += dt
        a.age += dt
        b.age += dt
    }
    function resolve(one: Blow, two: Blow, shot: Blow | undefined) {
        if (shot?.contact) {
            shotAt = now
            splats.add(b.target, shot.damage, now, shot.damage >= 10)
        }
        apply(a, one, two)
        apply(b, two, one)
    }
    function animate(p: Actor, f: Fighter, remaining: number, destination: number) {
        const age = p.age
        const own = p.blow
        const received = p.taken
        const moving = clamp(1 - remaining / 0.37)
        p.from = stone(f.tile)
        p.travel = Math.sin(Math.PI * moving) * clamp(Math.abs(p.from - stone(destination)))
        p.x = p.from + (stone(destination) - p.from) * moving * moving * (3 - 2 * moving)
        const flinch = (received?.damage ?? 0) ? 0.125 : received?.contact === 'Dodge' ? 0.27 : 0
        const action = Boolean(own?.contact && own.contact !== 'Hush')
        const recoil = Math.sin(clamp(age / 0.25) * Math.PI) * flinch
        const jab = action ? 0.124 * (1 - clamp(age / 0.26)) : 0
        p.drop = f.hp ? 0 : clamp(age * 2.85)
        p.target.x = p.x + p.dir * (jab - recoil - 0.46 * p.drop)
        p.target.y = 0.05 + 0.21 * p.drop
        p.target.z = 0
        const wind = p.telegraph && remaining < 0.405
        const parry = received?.contact === 'Parry' && !action && age < 0.32
        const phase = wind
            ? impact - clamp(remaining / 0.405) * impact
            : action || parry
              ? clamp(impact + age / period)
              : 0
        const step = 0.68 * p.travel * (p.from > p.x ? 1 : -1)
        p.tool = f.weapon === 'Blade' ? 4 : f.weapon === 'Bow' ? 6 : 5
        p.row = rig.pose(step, 0, 0, parry ? 6 : p.tool, phase, now, 0, p.travel)
        // Rotate the full joint palette around the planted heel, including the weapon and cloth.
        if (p.drop && !f.beast) {
            const angle = p.drop * p.drop * 1.51
            const cs = Math.cos(angle),
                sn = Math.sin(angle)
            for (let j = rig.offset; j < rig.offset + 12 * bones; j += 12) {
                for (let col = j + 4; col < j + 8; col++) {
                    const y = rig.data[col] ?? 0,
                        z = rig.data[col + 4] ?? 0
                    rig.data[col] = y * cs + z * sn
                    rig.data[col + 4] = z * cs - y * sn
                }
            }
        }
        field.stamp(p.target.x, 0, 0.17, 0.19, 0.51, 172)
    }
    function player(p: Actor, f: Fighter) {
        const x = p.target.x
        const angle = p.dir * Math.PI * 0.5
        const land = p.blow?.contact ? clamp(1 - p.age / 0.25) : 0
        if (f.home === 'Hoof') {
            const lift = clamp(windup * 1.36) * clamp((1 - windup) * 13)
            model(ram, x + 1.58, 0.174 + lift * 0.08, 0, 0, 0.126, lift * 0.32 - land * 0.065 - p.drop * 0.33)
        } else if (f.home === 'Peck') {
            const flap = clamp(windup * 2.6) * clamp((1 - windup) * 7)
            const y = 0.086 + 0.039 * Math.sin(now * 6) * (1 - p.drop) + (f.second ? 0.01 : 0.38) * flap + 0.65 * p.drop
            const u = x + 0.12 - 0.11 * land + 0.18 * p.drop + (f.second ? 0.36 * flap : 0)
            const tilt = (f.second ? -0.36 : 0.26) * flap - 0.24 * land - p.drop * 1.38
            model(rook, u, y, 0, 0, 1, tilt)
            for (let sign = -1; sign <= 1; sign += 2) {
                model(
                    wings,
                    u + 0.86 * Math.sin(tilt),
                    y + 0.86 * Math.cos(tilt),
                    sign * (0.37 + (f.second ? 0.16 : 0.27) * flap),
                    -sign * 0.46,
                    1,
                    0.15 + flap * (f.second ? 0.61 : -1.59) + 0.6 * p.drop,
                )
            }
        } else if (f.home === 'Claw') {
            const large = f.weapon === 'Crush'
            const rise = clamp(windup * 1.86) * clamp((1 - windup) * 13)
            const base = x + 0.32
            const y = 0.06 + 0.045 * Math.sin(now * 4) * (1 - p.drop) - 0.49 * p.drop
            model(latch, base, y, 0, 0, 1, 0.09 * rise - p.drop * 0.32)
            const big = large ? rise : 0
            const small = large ? 0 : rise
            const open = gameBeat <= f.openUntil && f.openUntil > 0
            model(
                claws,
                base - 0.39 - (large ? land * 0.59 : 0) - 0.2 * small,
                y + 0.66 + 0.23 * small,
                0.55,
                0.28,
                0.86,
                0.81 * small + (open ? -0.56 : 0.01),
            )
            model(
                claws,
                base - 0.08 - (large ? 0 : land * 0.24) - 0.21 * big,
                y + 0.68 + 0.38 * big,
                -0.34,
                -0.16,
                1.3,
                1.66 * big + (open ? -0.42 : -0.19),
            )
        } else {
            const body =
                f.build === 'Round'
                    ? p === a
                        ? guard
                        : mail
                    : f.build === 'Half'
                      ? mail
                      : f.home === 'Spark'
                        ? mage
                        : crowd
            const tool = f.weapon === 'Blade' ? knife : f.weapon === 'Bow' ? bow : rod
            const coat = f.home === 'Blade' ? 0xd84221 : f.home === 'Bow' ? 0x16826a : 0x7642c0
            const skin = p === a ? 0xe3aa75 : 0xb97c54
            const hat = f.build === 'Round' ? 2 : f.home === 'Spark' ? 1 : 0
            const y = p.target.y
            pose(body, x, y, 0, angle, coat, 0x404255, skin, 0x4a2714, p.row, 0, 0, hat, p === a ? 17 : 23)
            pose(tool, x, y, 0, angle, coat, 0x404255, skin, 0x4a2714, p.row, 0, 0, hat + 4 * p.tool, p === a ? 17 : 23)
        }
        if (
            p.taken?.contact &&
            p.taken.contact !== 'Dodge' &&
            p.taken.contact !== 'Short' &&
            p.taken.contact !== 'Hush' &&
            p.age < 0.28
        ) {
            model(sparks, x + p.dir * 0.19, 1.29, 0.14, angle, 1.5 - p.age * 4, 0, p.age)
        }
    }
    function pass(game: Bout, depth: boolean) {
        gpu.begin(now, 1, 0.14, 8, depth, 1)
        if (!depth) {
            gpu.illuminate(lights, 0, 1)
            gpu.occlusion(field)
        }
        gpu.draw(lane)
        model(treeBatch, -6, 0, -2.93, 0, 0.78)
        model(treeBatch, 6.61, 0, -2.16, 0, 0.89)
        model(treeBatch, 1.85, 0, -8.4, 0, 1.12)
        model(treeBatch, -2.1, 0, -8.5, 1.54, 0.91)
        gpu.draw(treeBatch, 2)
        for (let i = 0; i < fans.length; i++) {
            const x = fans[i] ?? 0
            const wave =
                now - called < 1.45 && i === 5 ? -2.54 + Math.sin(now * 14) * 0.36 : 0.15 * Math.sin(now * 2 + i)
            pose(
                crowd,
                x,
                0,
                -2.69 - 0.25 * Math.sin(i * 3.84),
                -0.16 * x,
                dyes[i] ?? 0,
                0x404346,
                i % 2 ? 0xbe875d : 0xf3ba82,
                0x362113,
                0,
                wave,
                -0.12,
                i % 3,
                i + 2,
            )
        }
        if (game.guest) {
            pose(mail, visitorX, 0.03, -1.33, 1.18, 0x13745c, 0x404346, 0xb97c54, 0x422413, visitorRow, 0, 0, 2, 23)
            pose(bow, visitorX, 0.03, -1.33, 1.18, 0x13745c, 0x404346, 0xb97c54, 0x422413, visitorRow, 0, 0, 26, 23)
        }
        player(a, game.left)
        player(b, game.right)
        gpu.draw(crowd, 1)
        gpu.draw(guard, 1)
        gpu.draw(mage, 1)
        gpu.draw(mail, 1)
        gpu.draw(knife, 1)
        gpu.draw(bow, 1)
        gpu.draw(rod, 1)
        gpu.draw(ram, 2)
        gpu.draw(latch, 2)
        gpu.draw(claws, 2)
        gpu.draw(rook, 2)
        gpu.draw(wings, 2)
        gpu.draw(sparks, 2)
    }
    function mark(p: Actor, name: string, f: Fighter, ready: boolean) {
        if (!f.hp) {
            return
        }
        const x = p.target.x
        const color = p === a ? '#87f1dd' : '#ffda6c'
        view.project(x, 0.055, 0)
        const width = (0.48 * view.f) / view.depth
        c.beginPath()
        c.ellipse(view.sx, view.sy, width, width * view.sp, -view.si * view.sp, 0, Math.PI * 2)
        c.strokeStyle = '#25180cbc'
        c.lineWidth = 5
        c.stroke()
        c.strokeStyle = color
        c.lineWidth = p.telegraph ? 3.5 : 2
        c.stroke()
        view.project(x, f.home === 'Hoof' ? 3.22 : f.home === 'Claw' ? 2.42 : 2.16, 0)
        const middle = view.width / 2
        const u =
            p === a
                ? Math.max(50, Math.min(middle - 45, view.sx))
                : Math.min(view.width - 54, Math.max(middle + 45, view.sx))
        const v = Math.max(view.height < 360 ? 84 : view.width < 831 ? 174 : 141, view.sy)
        text(c, name, u, v, color, 15)
        for (let i = 0; i < f.bells; i++) {
            const px = Math.round(u + (i - (f.bells - 1) * 0.5) * 12)
            const py = Math.round(v + 5)
            c.fillStyle = '#2e1404'
            c.fillRect(px - 4, py, 9, 8)
            c.fillRect(px - 5, py + 5, 11, 4)
            c.fillStyle = f.muted ? '#ad9781' : '#ffc14e'
            c.fillRect(px - 2, py + 1, 5, 5)
            c.fillRect(px - 4, py + 6, 9, 2)
            c.fillStyle = '#fff0ac'
            c.fillRect(px - 2, py + 2, 2, 3)
            c.fillRect(px, py + 9, 2, 2)
        }
        if ((p === b && ready) || p.telegraph) {
            const h = v - 23 + Math.sin(now * 8) * 3
            c.beginPath()
            c.moveTo(u - 9, h - 10)
            c.lineTo(u, h)
            c.lineTo(u + 9, h - 10)
            c.strokeStyle = '#291709'
            c.lineWidth = 7
            c.stroke()
            c.strokeStyle = color
            c.lineWidth = 4
            c.stroke()
        }
        if (p.age < 0.58 && p.taken?.contact && !p.taken.damage && p.taken.contact !== 'Hush') {
            text(c, p.taken.contact, u, v + 39 - p.age * 19, '#fff6e4', 16)
        }
    }
    function trail(p: Actor, q: Actor, f: Fighter) {
        if (p.age > 0.15 || !p.blow?.contact || p.blow.contact === 'Hush' || f.weapon === 'Blade' || f.beast) {
            return
        }
        const frac = clamp(p.age / 0.15)
        const dx = q.target.x - p.target.x
        view.project(p.target.x + dx * (0.12 + 0.83 * frac), 1.26, 0.07)
        c.beginPath()
        c.moveTo(view.sx, view.sy)
        view.project(q.target.x, 1.18, 0.07)
        c.lineTo(view.sx, view.sy)
        c.strokeStyle = f.weapon === 'Bow' ? '#ffe3a1' : '#65fff6'
        c.lineWidth = f.weapon === 'Bow' ? 2 : 5
        c.stroke()
    }
    function draw(
        game: Bout,
        rival: string,
        ready: boolean,
        intent: ReturnType<Bout['preview']> | undefined,
        remaining: number,
        dt: number,
    ) {
        a.telegraph = intent ? intent.a.attempt || intent.a.first : false
        b.telegraph = intent ? intent.b.attempt || intent.b.first : false
        rig.count = 0
        field.pixels.fill(0)
        animate(a, game.left, remaining, intent?.left.tile ?? game.left.tile)
        animate(b, game.right, remaining, intent?.right.tile ?? game.right.tile)
        gameBeat = game.beat
        const spanBeats = game.right.home === 'Hoof' || game.right.weapon === 'Crush' ? 2 : 1
        windup = intent ? clamp(1 - (game.right.due - game.beat - 1 + remaining / beatSec) / spanBeats) : 0
        if (game.guest) {
            visitorX = stone(game.guest.tile) - 0.64
            const readyToFire = game.guest.due === game.beat + 1 && intent !== undefined
            visitorRow = rig.pose(
                0,
                0,
                0,
                6,
                readyToFire ? impact * (1 - remaining / beatSec) : clamp(impact + (now - shotAt) / period),
            )
        }
        gpu.uploadRig(rig)
        const beast = game.right.home === 'Hoof'
        const dropLeft = a.drop * 2.5
        const dropRight = b.drop * (game.right.beast ? 1.2 : 2.38)
        const extra = beast ? 2.36 : game.right.beast ? 0.84 : 0
        const span = b.x - a.x + extra + dropLeft + dropRight
        const target = Math.min(
            view.height * (beast ? 0.127 : game.right.beast ? 0.186 : 0.212),
            view.width / (span + 2.04),
        )
        zoom = zoom ? zoom + (target - zoom) * clamp(dt * 6) : target
        const center = (a.x + b.x + extra * 0.72 + dropRight - dropLeft) * 0.5
        focus += (center - focus) * clamp(dt * 9)
        view.f = 8 * zoom
        view.orbit(focus, 1.16, 0, 0.32, 0.44, 8)
        pass(game, true)
        pass(game, false)
        c.clearRect(0, 0, view.width, view.height)
        mark(a, 'You', game.left, ready)
        mark(b, rival, game.right, ready)
        trail(a, b, game.left)
        trail(b, a, game.right)
        if (game.guest) {
            view.project(visitorX, 2.11, -1.33)
            text(c, 'mudPie', view.sx, view.sy, '#ade8fe', 14)
            if (now - shotAt < 0.15) {
                view.project(visitorX, 1.32, -1.33)
                c.beginPath()
                c.moveTo(view.sx, view.sy)
                view.project(b.x, 1.18, 0)
                c.lineTo(view.sx, view.sy)
                c.strokeStyle = '#ffe7a7'
                c.lineWidth = 2
                c.stroke()
            }
        }
        splats.draw(c, view, now)
        if (shout && now - called < 2.3) {
            view.project(0.23, 2.22, -2.78)
            text(
                c,
                shout,
                clamp(view.sx, 87, view.width - 87),
                Math.max(view.width < 831 ? 151 : 125, view.sy),
                '#fff183',
                14,
            )
        }
    }
    return { advance, draw, reset, say, resolve }
}
