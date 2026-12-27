import { figure, pose, tools } from '../actors.ts'
import { playerBody, visitorBody } from '../bodies.ts'
import { maltRook, feathers } from '../combat/quarry.ts'
import { Lights } from '../lights.ts'
import { gate, tower } from '../masonry.ts'
import { fabric } from '../materials.ts'
import { Mesh, clamp, dice, oak, timber, gold, iron, shade } from '../mesh.ts'
import { Rig } from '../motion.ts'
import { renderer, View } from '../renderer.ts'
import type { Batch } from '../renderer.ts'
import { cap, pole, stem, bead } from '../skills/wharf.ts'
import { lamp, banner } from '../town.ts'
import { tree, peak } from '../wild.ts'
import type { Run, Stage } from './run.ts'

const sides = [-1, 1]
function road() {
    const m = new Mesh()
    const random = dice(482)
    m.part = 10
    m.quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], 0)
    m.part = 0
    m.surface = fabric.grass
    m.box(0, -0.4, -26, 130, 0.35, 90, 0x80923b)
    m.surface = fabric.path
    for (let i = 0; i < 70; i++) {
        const z = 7 - i
        m.box(0, -0.12, z, 3.72 + random() * 0.47, 0.106, 1.04, shade(0xd0a573, 0.94 + 0.06 * random()))
        if (z > -14) {
            m.surface = fabric.cobble
            for (let j = -3; j <= 3; j++) {
                m.box(
                    j * 0.57 + (i % 2) * 0.25,
                    -0.07,
                    z,
                    0.538 + random() * 0.03,
                    0.07,
                    0.975,
                    shade(0xc4ab8b, 0.8 + random() * 0.21),
                    0.97,
                )
            }
            m.surface = fabric.path
        }
    }
    for (const s of sides) {
        for (let j = 0; j < 850; j++) {
            const z = 4 - random() * 48
            const x = s * (1.85 + random() ** 2 * 3)
            const h = 0.08 + random() * 0.29
            m.surface = fabric.grass
            m.tri([x - 0.09, -0.05, z], [x + 0.06, -0.05, z], [x + 0.06, h, z + 0.042], 0x5f742b, 0x49601c, 0xc8c747)
            if (j % 8 === 0) {
                m.tube([x, h * 0.6, z], [x, h, z], 0.046, 0.076, j % 3 ? 0xffc634 : 0xfff3ca, 5)
            }
            if (j % 23 === 0) {
                m.tube([x, -0.12, z], [x, h * 0.39, z], 0.21, 0.11, 0x91856c)
            }
        }
        m.at(s * 5.28, 0, -10)
        tower(m, 6.6, true)
        m.at()
        banner(m, s * 4, 2.18, -7.72, 2.34)
        m.at(s * 2.32, 0, -3.1)
        lamp(m)
        for (let j = 0; j < 5; j++) {
            m.at(s * (6 + random() * 25), -2, -55 - random() * 12, random(), 0.5 + random() * 0.35)
            peak(m, true)
        }
    }
    m.at(2, -1, -62, 1, 0.79)
    peak(m, true)
    gate(m, -10)
    // A wide lip, metal corners and the open lid keep the chest legible in the shadow of the gate.
    m.at(0.76, 0, 0, -0.28)
    m.surface = fabric.plank
    for (let i = 0; i < 4; i++) {
        m.box(0, 0.08 + i * 0.146, 0, 1.31, 0.14, 0.83, shade(oak, 1 + i * 0.09))
    }
    m.box(0, 0.663, 0, 1.19, 0.024, 0.71, 0x2b1810)
    for (const side of sides) {
        m.box(0, 0.69, side * 0.384, 1.41, 0.067, 0.075, gold)
        m.box(side * 0.64, 0.69, 0, 0.09, 0.067, 0.81, gold)
        m.box(side * 0.525, 0.02, 0, 0.117, 0.678, 0.89, iron)
        m.box(side * 0.525, 0.095, 0.45, 0.08, 0.075, 0.03, gold)
        m.box(side * 0.525, 0.55, 0.45, 0.08, 0.075, 0.03, gold)
        m.box(side * 0.52, 0.741, -0.52, 0.104, 0.59, 0.16, iron, 1, 0, -0.182)
    }
    m.box(0, 0.741, -0.51, 1.33, 0.54, 0.105, 0x86421e, 1, 0, -0.16)
    m.box(0, 1.28, -0.67, 1.37, 0.073, 0.132, gold)
    m.box(0, 0.356, 0.436, 0.241, 0.339, 0.083, gold)
    m.box(0, 0.425, 0.48, 0.061, 0.158, 0.034, iron)
    for (let i = 0; i < 36; i++) {
        const x = random() - 0.5
        m.tube(
            [x, 0.67, random() * 0.47 - 0.2],
            [x, 0.72 + random() * 0.1, random() * 0.36 - 0.18],
            0.077,
            0.082,
            i % 3 ? gold : 0xffeb7b,
        )
    }
    // Splintered cart and the empty jig.
    m.at(1.03, 0, -22, -0.37)
    m.box(0, 0.23, 0, 1.24, 0.22, 1.2, timber)
    for (const s of sides) {
        m.box(s * 0.56, 0.36, 0, 0.12, 0.44, 1.24, oak)
        m.box(s * 0.56, 0.27, 1.04, 0.073, 0.091, 1.67, timber)
        const x = s * 0.72
        m.tube([0, 0.41, 0], [s * 0.83, 0.41, 0], 0.075, 0.075, iron)
        for (let i = 0; i < 12; i++) {
            const a = (i * Math.PI) / 6
            const b = ((i + 1) * Math.PI) / 6
            const y = 0.41 + 0.42 * Math.sin(a)
            const z = 0.42 * Math.cos(a)
            m.tube([x, y, z], [x, 0.41 + 0.42 * Math.sin(b), 0.42 * Math.cos(b)], 0.061, 0.061, oak)
            if (i % 2 === 0) {
                m.tube([x, 0.41, 0], [x, y, z], 0.04, 0.035, timber)
            }
        }
    }
    m.at(1.29, 0, -29)
    for (const s of sides) {
        m.box(s * 0.54, 0, 0, 0.17, 0.84, 0.69, timber)
        m.box(s * 0.54, 0.77, 0, 0.18, 0.17, 0.8, oak)
    }
    m.box(0, 0.36, 0, 1.14, 0.13, 0.14, oak)
    return m
}
function ladder() {
    const m = new Mesh()
    m.surface = fabric.plank
    for (const s of sides) {
        m.box(0, -0.05, s * 0.25, 2.67, 0.105, 0.09, 0xde8d3d)
        for (const x of [-1.18, 1.18]) {
            m.box(x, -0.06, s * 0.25, 0.107, 0.14, 0.116, gold)
        }
    }
    for (let j = -3; j <= 3; j++) {
        m.box(j * 0.345, -0.042, 0, 0.096, 0.093, 0.53, 0xffce73)
    }
    return m
}
function archer() {
    const m = figure(0, true)
    m.dye = 0
    for (let i = 0; i < 2; i++) {
        m.bone = 10
        m.tube([-0.285, 0.88 + i * 0.093, -0.04], [-0.285, 0.943 + i * 0.093, -0.04], 0.106, 0.091, gold)
    }
    m.bone = 0
    m.surface = fabric.plank
    m.box(-0.193, 0.796, 0.161, 0.295, 0.258, 0.133, 0xbd612d)
    m.box(-0.193, 0.941, 0.18, 0.31, 0.118, 0.154, 0xe18948)
    m.box(-0.193, 0.903, 0.254, 0.063, 0.096, 0.023, gold)
    return m
}
function bow() {
    const m = new Mesh()
    m.bone = 13
    for (const s of sides) {
        m.tube([0.28, 0.79, 0.092], [0.28, 0.79 + s * 0.53, 0.15], 0.04, 0.03, oak)
        m.tube([0.28, 0.79 + s * 0.53, 0.15], [0.28, 0.79 + s * 0.78, 0.39], 0.038, 0.02, gold)
        m.tube([0.28, 0.79 + s * 0.78, 0.39], [0.28, 0.79, 0.46], 0.008, 0.008, 0xffedc0, 4)
    }
    m.tube([0.28, 0.64, 0.092], [0.28, 0.94, 0.092], 0.055, 0.055, 0x27967d)
    return m
}
function item(batch: Batch, x: number, y: number, z: number, yaw = 0, size = 1, angle = 0) {
    const d = batch.data
    const i = batch.size++ * 12
    d[i] = x
    d[i + 1] = y
    d[i + 2] = z
    d[i + 3] = yaw
    d[i + 4] = size
    d[i + 5] = angle
    d[i + 6] = 1
}
const stop: Record<Stage, number> = {
    gate: 0,
    stem: -16,
    cart: -22,
    jig: -29,
    rook: -35,
    fight: -35,
    clear: -35,
    home: 0,
}
export function scene(canvas: HTMLCanvasElement) {
    const view = new View()
    const gpu = renderer(canvas, view)
    const rig = new Rig()
    const lights = new Lights()
    const land = gpu.upload(road())
    const trees = gpu.upload(tree(0, true), 44)
    const amber = gpu.upload(tree(2, true), 24)
    const hero = gpu.upload(archer(), 1)
    const kit = gpu.upload(tools(), 1)
    const stave = gpu.upload(bow(), 1)
    const bird = gpu.upload(maltRook(), 1)
    const wings = gpu.upload(feathers(), 2)
    const tap = gpu.upload(stem(), 1)
    const drop = gpu.upload(bead(), 1)
    const mushroom = gpu.upload(cap(), 4)
    const steps = gpu.upload(ladder(), 1)
    const staff = gpu.upload(pole(true), 1)
    const log = new Mesh()
    log.tube([-0.74, 0, 0], [0.74, 0, 0], 0.093, 0.082, 0xd38542)
    const stack = gpu.upload(log, 12)
    const shard = new Mesh()
    shard.surface = fabric.metal
    shard.tube([0, -0.2, 0], [0, 0, 0], 0.01, 0.2, 0x28bdb2, 5)
    shard.tube([0, 0, 0], [0, 0.12, 0], 0.2, 0.11, 0x97fff4, 5)
    const scales = gpu.upload(shard, 2)
    const escort = gpu.upload(figure(3, true), 1)
    function resize() {
        const scale = Math.min(devicePixelRatio, 1.5)
        view.width = canvas.width = Math.round(canvas.clientWidth * scale)
        view.height = canvas.height = Math.round(canvas.clientHeight * scale)
        view.f = Math.min(view.width * 1.13, view.height * 1.01)
    }
    // Changing the backing size clears WebGL. Do it just before the next draw.
    let resized = false
    new ResizeObserver(() => {
        resized = true
    }).observe(canvas)
    resize()
    let time = 0,
        z = 0
    let target = 0,
        travel = 1
    let start = 0
    let row = 0
    let escortRow = 0
    let hand = 0
    let turn = 0
    let tilt = 0
    let bob = 0
    let x = 0
    let yaw = 0
    let drawBow = false
    function draw(run: Run, depth: boolean) {
        gpu.begin(time, 0.91, 0.18, 5, depth, 1)
        if (!depth) {
            lights.count = 0
            for (const s of sides) {
                lights.add(view, s * 2.32, 2.35, -3.1, 0.81)
            }
            lights.add(view, 0.76, 1.1, 0.43, 0.49)
            gpu.illuminate(lights, 0, 1)
        }
        gpu.draw(land)
        for (const s of sides) {
            for (let j = 0; j < 29; j++) {
                const span = 3 - j * 2.35
                if (span > z + 1 || span < z - 35 || (span > -14 && j !== 3)) {
                    continue
                }
                item(
                    j % 3 ? trees : amber,
                    s * (4.1 + Math.sin(j * 5) * 0.82),
                    -0.22,
                    span,
                    j * 3.2,
                    0.79 + (j % 4) * 0.11,
                )
            }
        }
        gpu.draw(trees, 2)
        gpu.draw(amber, 2)
        item(mushroom, 2.16, 0, -17.6, 0, 0.94)
        item(mushroom, -3.08, 0, -19.9, 0, 1.23)
        item(mushroom, -2.81, 0, -32, 0, 0.68)
        item(mushroom, 2.61, 0, -37.77, 0, 1.4)
        gpu.draw(mushroom, 2)
        item(tap, 0.72, 0, -16)
        gpu.draw(tap, 2)
        item(drop, 0.89, 0.59 + Math.sin(time * 4) * 0.06, -15.47, 0, 0.82)
        gpu.draw(drop, 2)
        for (let i = 0; i < run.wood; i++) {
            item(stack, 0.92, 0.53 + Math.floor(i / 4) * 0.169, -22 + (i % 4) * 0.212, -0.29)
        }
        gpu.draw(stack, 2)
        if (run.loose) {
            item(scales, 0.73, 0.54 + Math.ceil(run.wood / 4) * 0.17, -21.42, time, 1, 0.27)
        }
        if (run.stuck) {
            item(scales, 0.39, 0.24, -21.67, 0.51, 0.85, -0.56)
        }
        gpu.draw(scales, 2)
        if (run.hired && z < -31) {
            pose(escort, 0.91, 0, -35, -0.86, 0xb23412, 0x393143, 0xcb8e64, 0x512c14, escortRow, 0, 0, 3, 23)
            gpu.draw(escort, 1)
        }
        const braced = run.stage === 'fight' || (run.stage === 'clear' && run.game !== undefined)
        const shoulder = run.shoulder
        if (shoulder === 'ladder') {
            if (braced) {
                item(steps, -0.78, 0.078, -34.3, 0.12)
            } else {
                item(steps, x + 0.24, 1.54 + bob, z - 0.36, 0.26 + Math.sin(yaw) * 0.4, 1, -0.35 + tilt)
            }
        } else if ((run.stage === 'jig' && !run.ground.includes('ladder')) || (target > -29 && run.stage !== 'home')) {
            item(steps, 1.22, 1, -29, -1.1)
        }
        gpu.draw(steps, 2)
        if (run.ground.includes('pole')) {
            item(staff, -1.54, 0, z - 0.61, 0, 1, 0.06)
            gpu.draw(staff, 2)
        }
        if (shoulder === 'pole') {
            if (braced) {
                item(staff, -1.51, 0, -34.33)
            } else {
                item(staff, x - 0.99, 1.04 + bob, z - 0.28, 0, 1, 1.17)
            }
            gpu.draw(staff, 2)
        }
        if (target === -35 && run.stage !== 'clear') {
            const foe = run.game?.right
            const bx = foe?.tile === 3 ? 0.42 : foe?.tile === 4 ? 0.67 : 1
            const by = 0.1 + 0.08 * Math.sin(time * 6) + turn * 0.16
            const bz = -35
            item(bird, bx, by, bz, 0.21, 0.93, turn * 0.29)
            gpu.draw(bird, 2)
            for (const s of sides) {
                item(wings, bx, by + 0.89, bz + s * 0.28, -s * Math.PI * 0.5, 0.92, 0.76 + Math.sin(time * 9) * 0.47)
            }
            gpu.draw(wings, 2)
        }
        pose(hero, x, 0, z, yaw, 0x16977d, 0x3e434c, 0xf7bd83, 0x6e3626, row, 0, 0, hand * 4)
        if (hand && (hand !== 6 || drawBow)) {
            const active = hand === 1 ? kit : stave
            active.data.set(hero.data)
            active.size = 1
            gpu.draw(active, 1)
        }
        gpu.draw(hero, 1)
    }
    return (run: Run, dt: number, beat: number) => {
        if (resized) {
            resize()
            resized = false
        }
        time += dt
        if (target !== stop[run.stage]) {
            start = z
            target = stop[run.stage]
            travel = 0
        }
        travel = clamp(travel + dt / (target === 0 ? 2 : 1.24))
        const move = travel * travel * (3 - 2 * travel)
        z = start + (target - start) * move
        const gait = Math.sin(travel * Math.PI) * Math.sin(move * Math.PI * 12) * 0.57
        const face = run.stage === 'fight' ? 1.55 : 0.51
        yaw = face + (target === 0 ? -0.53 : 2.63) * clamp(Math.sin(travel * Math.PI) * 3)
        x = -0.56 - 0.22 * Number(target === -35)
        tilt = gait * 0.1
        bob = 0.023 * Math.sin(time * 3) + 0.05 * Math.abs(gait)
        const fighting = run.stage === 'fight'
        turn = fighting && run.game?.right.due === 1 + (run.game?.beat ?? 0) ? beat : 0
        drawBow = !run.shoulder || fighting || (run.stage === 'clear' && Boolean(run.game))
        hand = run.hand === 'bow' ? 6 : run.hand === 'axe' ? 1 : 0
        const swing = fighting && run.game?.left.due === 1 + (run.game?.beat ?? 0) ? beat * 0.45 : 0
        rig.count = 0
        row = rig.pose(gait, -gait, gait, hand === 6 && !drawBow ? 0 : hand, swing, time, 0, Math.abs(gait), 0, playerBody)
        if (run.hired && z < -31) {
            escortRow = rig.pose(0, 0, 0, 0, 0, time, 0, 0, 0, visitorBody)
        }
        gpu.uploadRig(rig)
        view.orbit(0, 1.34, z, 0, 0.135, 4.36)
        draw(run, true)
        draw(run, false)
        return travel === 1
    }
}
