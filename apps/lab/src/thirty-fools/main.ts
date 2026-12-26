import { setText } from '@cutaway/shell'

import { burst, frame, portrait, racer, ribbon, warning } from './actors.ts'
import { box, island, pen, place, sun, view, world } from './art.ts'
import { cast } from './cast.ts'
import { HZ, clamp, drive, stage } from './drive.ts'
import type { Run } from './drive.ts'

import './style.css'

function element<K extends keyof HTMLElementTagNameMap>(tag: K, id = '') {
    const node = document.querySelector<HTMLElementTagNameMap[K]>(id ? `#${id}` : tag)
    if (!(node instanceof HTMLElement) || node.localName !== tag) {
        throw new Error(`Missing ${tag} ${id}`)
    }
    return node
}

const scene = element('canvas', 'island')
const race = element('canvas', 'race')
const c = pen(race)
const face = element('canvas', 'face')
const trace = element('canvas', 'trace')
const tick = element('input', 'tick')
const needle = element('div', 'needle')
const ahead = element('div', 'ahead')
const strip = element('div', 'window')
const hint = element('strong', 'hint')
const speed = element('b', 'speed')
const status = element('span', 'status')
const time = element('b', 'time')
const pause = element('button', 'pause')
const go = element('button', 'go')
const retry = element('button', 'retry')
const clock = element('div', 'clock')
const footer = element('footer')
const result = element('section', 'result')
const comparison = element('div', 'comparison')
const score = element('b', 'score')
const gallery = element('div', 'gallery')
const replay = element('button', 'replay')

type Mode = 'watch' | 'pick' | 'duel' | 'done' | 'end'
let mode: Mode = 'watch'
let paused = false
let index = 0
let total = 0
let best = 0
let start = 0
let playhead = 0
let elapsed = 0
let last = 0
let v = view(1, 1)
let topPx = 0
let ratio = 1

function course(i: number) {
    const d = cast[i]
    if (!d) {
        throw new Error('Missing driver')
    }
    return stage(d)
}
let s = course(0)
let before = drive(s)
let after = before
let trouble: number[] = []
const lastTick = () => before.frames.length - 2
const gain = () => before.seconds - after.seconds
const seconds = (n: number) => `${n.toFixed(2)}s`
const signed = (n: number) => `${n < -0.005 ? '−' : '+'}${seconds(Math.abs(n))}`
const count = (n: number) => String(n).padStart(2, '0')

function chart() {
    trace.width = trace.clientWidth * ratio
    trace.height = trace.clientHeight * ratio
    const p = pen(trace)
    const w = trace.width
    const h = trace.height
    for (let x = 0; x < w; x += 4 * ratio) {
        const f = frame(before, (x / w) * lastTick())
        const size = (f.v / 32) * h * 0.8
        box(p, x, h - size, 3 * ratio, size, f.spin || f.scare ? '#ff684c' : f.brake ? '#ffb54a' : '#639ab7')
    }
    for (const t of trouble) {
        const x = (w * t) / lastTick()
        box(p, x - 3 * ratio, 0, 6 * ratio, 6 * ratio, '#ff624b', 2 * ratio)
    }
}

function resize() {
    ratio = Math.min(2, devicePixelRatio)
    const w = race.clientWidth
    const h = race.clientHeight
    for (const canvas of [scene, race]) {
        canvas.width = w * ratio
        canvas.height = h * ratio
    }
    topPx = clock.getBoundingClientRect().bottom + 6
    v = view(w, footer.getBoundingClientRect().top - topPx - 12)
    result.style.top = `${topPx + v.height / 2}px`
    const background = pen(scene)
    background.scale(ratio, ratio)
    background.translate(0, topPx)
    island(background, s, v)
    chart()
    draw()
}

/** Compare arrival times at the same road distance, including a fractional finish tick. */
function arrival(run: Run, m: number) {
    let a = 0
    let b = run.frames.length - 1
    while (a + 1 < b) {
        const mid = Math.floor((a + b) / 2)
        if (frame(run, mid).m < m) {
            a = mid
        } else {
            b = mid
        }
    }
    const left = frame(run, a).m
    return (a + (m - left) / (frame(run, b).m - left)) / HZ
}

function position(t: number) {
    const percent = clamp(t / lastTick(), 0, 1) * 100
    needle.style.left = `${percent}%`
    ahead.hidden = mode !== 'duel'
    if (!ahead.hidden) {
        // The two pointers line up when both cars cover the same distance.
        const m = Math.min(s.track.lengthM, frame(after, t).m)
        ahead.style.left = `${Math.min(100, (arrival(before, m) / before.seconds) * 100)}%`
    }
    tick.value = String(Math.min(Math.floor(t), lastTick()))
    strip.hidden = mode === 'watch' || mode === 'end'
    if (!strip.hidden) {
        strip.style.left = `${(start / lastTick()) * 100}%`
        strip.style.width = `${(Math.min(lastTick() - start, HZ) / lastTick()) * 100}%`
    }
}

function draw() {
    const watching = mode === 'watch'
    const picking = mode === 'pick'
    const run = watching || picking ? before : after
    const f = frame(run, playhead)
    const age = playhead - start
    const lead = playhead >= after.seconds * HZ ? gain() : arrival(before, f.m) - Math.floor(playhead) / HZ
    const value =
        mode === 'end'
            ? seconds(total)
            : picking
              ? seconds(start / HZ)
              : watching
                ? seconds(playhead / HZ)
                : signed(lead)
    setText(time, value)
    if (mode === 'duel') {
        setText(status, lead < -0.005 ? 'TIME LOST' : 'TIME SAVED')
        if (age >= HZ) {
            setText(hint, Math.abs(lead) < 0.005 ? 'Neck and neck!' : lead > 0 ? 'You’re ahead!' : 'Ghost ahead!')
        }
    }
    setText(speed, mode === 'end' ? '' : mode === 'done' ? `Best ${signed(best)}` : `${Math.round(f.v * 3.6)} km/h`)
    position(playhead)
    c.clearRect(0, 0, race.width, race.height)
    c.save()
    c.scale(ratio, ratio)
    c.translate(0, topPx)
    world(c, v)
    for (const t of trouble) {
        if (picking || (watching && t < playhead - HZ)) {
            warning(c, v, s, frame(before, t))
        }
    }
    if (picking || mode === 'duel') {
        ribbon(c, s, frame(before, start), frame(before, start + HZ))
    }
    if (mode === 'duel') {
        racer(c, v, s, before, playhead, true, false)
    }
    const glow = mode === 'duel' && age < HZ
    racer(c, v, s, run, playhead, false, glow)
    if (picking || glow) {
        c.save()
        const p = s.track.at(f.m)
        place(c, p, f.n)
        c.rotate(-p.angle - v.angle)
        const k = Math.max(1, 4 / v.scale)
        c.translate(0, 10 * k)
        burst(c, picking ? '1 SEC' : seconds(1 - age / HZ), sun, k)
        c.restore()
    }
    c.restore()
}

function setPause(on: boolean) {
    paused = on
    pause.classList.toggle('play', on)
    pause.ariaLabel = on ? 'Resume' : 'Pause'
    pause.querySelector('path')?.setAttribute('d', on ? 'M6 4l13 8-13 8z' : 'M8 5v14M16 5v14')
}

function show(next: Mode) {
    mode = next
    document.body.dataset['mode'] = mode
    setPause(false)
    pause.disabled = mode !== 'watch' && mode !== 'duel'
    retry.hidden = mode !== 'done'
    tick.disabled = mode === 'end'
    replay.disabled = mode === 'end'
    result.hidden = mode !== 'done' && mode !== 'end'
    gallery.hidden = mode !== 'end'
    const final = index === cast.length - 1
    element('em', 'quote').textContent = s.driver.quote
    switch (next) {
        case 'watch': {
            playhead = 0
            status.textContent = 'SOLO LAP'
            hint.textContent = 'Watch for trouble'
            go.textContent = 'Pick a second'
            break
        }
        case 'pick': {
            playhead = start
            status.textContent = 'START AT'
            hint.textContent = 'Drag to place 1 second'
            go.textContent = 'Drive perfectly for 1s'
            break
        }
        case 'duel': {
            after = drive(s, start, before)
            playhead = start
            elapsed = 0
            status.textContent = 'TIME SAVED'
            hint.textContent = 'You vs. the ghost'
            go.textContent = 'Skip to finish'
            break
        }
        case 'done': {
            playhead = Math.max(after.frames.length, before.frames.length) - 1
            best = Math.max(best, gain())
            status.textContent = gain() < -0.005 ? 'TIME LOST' : 'TIME SAVED'
            hint.textContent =
                gain() > 1
                    ? 'What a save!'
                    : gain() > 0.005
                      ? 'A little quicker!'
                      : gain() < -0.005
                        ? 'Oops. Slower!'
                        : 'Same lap!'
            if (Math.abs(gain()) < 0.005) {
                element('em', 'quote').textContent = '“Did you do something?”'
            }
            score.textContent = gain() < -0.005 ? 'Ouch!' : gain() < 0.005 ? 'Déjà vu!' : signed(gain())
            comparison.textContent = `${seconds(before.seconds)}  →  ${seconds(after.seconds)}`
            go.textContent = final ? 'Finish' : 'Next fool'
            break
        }
        case 'end': {
            status.textContent = 'TOTAL SAVED'
            score.textContent = seconds(total)
            comparison.textContent = '30 fools • Best saves'
            gallery.replaceChildren()
            for (const j of cast.keys()) {
                const pic = document.createElement('canvas')
                pic.width = 200
                pic.height = 200
                portrait(pic, j)
                gallery.append(pic)
            }
            element('small', 'number').textContent = '30 / 30'
            element('h2', 'name').textContent = 'Class dismissed!'
            element('em', 'quote').textContent = '“We’ll take the bus.”'
            hint.textContent = 'All thirty finished'
            go.textContent = 'Play again'
            break
        }
    }
    draw()
}

function load(i: number) {
    index = i
    s = course(index)
    before = drive(s)
    after = before
    trouble = []
    for (const [t, f] of before.frames.entries()) {
        if (f.spin === 1.5 * HZ || f.scare === 2.5 * HZ - 1) {
            trouble.push(t)
        }
    }
    best = 0
    start = 0
    tick.max = String(lastTick())
    portrait(face, index)
    element('small', 'number').textContent = `FOOL ${count(index + 1)} / 30`
    element('h2', 'name').textContent = s.driver.name
    show('watch')
    resize()
}

function choose(t: number) {
    if (mode === 'end') {
        return
    }
    start = clamp(Math.round(t), 0, lastTick())
    show('pick')
}

function advance() {
    switch (mode) {
        case 'watch': {
            // Give the first lap a useful example, then let the player judge the approach.
            choose((trouble[0] ?? HZ * 2) - HZ * (index === 0 ? 1.65 : 2.5))
            break
        }
        case 'pick': {
            show('duel')
            break
        }
        case 'duel': {
            show('done')
            break
        }
        case 'done': {
            total += best
            if (index === cast.length - 1) {
                show('end')
            } else {
                load(index + 1)
            }
            break
        }
        case 'end': {
            total = 0
            load(0)
            break
        }
    }
}

function tap(e: PointerEvent) {
    const x = (e.clientX - v.width / 2) / v.scale
    const y = (e.clientY - topPx - v.height / 2) / v.scale
    const u = 73 + (v.angle ? y : x)
    const w = 45 + (v.angle ? -x : y)
    let nearest = -1
    let distance = 14 ** 2
    for (let t = 0; t <= lastTick(); t++) {
        const p = s.track.at(frame(before, t).m)
        const d = (u - p.x) ** 2 + (w - p.y) ** 2
        if (d < distance) {
            distance = d
            nearest = t
        }
    }
    if (nearest >= 0) {
        choose(nearest)
    }
}

race.addEventListener('pointerdown', (e) => {
    race.setPointerCapture(e.pointerId)
    tap(e)
})
race.addEventListener('pointermove', (e) => {
    if (race.hasPointerCapture(e.pointerId)) {
        tap(e)
    }
})
tick.addEventListener('input', () => choose(tick.valueAsNumber))
pause.addEventListener('click', () => setPause(!paused))
replay.addEventListener('click', () => {
    if (mode !== 'end') {
        show('watch')
    }
})
go.addEventListener('click', advance)
retry.addEventListener('click', () => choose(start))
document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) {
        return
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        choose(playhead + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? HZ : 1))
    } else if (!e.repeat) {
        if (e.key === 'p') {
            pause.click()
        }
        if (e.key === 'r' && mode !== 'end') {
            show('watch')
        }
        if (e.key === 't' && mode === 'done') {
            choose(start)
        }
        if (e.key === ' ' || e.key === 'Enter') {
            if (e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) {
                return
            }
            e.preventDefault()
            if (paused) {
                setPause(false)
            } else {
                advance()
            }
        }
    }
})

function animate(ms: number) {
    const dt = clamp((ms - last) / 1000, 0, 0.08)
    last = ms
    if (!paused && (mode === 'watch' || mode === 'duel')) {
        if (mode === 'watch') {
            const f = frame(before, playhead)
            playhead += dt * HZ * (f.spin > HZ * 0.7 || f.scare > HZ * 1.5 ? 1.3 : 2.2)
            if (playhead >= before.seconds * HZ) {
                advance()
            }
        } else {
            elapsed += dt
            const pace = Math.abs(gain()) < 0.005 ? 5 : 3
            playhead += dt * HZ * (elapsed < 1 ? 1 : elapsed < 3 ? 1.5 : pace)
            if (playhead >= Math.max(after.seconds, before.seconds) * HZ) {
                advance()
            }
        }
        draw()
    }
    requestAnimationFrame(animate)
}

window.addEventListener('resize', resize)
load(0)
requestAnimationFrame(animate)
