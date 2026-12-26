import { figure, pose } from './actors.ts'
import { Mesh, dice } from './mesh.ts'
import { View, renderer } from './renderer.ts'
import { square, paving, house } from './town.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#land')
if (!canvas) {
    throw new Error('Missing canvas')
}
const view = new View()
const gpu = renderer(canvas, view)
const m = new Mesh()
paving(m)
square(m)
for (const x of [-6, 0, 6]) {
    m.at(x, 0, -13)
    house(m, m, x === 0 ? 0x584d47 : 0x9c351c)
}
const world = gpu.upload(m)
const people = gpu.upload(figure(), 21)
const colors = [0xf2be27, 0x539327, 0x1542d9, 0x963193, 0xd44912, 0x115d55, 0xafa693]
const roll = dice(123)
const actors = Array.from({ length: 20 }, (_, i) => ({
    x: roll() * 10 - 5,
    z: roll() * 11 - 7,
    a: roll() * 6,
    c: colors[i % 7] ?? 0,
}))
function resize() {
    if (!canvas) {
        return
    }
    canvas.width = view.width = innerWidth
    canvas.height = view.height = innerHeight
    view.f = Math.min(innerWidth * 1.49, innerHeight * 1.17)
}
resize()
function frame(ms: number) {
    const t = ms * 0.001
    view.orbit(0, 1.98, 4, 0.07, 0.44, 10)
    gpu.begin(t, 1, 0.45)
    pose(people, 0, 0, 4, Math.PI, 0x435d72, 0x364057, 0xe1ac7f, 0x473326, 0, 0, 0, 3)
    for (const [i, a] of actors.entries()) {
        const beat = t / 0.6
        const s = Math.sin(beat * Math.PI)
        const run = i % 3 === 1
        pose(
            people,
            a.x + (run ? Math.abs((beat % 6) - 3) - 1.5 : 0),
            0,
            a.z,
            run ? Math.sign((beat % 6) - 3) * 1.57 : a.a,
            a.c,
            colors[(i + 1) % 6] ?? 0,
            0xe7a96d,
            0x512612,
            run ? s * 0.65 : 0,
            run ? -s * 0.68 : 0.08,
            run ? s * 0.68 : i % 2 === 0 ? 1.9 + s * 0.8 : 0.08,
            i % 3,
        )
    }
    gpu.draw(world)
    gpu.draw(people, 1)
    requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
