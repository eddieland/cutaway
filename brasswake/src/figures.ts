import { pose, sleeve, tools } from './actors.ts'
import { blueBody, nellBody, playerBody, builds, measure } from './bodies.ts'
import { outfits } from './clothes.ts'
import { Contacts } from './contact.ts'
import { loads, onShoulder } from './freight.ts'
import { Lights } from './lights.ts'
import { clamp, Mesh, TAU } from './mesh.ts'
import { Rig } from './motion.ts'
import { renderer, View } from './renderer.ts'
import { pole } from './skills/wharf.ts'
import { detailAt, wardrobe } from './wardrobe.ts'

// Outfit, seed, coat, trousers, skin, hair and the face at rest.
const cast = [
    [1, 5, 0x2854c1, 0x483c4e, 0xdb9057, 0x33251b, 2],
    [1, 3, 0x258771, 0x49332e, 0xbc7e45, 0x67371a, 1],
    [0, 17, 0xe13519, 0x404354, 0xebae77, 0x532f1f, 0],
    [2, 5, 0x8c5035, 0x404354, 0xde8645, 0x41290c, 0],
    [3, 0, 0x435d72, 0x404354, 0xe1ac7f, 0x473326, 2],
    [4, 8, 0x65a98b, 0x404354, 0xd69765, 0x47251e, 1],
    [5, 7, 0xb34632, 0x404354, 0x99532c, 0x291909, 2],
    [6, 11, 0xf1e2bd, 0x404354, 0xeea065, 0x873d13, 0],
] as const

function element<K extends keyof HTMLElementTagNameMap>(tag: K, id = '') {
    const node = document.querySelector<HTMLElementTagNameMap[K]>(id ? `${tag}#${id}` : tag)
    if (!node) {
        throw new Error(`Missing ${tag} ${id}`)
    }
    return node
}
function menu(id: string, choices: readonly string[]) {
    const field = element('select', id)
    for (const choice of choices) {
        field.add(new Option(choice))
    }
    return field
}
const person = menu('person', ['Blue elder', 'Nell', 'Player', 'Soldier', 'Officer', 'Milkmaid', 'Smith', 'Boatman'])
const shape = menu('body', ['As cast', ...builds])
const fingers = menu('hands', ['Open', 'Point', 'Grip'])
const sizes = cast.map(([style, seed], i) => [
    [blueBody, nellBody, playerBody][i] ?? measure(seed, style),
    ...builds.map((_, block) => measure(seed, style, block)),
])
const clothes = menu('clothes', outfits)
const action = menu('pose', [
    'Stand',
    'Walk',
    'Chop',
    'Mine',
    'Fish',
    'Slash',
    'Hammer',
    'Parry',
    ...loads.slice(1),
    'Fall',
])
const mood = menu('mood', ['Worried', 'Pleased', 'Angry'])
const light = menu('light', ['Noon', 'Lamplight'])
const detail = menu('detail', ['Automatic', 'Near', 'Middle', 'Far'])
const distance = element('input', 'distance')
const tick = element('input', 'tick')
const output = element('output')
const canvas = element('canvas')
const spin = element('button', 'spin')
const play = element('button', 'play')
const view = new View()
const gpu = renderer(canvas, view)
const rig = new Rig()
const lights = new Lights()
const field = new Contacts()
const suits = wardrobe(gpu, 1, gpu.upload(sleeve(2), 1))
const kit = gpu.upload(tools(), 1)
const staff = gpu.upload(onShoulder(pole(true)), 1)
const floor = new Mesh()
floor.quad([-100, 0, -100], [100, 0, -100], [100, 0, 100], [-100, 0, 100], 0x61695f, 0x61695f, 0xb9b69d, 0xb9b69d)
floor.quad([-100, 0, -5], [100, 0, -5], [100, 65, -5], [-100, 65, -5], 0x354851, 0x354851, 0x95b6b3, 0x95b6b3)
for (let j = 0; j < 48; j++) {
    const a = (j * TAU) / 48
    const b = ((j + 1) * TAU) / 48
    const inner = j % 6 === 0 ? 0.74 : 0.895
    floor.quad(
        [inner * Math.sin(a), 0.002, inner * Math.cos(a)],
        [0.91 * Math.sin(a), 0.002, 0.91 * Math.cos(a)],
        [0.91 * Math.sin(b), 0.002, 0.91 * Math.cos(b)],
        [0.895 * Math.sin(b), 0.002, 0.895 * Math.cos(b)],
        0xf1c479,
    )
}
const stage = gpu.upload(floor)
field.x = field.z = -16
field.stamp(0, 0, 0.27, 0.27, 0.5, 175)
const passes = [true, false]
let yaw = 0.26
let phase = tick.valueAsNumber / 100
let last = 0
let pending = false
let oldCount = -1
function request() {
    if (!pending) {
        pending = true
        requestAnimationFrame(frame)
    }
}
function frame(ms: number) {
    pending = false
    const dt = Math.min(0.06, (ms - last) / 1000)
    last = ms
    if (spin.ariaPressed === 'true') {
        yaw += dt
        request()
    }
    if (play.ariaPressed === 'true') {
        phase =
            (phase +
                dt *
                    0.76 *
                    (action.selectedIndex === 1
                        ? (sizes[person.selectedIndex]?.[shape.selectedIndex]?.pace ?? 1)
                        : 1)) %
            1
        tick.valueAsNumber = phase * 100
        request()
    }
    const ratio = Math.min(devicePixelRatio, 2)
    const width = Math.round(canvas.clientWidth * ratio)
    const height = Math.round(canvas.clientHeight * ratio)
    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = view.width = width
        canvas.height = view.height = height
    }
    const [, seed, coat, pants, skin, hair] = cast[person.selectedIndex] ?? cast[0]
    const style = clothes.selectedIndex
    const mode = action.selectedIndex
    const body = sizes[person.selectedIndex]?.[shape.selectedIndex] ?? playerBody
    const tool = mode >= 2 && mode <= 7 ? mode - 1 : 0
    const held = tool === 6 ? 4 : tool
    const load = mode >= 8 && mode <= 12 ? mode - 7 : 0
    const fall = mode === 13 ? 0.5 - 0.5 * Math.cos(TAU * phase) : 0
    const step = mode === 1 || (load > 0 && load !== 4) ? 0.64 * Math.sin(phase * TAU) : 0
    const r = 4.5 * Math.exp((distance.valueAsNumber - 34) * 0.037)
    view.f = Math.min(height * 1.15, width * 1.42)
    // Keep the soles above the turn controls on short landscape displays.
    const lift = canvas.clientHeight < 430 ? 0.12 * clamp(r - 2) : 0
    const focus =
        body.height * 0.56 + 0.085 + (body.height * 0.44 - 0.213) * clamp((4.5 - r) / 2.86) - fall * 0.52 - lift
    view.orbit(0, focus, 0, 0, 0.12, r)
    const level = detail.selectedIndex === 0 ? detailAt((2 * view.f) / (ratio * r)) : 3 - detail.selectedIndex
    rig.count = 0
    const row = rig.pose(
        step,
        -step,
        step,
        tool,
        phase,
        phase * TAU,
        0,
        Math.abs(step),
        load,
        body,
        0,
        fingers.selectedIndex,
        style === 4,
    )
    if (fall) {
        rig.fall(fall)
    }
    gpu.uploadRig(rig)
    const night = light.selectedIndex === 1
    lights.count = 0
    if (night) {
        lights.add(view, -1.7, 2.45, 1.5, 1.2)
        lights.add(view, 2.4, 1.45, 1.6, 1)
    }
    for (const depth of passes) {
        gpu.begin(phase * 4, night ? 0 : 1, night ? 3.4 : 0.175, r, depth, 2)
        if (!depth) {
            gpu.illuminate(lights, 0, 2)
            gpu.occlusion(field)
            gpu.draw(stage)
        }
        suits.wear(
            style,
            level,
            0,
            fall * 0.2,
            0,
            yaw,
            coat,
            pants,
            skin,
            hair,
            row,
            0,
            0,
            held,
            seed,
            mood.selectedIndex,
            load,
        )
        suits.draw()
        if (held || load === 5) {
            const prop = held ? kit : staff
            pose(prop, 0, fall * 0.2, 0, yaw, coat, pants, skin, hair, row, 0, 0, held * 4, seed)
            gpu.draw(prop, 1)
        }
    }
    const { triangles, calls } = gpu.counts
    if (oldCount !== triangles) {
        const draws = (calls - 1) / 2
        const faces = (triangles - stage.count / 3) / 2
        output.textContent = `${faces} triangles · ${draws} draw${draws === 1 ? '' : 's'} per pass`
        oldCount = triangles
    }
}
function changePerson() {
    const actor = cast[person.selectedIndex] ?? cast[0]
    clothes.selectedIndex = actor[0]
    mood.selectedIndex = actor[6]
    request()
}
person.addEventListener('change', changePerson)
element('form').addEventListener('input', request)
tick.addEventListener('input', () => {
    play.ariaPressed = 'false'
    phase = tick.valueAsNumber / 100
})
for (const toggle of [play, spin]) {
    toggle.addEventListener('click', () => {
        toggle.ariaPressed = String(toggle.ariaPressed !== 'true')
        request()
    })
}
function turn(by: number) {
    spin.ariaPressed = 'false'
    yaw += by
    request()
}
element('button', 'left').addEventListener('click', () => turn(-TAU / 8))
element('button', 'right').addEventListener('click', () => turn(TAU / 8))
let start = 0
canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId)
    start = e.clientX
})
canvas.addEventListener('pointermove', (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) {
        turn((e.clientX - start) * 0.015)
        start = e.clientX
    }
})
new ResizeObserver(request).observe(canvas)
changePerson()
