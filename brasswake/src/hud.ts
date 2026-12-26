import { brass, dark, disk } from './art.ts'
import type { Input } from './input.ts'
import { workshop } from './knock.ts'
import { east, places, south } from './land.ts'
import type { Game } from './life.ts'
import { itemNames } from './life.ts'
import { gate } from './menus/gate.ts'
import { button, cues, panel, slot, tooltip, icon } from './menus/index.ts'
import type { Icon } from './menus/index.ts'
import { identify, label, sizeKey, still } from './menus/roll.ts'
import { TAU, clamp } from './mesh.ts'
import type { music } from './music.ts'
import { levels } from './quality.ts'
import type { Quality } from './quality.ts'
import type { View } from './renderer.ts'
import type { World } from './world.ts'

function pen(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d')
    if (!ctx) {
        throw new Error('Canvas needed')
    }
    return ctx
}
function atlas(world: World) {
    const page = document.createElement('canvas')
    page.width = page.height = 580
    const c = pen(page)
    for (let i = 0; i < 145 ** 2; i++) {
        c.fillStyle = `#${(world.land.color[i] ?? 0).toString(16).padStart(6, '0')}`
        c.fillRect((i % 145) * 4, Math.floor(i / 145) * 4, 4, 4)
    }
    c.translate(290, 290)
    c.scale(4, 4)
    c.fillStyle = '#998879'
    for (const i of [-1, 1]) {
        for (const j of [-1, 1]) {
            c.fillRect(i * 12 - 7, j * 19 - 1, 14, 2)
            c.fillRect(j * 19 - 1, i * 12 - 7, 2, 14)
        }
    }
    for (const h of world.houses) {
        c.fillStyle = '#38281e'
        c.fillRect(h.target.x - 2.8, h.target.z - 5, 5.6, 5.6)
        c.fillStyle = '#925137'
        c.fillRect(h.target.x - 2.35, h.target.z - 4.6, 4.7, 4.7)
    }
    for (const o of world.trees) {
        disk(c, o.x, o.z, 1.08, '#354e1c')
    }
    return page
}
const items: Icon[] = ['axe', 'fishing', 'pick', 'horn', 'wood', 'fish', 'ore', 'brooch', 'apple']
const descriptions = [
    'A sharp edge and a wobbly handle.',
    'Bream bite near the south bridge.',
    'Useful on star ore.',
    'Calls the town to the square.',
    'Trade it at the apple stand.',
    'A bream of modest ambitions.',
    'Try the anvil in Bellwick.',
    'Very nearly symmetrical.',
    'The good side faces up.',
]

export function hud(
    ink: HTMLCanvasElement,
    v: View,
    world: World,
    play: Game,
    ui: Input,
    song: ReturnType<typeof music>,
    counts: { triangles: number; calls: number; passes: number; bytes: number },
    quality: Quality,
) {
    const c = pen(ink)
    const map = atlas(world)
    const { state } = play
    const { hero } = state
    const slider = document.querySelector<HTMLInputElement>('#population')
    if (slider) {
        slider.value = String(state.count)
        slider.addEventListener('input', () => {
            state.count = Number(slider.value)
        })
    }

    let bottom = 0
    let h = 0
    let mx = 0
    let my = 0,
        r = 0
    let top = 0,
        w = 0
    function size() {
        const style = getComputedStyle(document.body)
        w = v.width
        h = v.height

        top = Number.parseFloat(style.paddingTop) + 12

        bottom = h - 110 - Number.parseFloat(style.paddingBottom)
        r = w < 600 || h < 500 ? 47 : 71
        mx = w - r - 23 - Number.parseFloat(style.paddingRight)
        my = top + r + 12
    }
    function mapView() {
        disk(c, mx, my, r + 12, '#101d33')
        disk(c, mx, my, r + 10, '#b38949')
        disk(c, mx, my, r + 8, '#213a56')
        disk(c, mx, my, r + 5, '#365574')
        disk(c, mx, my, r + 3, dark)
        c.save()
        c.beginPath()
        c.arc(mx, my, r, 0, TAU)
        c.clip()
        c.translate(mx, my)
        c.rotate(-state.yaw)
        const f = r / 24
        c.fillStyle = '#247dad'
        c.fillRect(-r * 2, -r * 2, r * 4, r * 4)
        c.imageSmoothingEnabled = false
        c.drawImage(map, (-72.5 - hero.x) * f, (-72.5 - hero.z) * f, 145 * f, 145 * f)
        for (let i = 0; i < state.count; i++) {
            const p = state.people[i]?.target
            if (p && Math.abs(p.x - hero.x) < 24 && Math.abs(p.z - hero.z) < 24) {
                const x = (p.x - hero.x) * f,
                    y = (p.z - hero.z) * f
                c.fillStyle = '#332310'
                c.fillRect(x - 1.5, y - 1.5, 3, 3)
                c.fillStyle = '#f8e66c'
                c.fillRect(x - 1, y - 1, 2, 2)
            }
        }
        if (state.destination >= 0) {
            disk(c, (east(state.destination) - hero.x) * f, (south(state.destination) - hero.z) * f, 4, 'red')
        }
        disk(c, 0, 0, 4, dark)
        disk(c, 0, 0, 3, 'white')
        c.restore()
        for (let i = 0; i < 8; i++) {
            const a = (i * TAU) / 8
            const x = mx + Math.sin(a) * (r + 7),
                y = my - Math.cos(a) * (r + 7)
            disk(c, x, y, 2.6, dark)
            disk(c, x, y, 1.7, brass)
        }
        const nx = mx - Math.sin(state.yaw) * (r + 5),
            ny = my - Math.cos(state.yaw) * (r + 5)
        disk(c, nx, ny, 11, dark)
        disk(c, nx, ny, 9, '#962917')
        label(c, 'N', nx, ny)
    }
    const root = document.createElement('div')
    root.id = 'town'
    document.body.append(root)
    const sign = document.createElement('header')
    sign.className = 'weave'
    const place = document.createElement('div')
    const when = document.createElement('small')
    sign.append(place, when)
    const intro = document.createElement('div')
    intro.className = 'weave binding'
    intro.id = 'intro'
    intro.innerHTML = `${gate}Brasswake`
    const skip = button('Skip flight')
    skip.id = 'skip'
    skip.addEventListener('click', () => {
        state.flight = false
        song.unlock()
    })
    const sounds = cues(workshop(song.out))
    const dock = document.createElement('nav')
    dock.className = 'weave'
    const tools = [
        button('Bag', 'bag'),
        button('Map', 'map'),
        button('Horn', 'horn'),
        button('Sound', 'sound'),
        button('Meter', 'meter'),
    ]
    const names = ['Satchel', 'World map', 'Muster horn', 'Sound', 'Frame meter']
    for (const [i, key] of tools.entries()) {
        key.id = `tool-${i}`
        key.setAttribute('aria-label', names[i] ?? '')
        dock.append(key)
        tooltip(key, names[i] ?? '')
        key.addEventListener('click', () => {
            if (i === 3) {
                song.toggle()
                play.tell(song.enabled() ? 'Sound on' : 'Sound off')
            } else {
                song.unlock()
                if (i === 2) {
                    play.use(world.horn)
                    ui.open = -1
                } else {
                    if (song.enabled()) {
                        sounds.cloth()
                    }
                    ui.open = ui.open === i ? -1 : i
                }
            }
            ui.menu = false
            refresh()
        })
    }
    const toast = document.createElement('div')
    toast.className = 'bw-toast'
    toast.setAttribute('role', 'status')
    const grid = document.createElement('div')
    grid.className = 'grid'
    const bag = panel('Satchel', grid)
    bag.id = 'satchel'
    const sheet = document.createElement('button')
    sheet.id = 'atlas'
    sheet.setAttribute('aria-label', 'Walk on map')
    sheet.append(map)
    const dot = document.createElement('span')
    sheet.append(dot)
    sheet.addEventListener('click', (e) => {
        const rect = sheet.getBoundingClientRect()
        if (e.detail) {
            play.walk(
                ((e.clientX - rect.left) / rect.width - 0.5) * 145,
                ((e.clientY - rect.top) / rect.height - 0.5) * 145,
            )
        } else {
            play.walk(0, 4)
        }
        close()
    })
    const legend = document.createElement('div')
    legend.className = 'bw-row'
    for (const p of places) {
        const destination = button(p.name)
        destination.addEventListener('click', () => {
            play.walk(p.x, p.z)
            close()
        })
        legend.append(destination)
    }
    const atlasPanel = panel('World map', sheet, legend)
    const stats = document.createElement('div')
    const weather = button('Change sky')
    const cycle = button('Day / night')
    weather.addEventListener('click', () => {
        state.weather = state.weather ? 0 : 1
    })
    cycle.addEventListener('click', () => {
        state.shift = (state.shift + 90) % 180
    })
    const options = document.createElement('div')
    options.className = 'bw-row'
    const levelKeys = ['Auto', ...levels].map((l, i) => {
        const k = button(l)
        k.addEventListener('click', () => quality.select(i - 1))
        return k
    })
    options.append(weather, cycle, sizeKey(), ...levelKeys)
    const meter = panel('Frame meter', stats, options)
    if (slider) {
        slider.hidden = false
        stats.after(slider)
    }
    const choose = panel('Choose an action')
    const panels = [bag, atlasPanel, undefined, undefined, meter, choose]
    function close() {
        const active = ui.open
        ui.open = -1
        ui.menu = false
        refresh()
        tools[active]?.focus({ preventScroll: true })
    }
    root.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && (ui.menu || ui.open !== -1)) {
            event.preventDefault()
            close()
        }
    })
    for (const pane of panels) {
        if (!pane) {
            continue
        }
        pane.classList.add('binding')
        const x = button('×')
        x.className += ' exit'
        x.setAttribute('aria-label', 'Close')
        x.addEventListener('click', close)
        pane.append(x)
        pane.hidden = true
        root.append(pane)
    }
    root.append(sign, intro, skip, dock, toast)
    let open = -1
    let cache = ''
    function refresh() {
        const current = ui.menu ? 5 : ui.open
        if (open === current) {
            return
        }
        open = current
        for (const [i, pane] of panels.entries()) {
            if (!pane) {
                continue
            }
            pane.hidden = i !== open
            tools[i]?.setAttribute('aria-expanded', String(i === open))
        }
        if (open === 5) {
            choose.querySelector('.bw-row')?.remove()
            const actions = document.createElement('div')
            actions.className = 'bw-row'
            const o = ui.hover
            const noun = o?.name ?? (ui.ground === 'Water' ? 'Water' : 'Ground')
            const walk = button('Walk here')
            const examine = button(`Examine ${noun}`)
            const cancel = button('Cancel')
            if (o) {
                const use = button(`${o.verb} ${noun}`)
                use.classList.add('bw-primary')
                use.addEventListener('click', () => {
                    play.use(o)
                    close()
                })
                actions.append(use)
            }
            walk.addEventListener('click', () => {
                play.walk(ui.gx, ui.gz)
                close()
            })
            examine.addEventListener('click', () => {
                play.tell(o?.note ?? 'It was here first.')
                close()
            })
            cancel.addEventListener('click', close)
            actions.append(walk, examine, cancel)
            choose.append(actions)
        }
        if (open !== -1) {
            panels[open]?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
        }
    }
    function drawer(t: number, day: number) {
        refresh()
        const hour = (12 + Math.floor((t + state.shift) / 7.5)) % 24
        const minute = Math.floor(t * 8) % 60
        const sky = state.weather ? (state.area === 1 ? 'Snow' : 'Rain') : day < 0.25 ? 'Night' : 'Clear'
        const zone = places[state.area]?.name ?? ''
        const stamp = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} · ${sky}`
        if (when.textContent !== stamp || place.textContent !== zone) {
            place.textContent = zone
            sign.querySelector('svg')?.remove()
            sign.insertAdjacentHTML('afterbegin', icon(day < 0.25 ? 'moon' : 'sun'))
            when.textContent = stamp
        }
        const audio = tools[3]
        const on = song.enabled()
        if (audio && audio.dataset['on'] !== String(on)) {
            audio.dataset['on'] = String(on)
            audio.querySelector('svg')?.remove()
            audio.insertAdjacentHTML('afterbegin', icon(on ? 'sound' : 'mute'))
            audio.setAttribute('aria-pressed', String(on))
        }
        if (open === 0 && cache !== state.bag.join(',')) {
            cache = state.bag.join(',')
            grid.replaceChildren()
            for (let i = 0; i < 12; i++) {
                const n = state.bag[i] ?? 0
                const title = itemNames[i] ?? 'Empty place'
                const key = slot(n ? title : 'Empty place', n ? items[i] : undefined, n > 1 ? n : undefined)
                key.disabled = !n
                if (n) {
                    const note = descriptions[i] ?? ''
                    identify(key, title, note, true)
                    key.addEventListener('click', () => {
                        if (song.enabled()) {
                            sounds.brass()
                        }
                        play.tell(`${title} · ${note}`)
                    })
                }
                grid.append(key)
            }
        }
        if (open === 1) {
            dot.style.left = `${50 + (hero.x * 100) / 145}%`
            dot.style.top = `${50 + (hero.z * 100) / 145}%`
        }
        if (open === 4) {
            stats.textContent = `${counts.triangles.toLocaleString('en-US')} triangles · ${counts.calls} calls
${avg.toFixed(1)} ms · ${Math.round(1000 / avg)} fps · ${state.count} residents
${levels[quality.level]} · ${counts.passes} passes · ${(counts.bytes / 1048576).toFixed(1)} MiB`
            for (const [i, k] of levelKeys.entries()) {
                k.setAttribute('aria-pressed', String(quality.manual === i - 1))
            }
        }
        const line = t < state.end ? state.line : ''
        if (toast.textContent !== line) {
            toast.textContent = line
        }
    }
    let avg = 16.67
    const xs = new Float32Array(7),
        ys = new Float32Array(7)
    const said = Array.from({ length: 7 }, () => '')
    function speech(t: number) {
        let n = 0
        const max = w < 600 ? 2 : 3
        v.project(hero.x, hero.y + 1.54, hero.z)
        const center = v.sy,
            clearance = v.f / v.depth
        for (let i = 0; i < state.count; i++) {
            const p = state.people[i]
            if (!p) {
                continue
            }
            const a = p.target
            const hover = p.speech > t
            const turn = Math.floor(t / 3.6)
            if (!hover && (n >= max || (i + turn * 7) % 11 !== 1)) {
                continue
            }
            if (!v.project(a.x, a.y + (p.hat === 1 ? 2.59 : 2.29), a.z) || v.depth > 26 || v.depth < 2) {
                continue
            }
            const x = v.sx,
                y = v.sy
            if (x < p.line.length * 6 || x > w - p.line.length * 6 || y < top + 102 || y > bottom - 23) {
                continue
            }
            if (
                !hover &&
                Math.abs(x - w * 0.5) < clearance * 0.52 + p.line.length * 4 &&
                Math.abs(y - center) < clearance * 1.12
            ) {
                continue
            }
            let fit = true
            for (let j = 0; j < n; j++) {
                if (said[j] === p.line || (Math.abs(x - (xs[j] ?? 0)) < 240 && Math.abs(y - (ys[j] ?? 0)) < 46)) {
                    fit = false
                }
            }
            if (fit || hover) {
                said[n] = p.line
                xs[n] = x
                ys[n++] = y
                label(c, p.line, x, y)
            }
        }
        state.hits.draw(c, v, t)
        if (t - state.rise < 1.7 && v.project(hero.x, hero.y + 2, hero.z)) {
            label(c, state.pop, v.sx + 15, v.sy - (still.matches ? 0 : 31 * (t - state.rise)), '#9dffcb')
        }
    }
    ui.hint = (x, y) => (Math.hypot(x - mx, y - my) < r + 12 ? 'Walk on map' : '')
    ui.tap = (x, y) => {
        if (ui.menu || ui.open !== -1) {
            close()
            return true
        }
        if (Math.hypot(x - mx, y - my) < r + 12) {
            const dx = ((x - mx) * 24) / r,
                dz = ((y - my) * 24) / r
            play.walk(hero.x + dx * v.co - dz * v.si, hero.z + dx * v.si + dz * v.co)
            return true
        }
        return false
    }
    function draw(t: number, dt: number, day: number) {
        if (w !== v.width || h !== v.height) {
            size()
        }
        c.clearRect(0, 0, w, h)
        avg += (dt * 1000 - avg) * 0.06
        if (state.weather) {
            c.fillStyle = '#c8edff75'
            for (let i = 0; i < w * 0.35; i++) {
                const y = (t * (state.area === 1 ? 59 : 540) + i * 317) % h
                const x = (i * 173.51 - y * 0.17 + w) % w
                if (state.area === 1) {
                    c.fillRect(x, y, 2, 2)
                } else {
                    const length = 2 + (i % 5)
                    c.fillRect(x, y, 1.2, length)
                    c.fillRect(x - 1, y + length, 1.2, length)
                }
            }
        }
        sign.hidden = dock.hidden = state.flight
        intro.hidden = !state.flight || t > 6.5
        skip.hidden = !state.flight
        if (state.flight) {
            return
        }
        speech(t)
        drawer(t, day)
        mapView()
        const elapsed = t - ui.cross
        if (elapsed < 0.7) {
            const n = 1 - clamp(elapsed / 0.7)
            c.fillStyle = '#ffda27'
            for (let i = -3; i <= 3; i++) {
                c.fillRect(ui.cx + i * 3 * n - 2, ui.cy + i * 3 * n - 2, 4, 4)
                c.fillRect(ui.cx + i * 3 * n - 2, ui.cy - i * 3 * n - 2, 4, 4)
            }
        }
        if (!ui.menu && ui.mx >= 0 && ui.open === -1) {
            const hint = ui.hot || (ui.hover ? `${ui.hover.verb} ${ui.hover.name}` : ui.ground)
            label(c, hint, ui.mx, ui.my - 30, '#ffe39f')
        }
    }
    return draw
}
