import { createGfx } from '@cutaway/gfx'

import { badge, entries, feedback, visit, distanceTo, nearby, stops } from './attempts.ts'
import { actions, tide } from './pace.ts'
import { instruction } from './relay.ts'
import { Sound } from './sound.ts'
import { Swim, delta } from './swim.ts'
import { View } from './view.ts'

import './style.css'

function element<T extends HTMLElement = HTMLElement>(id: string) {
    const el = document.querySelector<T>(`#${id}`)
    if (!el) {
        throw new Error(id)
    }
    return el
}
const canvas = element<HTMLCanvasElement>('bay')
const start = element<HTMLButtonElement>('start')
const chart = element<HTMLDialogElement>('chart')
const explore = element('map')
const use = element('use')
const menu = element<HTMLDialogElement>('menu')
const gentle = element<HTMLInputElement>('gentle')
const low = element<HTMLInputElement>('low')
const course = element('course')
const task = element('task')
const dive = element('dive')
const air = element<HTMLMeterElement>('air')
const score = element('score')
const help = element('help')
const progress = element<HTMLProgressElement>('progress')
const finish = element('finish')
const play = element('play')
const result = element('result')
const query = new URLSearchParams(location.search)
const s = new Swim()
const sound = new Sound()
const mute = element<HTMLInputElement>('mute')
const volume = element('volume')
function audible() {
    volume.textContent = mute.checked ? 'Sound off' : 'Sound on'
    volume.setAttribute('aria-pressed', String(!mute.checked))
    sound.enable(
        !title && !menu.open && !chart.open && !s.clock.paused && !mute.checked && !document.hidden && !s.finished,
    )
}
const touch = matchMedia('(pointer:coarse)').matches
const directions = touch ? 'Drag to look · Hold Swim to follow' : 'WASD to swim · Drag to look · Space to dive'
gentle.checked = matchMedia('(prefers-reduced-motion: reduce)').matches
let title = true
let then = 0

function begin() {
    Object.assign(s, new Swim())
    finish.hidden = true
    title = false
    element('welcome').hidden = true
    element('play').hidden = false
    then = 0
}
function openMenu() {
    s.release()
    element('story').hidden = !title
    element('directions').textContent = `${directions}. Tap the arrow to face the next ring. Dive again to come up.`
    element('resume').textContent = title ? 'Back' : 'Keep swimming'
    menu.showModal()
    audible()
}
function submerge() {
    if (!s.catching) {
        s.diving = !s.diving
    }
}
function openChart() {
    s.release()
    const places = element('places')
    places.replaceChildren()
    for (const [stop, label] of entries) {
        const button = document.createElement('button')
        const distance = Math.round(distanceTo(s, stop))
        button.textContent = distance > 0 ? `${label} · ${distance} m` : label
        button.onclick = () => {
            visit(s, stop)
            chart.close()
        }
        places.append(button)
    }
    chart.showModal()
    audible()
}
function input() {
    explore.onclick = openChart
    element('cancel').onclick = () => chart.close()
    chart.onclose = () => {
        then = 0
    }
    use.onclick = () => visit(s, s.trip || s.attached ? null : nearby(s))
    const launch = () => {
        begin()
        audible()
    }
    start.addEventListener('click', launch)
    volume.addEventListener('click', () => {
        mute.checked = !mute.checked
        audible()
    })
    mute.addEventListener('change', audible)
    menu.addEventListener('close', audible)
    chart.addEventListener('close', audible)
    document.addEventListener('visibilitychange', audible)
    element('again').onclick = launch
    element('about').onclick = openMenu
    element('pause').onclick = openMenu
    element('resume').onclick = () => menu.close()
    menu.onclose = () => {
        then = 0
    }
    const swim = element('swim')
    swim.onpointerdown = (e) => {
        swim.setPointerCapture(e.pointerId)
        s.guide = true
    }
    swim.onlostpointercapture = () => {
        s.guide = false
    }
    dive.onclick = submerge
    course.onclick = () => {
        s.yaw = s.angle
        s.pitch = Math.atan2(s.targetY - s.y, s.range)
    }
    let id = -1
    let x = 0
    let y = 0
    canvas.onpointerdown = (e) => {
        if (title) {
            return
        }
        canvas.setPointerCapture(e.pointerId)
        id = e.pointerId
        x = e.clientX
        y = e.clientY
    }
    canvas.onpointermove = (e) => {
        if (id !== e.pointerId) {
            return
        }
        const sensitivity = touch ? 0.007 : 0.004
        s.looked = s.clock.timeS
        s.look((e.clientX - x) * sensitivity, (y - e.clientY) * sensitivity)
        x = e.clientX
        y = e.clientY
    }
    canvas.onlostpointercapture = () => {
        id = -1
    }
    const keys = new Set<string>()
    function key(e: KeyboardEvent) {
        if (title || menu.open || chart.open || s.finished) {
            return
        }
        const k = e.key.toLowerCase()
        if (k === ' ') {
            e.preventDefault()
        }
        if (e.type === 'keydown') {
            if (e.repeat) {
                return
            }
            if (k === 'e' && s.time < actions.lastCall) {
                openChart()
                return
            }
            if (k === 'escape' || k === 'p') {
                openMenu()
                return
            }
            if (k === ' ') {
                submerge()
            }
            keys.add(k)
        } else {
            keys.delete(k)
        }
        s.forward = Number(keys.has('w')) - Number(keys.has('s'))
        s.side = Number(keys.has('d')) - Number(keys.has('a'))
        s.turn = Number(keys.has('arrowright')) - Number(keys.has('arrowleft'))
        s.tilt = Number(keys.has('arrowup')) - Number(keys.has('arrowdown'))
        s.guide = keys.has('f')
    }
    globalThis.addEventListener('keydown', key)
    globalThis.addEventListener('keyup', key)
    document.addEventListener('visibilitychange', () => {
        then = 0
        keys.clear()
        s.release()
    })
    globalThis.addEventListener('blur', () => {
        keys.clear()
        s.release()
    })
}
function hud() {
    const t = s.time
    score.textContent = `${s.rings} ${s.rings === 1 ? 'ring' : 'rings'}`
    help.textContent = t < 16 ? directions : ''
    const near = nearby(s)
    task.textContent = feedback(s) || instruction(s)
    explore.hidden = t >= actions.lastCall
    use.hidden = explore.hidden || !(s.trip || s.attached || near)
    use.textContent = s.trip ? 'Stop' : s.attached ? 'Let go' : near ? stops[near] : ''
    dive.hidden = s.aboard
    progress.hidden = s.progress === 0 || s.done
    progress.value = s.progress
    play.hidden = t > tide.gather + 9
    finish.hidden = !s.finished
    if (s.finished) {
        const sec = Math.floor(s.clock.timeS)
        result.textContent = `${s.rings} gold rings  ·  ${Math.floor(sec / 60)}m ${sec % 60}s  ·  ${badge(s)}`
    }
    air.hidden = s.air > 0.99 || t > tide.gather
    air.value = s.air
    dive.textContent = s.diving ? 'Rise' : s.catching ? 'Breathe' : 'Dive'
    const angle = delta(s.angle - s.yaw)
    course.hidden = s.done || t >= tide.gather || Math.abs(angle) < (touch ? 0.36 : 0.76)
    course.style.left = angle < 0 ? '14px' : 'auto'
    course.style.right = angle < 0 ? 'auto' : '14px'
    course.style.rotate = angle < 0 ? '180deg' : '0deg'
}
async function main() {
    const gfx = await createGfx({ canvas, forceWebGL: query.has('gl') || !navigator.gpu })
    void gfx.lost.then(() => {
        query.set('gl', '1')
        location.search = query.toString()
    })
    const view = new View(gfx)
    function resize() {
        view.low = low.checked
        view.reduced = gentle.checked
        view.resize(innerWidth, innerHeight, low.checked ? 0.85 : Math.min(1.6, devicePixelRatio))
    }
    function draw() {
        view.draw(s, title)
        if (!title) {
            hud()
        }
    }
    function animate(ms: number) {
        requestAnimationFrame(animate)
        if (document.hidden || menu.open || chart.open || s.clock.paused || s.finished) {
            then = 0
            return
        }
        const n = s.clock.beginFrame(then ? (ms - then) / 1000 : 0)
        then = ms
        for (let i = 0; i < n; i++) {
            if (title) {
                s.clock.step()
            } else {
                s.tick()
            }
        }
        draw()
        sound.update(s)
        if (s.finished) {
            audible()
        }
    }
    resize()
    low.onchange = resize
    gentle.onchange = resize
    globalThis.addEventListener('resize', resize)
    input()
    if (query.has('lab')) {
        const { controls } = await import('./controls.ts')
        controls(view, s, begin, draw)
    }
    draw()
    start.textContent = 'Go swimming  →'
    start.disabled = false
    requestAnimationFrame(animate)
}
void main().catch((error: unknown) => {
    start.textContent = 'Please enable WebGL 2 or WebGPU'
    console.error(error)
})
