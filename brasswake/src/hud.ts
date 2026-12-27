import { bagSize } from './bag/carry.ts'
import { brass, dark, disk } from './art.ts'
import type { Input } from './input.ts'
import { workshop } from './knock.ts'
import { east, places, south } from './land.ts'
import type { Road } from './beasts/field.ts'
import { trophy } from './beasts/prizes.ts'
import { well } from './beasts/well.ts'
import { encounters, sites, sow } from './beasts/road.ts'
import { braid, bush, coins, fibre, itemNames, roll, trophyStart, truffle, wick } from './west/cargo.ts'
import { foot, shell } from './west/places.ts'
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
function atlas(world: World, cleared: boolean, open: boolean) {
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
    for (const site of sites) {
        disk(c, site.x, site.z, 1.85, '#3a1c0c')
        disk(c, site.x, site.z, 1.25, '#ffc64b')
    }
    if (!cleared && !open) disk(c, shell, 0, 1.5, '#943b28')
    c.fillStyle = '#663a23'
    c.fillRect(foot - 6, -3, 6, 6)
    disk(c, foot, 0, 1.6, open ? '#ffd481' : '#986334')
    return page
}
const items: Icon[] = ['axe', 'fishing', 'pick', 'horn', 'wood', 'fish', 'ore', 'brooch', 'apple']
const descriptions = [
    'A sharp edge and a wobbly handle.',
    'Bream bite near the south bridge.',
    'Useful on star ore.',
    'Calls the town to the square.',
    'Two for a ladder at the jig. One for an apple.',
    'A bream of modest ambitions.',
    'Try the anvil in Bellwick.',
    'Very nearly symmetrical.',
    'The good side faces up.',
]

items[fibre] = 'sheaf'
items[wick] = 'echo'
items[braid] = 'sheaf'
items[coins] = 'coins'
items[roll] = 'roll'
descriptions[roll] = 'A brisk walk for the next sixty steps with a free shoulder.'
descriptions[fibre] = 'For binding rungs at the jig.'
descriptions[wick] = 'Cut on the lodge roof for the night carts.'
descriptions[braid] = 'A longer burn. Nell pays extra.'
descriptions[bush] = 'The rigger in Bellwick needs this for the town well.'
descriptions[truffle] = 'Pell wants one for the oven in Bellwick.'
descriptions[coins] = 'Earned in Bellwick.'

export function hud(
    ink: HTMLCanvasElement,
    v: View,
    world: World,
    play: Road,
    ui: Input,
    song: ReturnType<typeof music>,
    counts: { triangles: number; calls: number; passes: number; bytes: number },
    quality: Quality,
) {
    const c = pen(ink)
    const westData = play.west.data
    let map = atlas(world, westData.cleared, westData.open)
    let cleared = westData.cleared
    let lit = westData.open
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
        if (cleared !== westData.cleared || lit !== westData.open) {
            cleared = westData.cleared
            lit = westData.open
            const updated = atlas(world, cleared, lit)
            map.replaceWith(updated)
            map = updated
        }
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
    const shoulder = button('Set ladder down', 'ladder')
    shoulder.onclick = () => { play.west.act('drop'); close() }
    const eat = button('Eat a roll · Walk faster', 'roll')
    eat.onclick = () => {
        if (play.west.work || !state.pack.eat()) return
        play.tell('Sixty quick steps.')
        close()
    }
    const discard = button('Leave one')
    discard.hidden = true
    const bag = panel('Satchel', grid, shoulder, eat, discard)
    const purse = bag.querySelector('h2')!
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
    const trail = document.createElement('div')
    trail.className = 'bw-row road-stops'
    for (const a of play.actors) {
        const stop = button(a.site === well ? well.name : a.site === sow ? 'East road · Rutsow' : a.site.kind)
        stop.addEventListener('click', () => {
            play.use(a.body)
            close()
        })
        trail.append(stop)
    }
    const route = document.createElement('p')
    const directions = 'Salt road north. Rutsow east, then north to the Well.'
    const west = button('West lodge', 'ladder')
    west.onclick = () => {
        play.dismiss()
        play.west.act('lodge')
        close()
    }
    trail.prepend(west)
    const rigger = button('Bellwick · Walk to the rigger')
    rigger.onclick = () => {
        play.returnToRigger()
        close()
    }
    const atlasPanel = panel('World map', rigger, sheet, route, trail, legend)
    const gateSign = button('North road · Giant ape', 'bell')
    gateSign.id = 'north-gate'
    gateSign.addEventListener('click', () => {
        const first = play.actors[0]
        if (!first) return
        song.unlock()
        play.use(first.body)
    })
    root.append(gateSign)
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
        if (open === 1) {
            rigger.hidden = westData.roof || !!play.west.work || !state.bag[bush]
            atlasPanel.scrollTop = 0
            route.textContent = westData.roof ? 'Slide home or climb down to walk on the map.' :
                play.west.work ? 'Finish work before setting off.' : directions
        }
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
        const minute = Math.floor((t + state.shift) * 8) % 60
        const sky = state.weather ? (state.area === 1 ? 'Snow' : 'Rain') : day < 0.25 ? 'Night' : 'Clear'
        const zone = play.west.data.roof || play.west.outside() || play.west.tending || play.west.fitting ? 'West lodge' : places[state.area]?.name ?? ''
        const stamp = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} · ${state.pack.stride ? state.pack.stride + ' steps' : sky}`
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
        if (open === 0) {
            if (westData.open && shoulder.textContent !== 'Set bar down') shoulder.textContent = 'Set bar down'
            eat.hidden = !state.bag[roll] || state.pack.shoulder || !!play.west.work || state.pack.stride > 0
        }
        shoulder.hidden = !state.pack.shoulder || !!play.west.work || !!play.west.fight
        if (open !== 0) discard.hidden = true
        if (open === 0 && cache !== state.bag.join(',') + '/' + state.pack.loose.join(',')) {
            cache = state.bag.join(',') + '/' + state.pack.loose.join(',')
            discard.hidden = true
            purse.textContent = 'Satchel  ·  ' + state.pack.places() + '/' + bagSize + '  ·  ' + (state.bag[coins] ?? 0) + 'c'
            grid.replaceChildren()
            const places = state.bag.flatMap((n, i) => Array<number>(i === coins && n ? 1 : n).fill(i))
            for (let j = 0; j < bagSize; j++) {
                const i = places[j] ?? -1
                const n = i === coins ? (state.bag[i] ?? 0) : Number(i >= 0)
                const prize = i === bush ? well : i === truffle ? sow : encounters[i - trophyStart]
                const title = itemNames[i] ?? prize?.prize ?? 'Empty place'
                const key = slot(n ? title : 'Empty place', n ? items[i] : undefined, n > 1 ? n : undefined)
                key.disabled = !n
                if (n) {
                    if (prize) {
                        const art = document.createElement('canvas')
                        art.width = art.height = 30
                        art.setAttribute('aria-hidden', 'true')
                        trophy(pen(art), sites.indexOf(prize), 14, 14)
                        key.prepend(art)
                    }
                    const loose = j - places.indexOf(i) < (state.pack.loose[i] ?? 0)
                    const note = (loose ? 'Loose · ' : 'Owned · ') + (descriptions[i] ?? prize?.note ?? '')
                    identify(key, title, note, true)
                    key.addEventListener('click', () => {
                        if (song.enabled()) {
                            sounds.brass()
                        }
                        discard.hidden = i < 4 || i === coins || i === truffle || i === bush || !!play.west.work
                        discard.textContent = 'Discard one · ' + title
                        discard.onclick = () => { state.pack.take(i); discard.hidden = true }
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
        const line = play.destination
            ? `Walking to ${play.destination.name} · ${play.destination.kind}`
            : t < state.end ? state.line : ''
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
        const greeting = play.west.greeting()
        const end = play.west.buyer >= 0 ? 0 : greeting ? 2 : state.count
        v.project(hero.x, hero.y + 1.54, hero.z)
        const center = v.sy,
            clearance = v.f / v.depth
        for (let i = greeting ? 1 : 0; i < end; i++) {
            const p = state.people[i]
            if (!p) {
                continue
            }
            const a = p.target
            const hover = p.speech > t || greeting
            const turn = Math.floor(t / 3.6)
            if (!hover && (n >= max || (i + turn * 7) % 11 !== 1)) {
                continue
            }
            if (!v.project(a.x, a.y + (p.hat === 1 ? 2.59 : greeting ? 2.49 : 2.29), a.z) || v.depth > 26 || v.depth < 2) {
                continue
            }
            const x = v.sx,
                y = v.sy
            if ((!greeting && (x < p.line.length * 6 || x > w - p.line.length * 6)) || y < top + 102 || y > bottom - 23) {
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
                label(c, p.line, x, y, undefined, greeting)
            }
        }
        state.hits.draw(c, v, t)
        if (t - state.rise < 1.7 && v.project(hero.x, hero.y + 2, hero.z)) {
            label(c, state.pop, v.sx + 15, v.sy - (still.matches ? 0 : 31 * (t - state.rise)), '#9dffcb')
        }
    }
    ui.hint = (x, y) => (Math.hypot(x - mx, y - my) < r + 12 ? 'Walk on map' : '')
    ui.tap = (x, y) => {
        if (play.west.fight) return true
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
    function draw(t: number, elapsedMs: number, day: number) {
        if (w !== v.width || h !== v.height) {
            size()
        }
        c.clearRect(0, 0, w, h)
        if (elapsedMs > 0) avg += (elapsedMs - avg) * 0.06
        root.hidden = Boolean(play.fight)
        if (play.fight) return
        if (state.weather && !play.west.data.roof) {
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
        gateSign.hidden = state.flight || play.west.greeting() || (play.west.data.met && !play.west.data.open) || state.walking || ui.menu || ui.open !== -1 ||
            state.area !== 0 || hero.z < -15 || Math.abs(hero.x) > 10 || !v.project(0, 7.7, -19) ||
            v.sx < 115 || v.sx > w - 115 || v.sy < 64 || v.sy > h - 160
        if (!gateSign.hidden) {
            gateSign.style.left = `${Math.round(v.sx - (v.sx > 320 && w > 760 ? 188 : 0))}px`
            gateSign.style.top = `${Math.max(w < 600 ? 174 : 92, Math.round(v.sy))}px`
        }
        sign.hidden = state.flight
        dock.hidden = state.flight || Boolean(play.west.fight) || Boolean(play.destination) || (Boolean(play.seen) && ui.open === -1)
        intro.hidden = !state.flight || t > 6.5
        skip.hidden = !state.flight
        if (state.flight) {
            return
        }
        if (!play.audience && hero.x > -17 && !play.west.work) speech(t)
        else if (play.west.fight) state.hits.draw(c, v, t)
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
        if (!ui.menu && ui.mx >= 0 && ui.open === -1 && !play.seen && !play.destination) {
            const hint = ui.hot || (ui.hover ? `${ui.hover.verb} ${ui.hover.name}` : ui.ground)
            label(c, hint, ui.mx, ui.my - 30, '#ffe39f')
        }
    }
    return draw
}
