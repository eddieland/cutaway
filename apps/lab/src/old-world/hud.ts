import { brass, dark, disk, icon, panel, stamp, text } from './art.ts'
import type { Input } from './input.ts'
import { east, places, south } from './land.ts'
import type { Game } from './life.ts'
import { itemNames } from './life.ts'
import { TAU, clamp } from './mesh.ts'
import { impact, period, parries } from './motion.ts'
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
const tabs = ['Satchel', 'World map', 'Muster horn', 'Sound', 'Frame meter']
const items = [5, 6, 7, 2, 8, 9, 10, 11, 12]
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
const names = places.map((p) => p.name.toUpperCase())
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
    let bar = 0
    let bottom = 0
    let h = 0,
        left = 0
    let middle = 0,
        mx = 0
    let my = 0,
        r = 0
    let top = 0,
        w = 0
    let boxH = 0,
        boxX = 0,
        boxY = 0
    const boxW = 288
    function size() {
        const style = getComputedStyle(document.body)
        w = v.width
        h = v.height
        left = Number.parseFloat(style.paddingLeft) + 12
        top = Number.parseFloat(style.paddingTop) + 12
        middle = Math.round(w / 2)
        bar = middle - 135
        bottom = h - 71 - Number.parseFloat(style.paddingBottom)
        r = w < 600 || h < 500 ? 47 : 71
        mx = w - r - 23 - Number.parseFloat(style.paddingRight)
        my = top + r + 12
        boxX = middle - boxW / 2
    }
    function mapView() {
        disk(c, mx, my, r + 12, dark)
        disk(c, mx, my, r + 10, '#b38949')
        disk(c, mx, my, r + 8, '#544537')
        disk(c, mx, my, r + 5, '#88715c')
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
        text(c, 'N', nx, ny + 5, '#fff9ce', 13)
    }
    function heading(day: number) {
        const x = left + 23,
            y = top + 24
        const title = names[state.area] ?? 'BELLWICK'
        const s = w < 500 ? 1 : 2
        const width = title.length * (s === 2 ? 12 : 8) + 66
        const g = c.createLinearGradient(x, y, x + width, y)
        g.addColorStop(0, '#100d0aee')
        g.addColorStop(0.8, '#100d0aaa')
        g.addColorStop(1, '#100d0a00')
        c.fillStyle = g
        c.fillRect(x, y - 21, width, 42)
        disk(c, x, y, 24, dark)
        disk(c, x, y, 22, '#dda946')
        disk(c, x, y, 20, '#53402a')
        disk(c, x, y, 18, '#24222a')
        if (day > 0.32) {
            for (let i = 0; i < 8; i++) {
                c.fillStyle = brass
                c.fillRect(
                    Math.round(x + Math.sin((i * TAU) / 8) * 12) - 1,
                    Math.round(y + Math.cos((i * TAU) / 8) * 12) - 1,
                    3,
                    3,
                )
            }
            disk(c, x, y, 8, '#df8520')
            disk(c, x - 1, y - 1, 6, '#ffdc44')
        } else {
            disk(c, x, y, 10, '#f6edaf')
            disk(c, x + 4, y - 4, 9, '#24222a')
        }
        if (s === 2) {
            stamp(c, title, x + 32, y - 15, s, false)
        } else {
            text(c, places[state.area]?.name ?? '', x + 30, y - 2, brass, 16, 'left')
        }
        const hour = (12 + Math.floor((state.time + state.shift) / 7.5)) % 24
        const minute = Math.floor(state.time * 8) % 60
        const sky = state.weather ? (state.area === 1 ? 'Snow' : 'Rain') : day < 0.25 ? 'Night' : 'Clear'
        text(
            c,
            `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}  ·  ${sky}`,
            x + 31,
            y + 15,
            '#ede3c4',
            12,
            'left',
        )
    }
    function dock() {
        panel(c, bar - 4, bottom - 4, 278, 61)
        for (let i = 0; i < 5; i++) {
            const x = bar + 54 * i
            const selected = i === ui.open || tabs[i] === ui.hot
            c.fillStyle = selected ? '#ffbc3e' : '#97846b'
            c.fillRect(x + 2, bottom + 2, 50, 49)
            c.fillStyle = dark
            c.fillRect(x + 2, bottom + 3, 50, 48)
            c.fillStyle = selected ? '#814519' : '#39322a'
            c.fillRect(x + 4, bottom + 5, 46, 42)
            c.fillStyle = selected ? '#995428' : '#51473b'
            c.fillRect(x + 6, bottom + 7, 42, 38)
            icon(c, i, x + 26, bottom + 26)
            if (i === 3 && !song.enabled()) {
                c.fillStyle = '#e2432b'
                for (let j = 0; j < 14; j++) {
                    c.fillRect(x + 12 + j * 2, bottom + 39 - j * 2, 4, 3)
                }
            }
        }
    }
    function drawer() {
        boxH = ui.open === 1 ? Math.min(316, bottom - top - 10) : ui.open === 0 ? 230 : 273
        boxY = bottom - boxH - 11
        if (slider) {
            slider.hidden = ui.open !== 4
            if (!slider.hidden) {
                slider.style.left = `${boxX + 22}px`
                slider.style.top = `${boxY + 119}px`
                slider.style.width = `${boxW - 44}px`
            }
        }
        if (ui.open === -1) {
            return
        }
        panel(c, boxX, boxY, boxW, boxH)
        stamp(c, tabs[ui.open]?.toUpperCase() ?? '', middle, boxY + 16, 2)
        text(c, '×', boxX + boxW - 24, boxY + 30, '#f3bc68', 23)
        if (ui.open === 0) {
            for (let i = 0; i < 12; i++) {
                const x = boxX + 25 + (i % 4) * 61,
                    y = boxY + 44 + Math.floor(i / 4) * 55
                c.fillStyle = '#aa9168'
                c.fillRect(x, y, 55, 51)
                c.fillStyle = '#19130f'
                c.fillRect(x, y, 55, 49)
                c.fillStyle = '#392f24'
                c.fillRect(x + 2, y + 3, 51, 46)
                const count = state.bag[i] ?? 0
                if (count > 0) {
                    icon(c, items[i] ?? 0, x + 27, y + 25)
                    if (count > 1) {
                        text(c, String(count), x + 5, y + 15, brass, 13, 'left')
                    }
                }
            }
        }
        if (ui.open === 1) {
            const side = boxH - 56
            c.drawImage(map, middle - side * 0.5, boxY + 42, side, side)
            for (const p of places) {
                text(c, p.name, middle + (p.x * side) / 161, boxY + 43 + (p.z / 145 + 0.5) * side, '#fff3bb', 12)
            }
            disk(c, middle + (hero.x * side) / 145, boxY + 42 + (0.5 + hero.z / 145) * side, 4, dark)
            disk(c, middle + (hero.x * side) / 145, boxY + 42 + (0.5 + hero.z / 145) * side, 3, 'white')
        }
        if (ui.open === 4) {
            text(
                c,
                `${counts.triangles.toLocaleString('en-US')} triangles   ·   ${counts.calls} calls`,
                middle,
                boxY + 61,
            )
            text(c, `${avg.toFixed(1)} ms   ·   ${Math.round(1000 / avg)} fps`, middle, boxY + 85, 'white')
            text(c, `${state.count} residents`, middle, boxY + 113)
            text(
                c,
                `${levels[quality.level]} · ${counts.passes} passes · ${(counts.bytes / 1048576).toFixed(1)} MiB`,
                middle,
                boxY + 214,
                brass,
                14,
            )
            for (let i = 0; i < 4; i++) {
                const leftEdge = boxX + 10 + 67 * i
                c.fillStyle = quality.manual === i - 1 ? '#845321' : '#403528'
                c.fillRect(leftEdge, boxY + 227, 64, 34)
                text(
                    c,
                    i === 0 ? 'Auto' : (levels[i - 1] ?? ''),
                    leftEdge + 32,
                    boxY + 249,
                    quality.manual === i - 1 ? '#ffdc88' : '#eee1c8',
                    14,
                )
            }
            text(c, 'Change sky', middle - 64, boxY + 182)
            text(c, 'Day / night', middle + 63, boxY + 182)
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
            if (x < p.line.length * 5 || x > w - p.line.length * 5 || y < top + 46 || y > bottom - 23) {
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
                if (said[j] === p.line || (Math.abs(x - (xs[j] ?? 0)) < 185 && Math.abs(y - (ys[j] ?? 0)) < 30)) {
                    fit = false
                }
            }
            if (fit || hover) {
                said[n] = p.line
                xs[n] = x
                ys[n++] = y
                text(c, p.line, x, y, '#fff51a', w < 600 ? 13 : 16)
            }
        }
        const age = ((t / period) % 1) - impact
        const fighter = state.people[parries(t, 16) ? 16 : 22]?.target
        if (
            age >= 0 &&
            age < 0.38 &&
            state.count > 22 &&
            state.people[16]?.tool === 4 &&
            fighter &&
            v.project(fighter.x, fighter.y + 1.88 + age, fighter.z) &&
            v.depth < 19
        ) {
            disk(c, v.sx, v.sy, 10, '#9e120b')
            text(c, String(1 + (Math.floor(t / period) % 8)), v.sx, v.sy + 5, '#fff', 14)
        }
        if (t - state.rise < 1.7 && v.project(hero.x, hero.y + 2, hero.z)) {
            text(c, state.pop, v.sx + 15, v.sy - 31 * (t - state.rise), '#8cffb4', 18)
        }
    }
    function menu() {
        const x = ui.menuX,
            y = ui.menuY
        panel(c, x, y, 228, 211)
        text(c, 'Choose an action', x + 15, y + 26, brass, 16, 'left')
        const o = ui.hover
        const noun = o?.name ?? (ui.ground === 'Water' ? 'Water' : 'Ground')
        const verb = o?.verb ?? 'Walk to'
        text(c, `${verb} ${noun}`, x + 14, y + 62, '#96ddec', 15, 'left')
        text(c, 'Walk here', x + 14, y + 104, 'white', 15, 'left')
        text(c, `Examine ${noun}`, x + 14, y + 146, '#edeac2', 15, 'left')
        text(c, 'Cancel', x + 14, y + 188, 'white', 15, 'left')
    }
    ui.hint = (x, y) => {
        if (y >= bottom - 4 && y <= bottom + 55) {
            return tabs[Math.floor((x - bar) / 54)] ?? ''
        }
        if (Math.hypot(x - mx, y - my) < r + 12) {
            return 'Walk on map'
        }
        return ''
    }
    ui.tap = (x, y) => {
        if (ui.menu) {
            ui.menu = false
            if (x >= ui.menuX && x <= ui.menuX + 228) {
                const choice = Math.floor((y - ui.menuY - 35) / 42)
                if (choice === 0 && ui.hover) {
                    play.use(ui.hover)
                } else if (choice === 0 || choice === 1) {
                    play.walk(ui.gx, ui.gz)
                } else if (choice === 2) {
                    play.tell(ui.hover?.note ?? 'It was here first.')
                }
            }
            ui.hover = undefined
            return true
        }
        const tab = tabs.indexOf(ui.hint(x, y))
        if (tab !== -1) {
            if (tab === 3) {
                song.toggle()
                play.tell(song.enabled() ? 'Sound on' : 'Sound off')
            } else if (tab === 2) {
                play.use(world.horn)
                ui.open = -1
            } else {
                ui.open = ui.open === tab ? -1 : tab
            }
            return true
        }
        if (ui.open !== -1) {
            const a = x - boxX,
                b = y - boxY
            if (a > 0 && b > 37 && a < boxW && b < boxH) {
                if (ui.open === 0) {
                    const i = Math.floor((a - 25) / 61) + Math.floor((b - 44) / 55) * 4
                    if ((state.bag[i] ?? 0) > 0) {
                        play.tell(`${itemNames[i] ?? ''} · ${descriptions[i] ?? ''}`)
                    }
                    return true
                }
                if (ui.open === 1) {
                    const side = boxH - 56
                    play.walk(((x - middle) * 145) / side, ((b - 42) / side - 0.5) * 145)
                } else if (b >= 222) {
                    if (a >= 10 && a < 278) {
                        quality.select(Math.floor((a - 10) / 67) - 1)
                    }
                    return true
                } else if (b > 155 && b < 200) {
                    if (x < middle) {
                        state.weather = state.weather ? 0 : 1
                    } else {
                        state.shift = (state.shift + 90) % 180
                    }
                    return true
                }
            }
            ui.open = -1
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
        if (state.flight) {
            if (t < 6.5) {
                c.globalAlpha = clamp(6.5 - t)
                const scale = Math.min(7, Math.floor((w - 55) / 54))
                const y = top + Math.round(h * 0.082)
                stamp(c, 'BRASSWAKE', middle, y, scale)
                const span = scale * 24
                c.fillStyle = dark
                c.fillRect(middle - span, y + scale * 7 + 12, span * 2, 4)
                c.fillStyle = brass
                c.fillRect(middle - span, y + scale * 7 + 13, span * 2, 1)
                disk(c, middle, y + scale * 7 + 14, 6, dark)
                disk(c, middle, y + scale * 7 + 14, 4, brass)
                c.globalAlpha = 1
            }
            panel(c, w - left - 124, bottom + 7, 124, 48)
            text(c, 'Skip flight  »', w - left - 62, bottom + 36)
            if (t > 14) {
                speech(t)
            }
            return
        }
        speech(t)
        heading(day)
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
        dock()
        drawer()
        if (ui.menu) {
            menu()
        } else if (ui.mx >= 0 && ui.open === -1) {
            const label = ui.hot || (ui.hover ? `${ui.hover.verb} ${ui.hover.name}` : ui.ground)
            text(c, label, clamp(ui.mx, 96, w - 96), Math.max(25, ui.my - 16), '#ffebaa', 14)
        }
        if (t < state.end) {
            text(c, state.line, middle, bottom - 20, '#fff1bc', w < 500 ? 13 : 16)
        }
    }
    return draw
}
