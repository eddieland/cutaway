import { createGfx } from '@cutaway/gfx'

import { badge, entries, feedback, visit, distanceTo, nearby, stops } from './attempts.ts'
import { delta } from './bay.ts'
import { actions, course, tide, finalRun, pace } from './pace.ts'
import { instruction } from './relay.ts'
import { Sound } from './sound.ts'
import { Swim } from './swim.ts'
import { View } from './view.ts'

import './style.css'

function element<T extends HTMLElement = HTMLElement>(id: string, type?: new () => T): T {
    const el = document.querySelector<T>(`#${id}`)
    if (!el || (type && !(el instanceof type))) {
        throw new Error(id)
    }
    return el
}
const canvas = element('bay', HTMLCanvasElement)
const start = element('start', HTMLButtonElement)
const chart = element('chart', HTMLDialogElement)
const explore = element('map')
const use = element('use')
const menu = element('menu', HTMLDialogElement)
const gentle = element('gentle', HTMLInputElement)
const low = element('low', HTMLInputElement)
const arrow = element('course')
const task = element('task')
const dive = element('dive')
const air = element('air', HTMLMeterElement)
const score = element('score')
const sounding = element('sounding')
let floorM = -1
const help = element('help')
const progress = element('progress', HTMLProgressElement)
const finish = element('finish')
const play = element('play')
const buttons = element('actions')
const pause = element('pause')
const result = element('result')
const query = new URLSearchParams(location.search)
const s = new Swim()
const sound = new Sound()
const mute = element('mute', HTMLInputElement)
const volume = element('volume')
function audible() {
    volume.textContent = mute.checked ? 'Sound off' : 'Sound on'
    volume.setAttribute('aria-pressed', String(!mute.checked))
    sound.enable(
        !title && !menu.open && !chart.open && !s.clock.paused && !mute.checked && !document.hidden && !s.finished,
    )
}
const touch = matchMedia('(pointer:coarse)').matches
const directions = touch ? 'Hold Swim to follow · Slide it to steer' : 'WASD to swim · F to follow · Space to dive'
const keys = new Set<string>()
function clearInput() {
    keys.clear()
    s.release()
}
function leaveStop() {
    if (s.trip || s.attached) {
        visit(s, null)
    }
}
gentle.checked = matchMedia('(prefers-reduced-motion: reduce)').matches
let title = true
let then = 0

function begin() {
    keys.clear()
    Object.assign(s, new Swim())
    finish.hidden = true
    title = false
    element('welcome').hidden = true
    element('play').hidden = false
    then = 0
}
function openMenu() {
    clearInput()
    element('story').hidden = !title
    element('directions').textContent =
        `${directions}. Drag to look. Tap the arrow to turn. Hold Dive, then release to rise.`
    element('resume').textContent = title ? 'Back' : 'Keep swimming'
    menu.showModal()
    audible()
}
function submerge() {
    const rise = s.rising
    leaveStop()
    if (rise) {
        s.kickUp()
    } else if (!s.catching) {
        s.diving = true
    }
}
function openChart() {
    clearInput()
    const places = element('places')
    places.replaceChildren()
    for (const [stop, label] of entries) {
        const button = document.createElement('button')
        const distance = Math.round(distanceTo(s, stop))
        button.textContent = distance > 0 ? `${label} · ${distance} m` : label
        button.addEventListener('click', () => {
            visit(s, stop)
            chart.close()
        })
        places.append(button)
    }
    chart.showModal()
    audible()
}
function input(view: View) {
    explore.addEventListener('click', openChart)
    element('cancel').addEventListener('click', () => chart.close())
    chart.addEventListener('close', () => {
        then = 0
    })
    use.addEventListener('click', () => visit(s, s.trip || s.attached ? null : nearby(s)))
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
    element('again').addEventListener('click', launch)
    element('about').addEventListener('click', openMenu)
    element('pause').addEventListener('click', openMenu)
    element('resume').addEventListener('click', () => menu.close())
    menu.addEventListener('close', () => {
        then = 0
    })
    const swim = element('swim')
    let padX = 0
    let padY = 0
    swim.addEventListener('pointerdown', (e) => {
        leaveStop()
        if (s.hand.facing(s) && s.hand.take(s)) {
            return
        }
        s.glideUntil = s.clock.timeS + pace.assistS
        padX = e.clientX
        padY = e.clientY
        swim.setPointerCapture(e.pointerId)
        s.guide = true
    })
    swim.addEventListener('pointermove', (e) => {
        if (!swim.hasPointerCapture(e.pointerId)) {
            return
        }
        const dx = e.clientX - padX
        const dy = e.clientY - padY
        s.guide = Math.hypot(dx, dy) < 12
        if (!s.guide) {
            s.glideUntil = -10
        }
        s.forward = s.guide ? 0 : dy > 30 ? -1 : 1
        s.turn = s.guide ? 0 : Math.max(-1, Math.min(1, dx / 74))
    })
    swim.addEventListener('lostpointercapture', () => {
        s.forward = 0
        s.turn = 0
        s.guide = false
    })
    let pressedAt = -1
    let startX = 0
    let startY = 0
    let steering = false
    function pressDive() {
        pressedAt = s.clock.timeS
        submerge()
    }
    function releaseDive() {
        if (pressedAt >= 0 && s.diving && s.clock.timeS - pressedAt >= pace.holdS) {
            s.kickUp()
        }
        pressedAt = -1
        if (steering) {
            s.forward = 0
            s.turn = 0
            steering = false
        }
    }
    dive.addEventListener('pointerdown', (e) => {
        dive.setPointerCapture(e.pointerId)
        startX = e.clientX
        startY = e.clientY
        pressDive()
    })
    dive.addEventListener('pointermove', (e) => {
        if (!dive.hasPointerCapture(e.pointerId)) {
            return
        }
        const dx = e.clientX - startX
        const dy = e.clientY - startY
        steering ||= Math.hypot(dx, dy) > 15
        if (steering) {
            s.forward = dy > 34 ? -1 : 1
            s.turn = Math.max(-1, Math.min(1, dx / 76))
        }
    })
    dive.addEventListener('lostpointercapture', releaseDive)
    dive.addEventListener('click', (e) => {
        if (e.detail === 0) {
            submerge()
        }
    })
    arrow.addEventListener('click', () => {
        s.yaw = s.angle
        s.pitch = Math.atan2(s.targetY - s.y, s.range)
    })
    let pulling = false
    let travel = 0
    let id = -1
    let x = 0
    let y = 0
    canvas.addEventListener('pointerdown', (e) => {
        if (title) {
            return
        }
        canvas.setPointerCapture(e.pointerId)
        // A drag on the wheel belongs to the wheel. One contact gives one effort.
        pulling =
            s.hand.close(s) &&
            view.hitsWheel((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight, 0.4) &&
            (s.hand.straining || s.hand.take(s))
        travel = 0
        id = e.pointerId
        x = e.clientX
        y = e.clientY
    })
    canvas.addEventListener('pointermove', (e) => {
        if (pulling || id !== e.pointerId) {
            return
        }
        travel += Math.hypot(e.clientX - x, e.clientY - y)
        const sensitivity = touch ? 0.007 : 0.004
        s.looked = s.clock.timeS
        s.look((e.clientX - x) * sensitivity, (y - e.clientY) * sensitivity)
        x = e.clientX
        y = e.clientY
    })
    canvas.addEventListener('pointerup', (e) => {
        if (
            id === e.pointerId &&
            !pulling &&
            travel < 13 &&
            s.hand.close(s) &&
            view.hitsWheel((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight)
        ) {
            s.hand.take(s)
        }
    })
    canvas.addEventListener('lostpointercapture', () => {
        id = -1
    })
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
            if ((k === 'f' || k === 'e' || k === 'Enter') && s.hand.facing(s) && s.hand.take(s)) {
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
                pressDive()
            }
            if (['w', 'a', 's', 'd', 'f'].includes(k)) {
                leaveStop()
            }
            keys.add(k)
        } else {
            if (k === ' ') {
                releaseDive()
            }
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
    sounding.hidden = (s.depth < 0.13 && t < tide.anchor) || t >= course.readingOff
    if (!sounding.hidden && floorM !== s.sounding) {
        floorM = s.sounding
        sounding.textContent = `${floorM} m to sand`
    }
    score.textContent = `${s.rings} ${s.rings === 1 ? 'ring' : 'rings'}`
    help.textContent = t < 9 ? directions : t < 17 ? 'Drag the water to look around' : ''
    const near = s.leg === 0 || (s.done && t - s.lastRing > 3) || s.leg > 14 ? nearby(s) : null
    task.textContent = feedback(s) || instruction(s)
    const working = s.hand.straining || s.hand.facing(s)
    task.hidden = working
    help.hidden = working
    explore.hidden = t >= actions.lastCall
    use.hidden = explore.hidden || !(s.trip || s.attached || near)
    use.textContent = s.trip ? 'Stop' : s.attached ? 'Let go' : near ? stops[near] : ''
    progress.hidden = working || s.progress === 0 || s.done || Boolean(s.trip || s.attached)
    progress.value = s.progress
    play.hidden = s.finished
    const folded = t > tide.gather + finalRun.letGoS
    dive.hidden = folded
    buttons.hidden = folded
    pause.hidden = folded
    finish.hidden = !s.finished
    if (s.finished) {
        const sec = Math.floor(s.clock.timeS)
        result.textContent = `${s.rings} gold rings  ·  ${Math.floor(sec / 60)}m ${sec % 60}s  ·  ${badge(s)}`
    }
    air.hidden = s.air > 0.99 || t >= tide.below || folded || play.hidden
    air.value = s.air
    dive.textContent = s.rising ? 'Rise' : s.catching ? 'Breathe' : 'Dive'
    dive.toggleAttribute('disabled', s.catching && !s.rising)
    const angle = delta(s.angle - s.yaw)
    arrow.hidden =
        working ||
        Boolean(s.attached) ||
        (s.done && !s.trip) ||
        t >= tide.gather ||
        Math.abs(angle) < (touch ? 0.36 : 0.76)
    arrow.style.left = angle < 0 ? '14px' : 'auto'
    arrow.style.right = angle < 0 ? 'auto' : '14px'
    arrow.style.rotate = angle < 0 ? '180deg' : '0deg'
}
let tick = () => s.tick()
async function main() {
    const gfx = await createGfx({ canvas, forceWebGL: query.has('gl') || !('gpu' in navigator) })
    void gfx.lost.then(() => {
        query.set('gl', '1')
        location.assign(`?${query.toString()}`)
        return true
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
        // A still postcard for people who prefer reduced motion. The first stroke
        // always starts from the same tide, however long the title was open.
        if (document.hidden || menu.open || chart.open || s.clock.paused || s.finished || (title && view.reduced)) {
            then = 0
            return
        }
        const n = s.clock.beginFrame(then ? (ms - then) / 1000 : 0)
        then = ms
        for (let i = 0; i < n; i++) {
            if (title) {
                s.clock.step()
            } else {
                tick()
            }
        }
        draw()
        sound.update(s)
        if (s.time >= tide.end) {
            audible()
        }
    }
    function refresh() {
        resize()
        if (title || s.clock.paused || menu.open || chart.open || s.finished) {
            draw()
        }
    }
    resize()
    low.addEventListener('change', refresh)
    gentle.addEventListener('change', refresh)
    globalThis.addEventListener('resize', refresh)
    input(view)
    if (query.has('lab')) {
        const { controls } = await import('./controls.ts')
        tick = controls(view, s, begin, draw, audible)
    }
    draw()
    start.textContent = 'Go swimming  →'
    start.disabled = false
    requestAnimationFrame(animate)
}
try {
    await main()
} catch (error) {
    start.textContent = 'Please enable WebGL 2 or WebGPU'
    console.error(error)
}
