import { index } from './land.ts'
import type { Game } from './life.ts'
import { clamp } from './mesh.ts'
import type { View } from './renderer.ts'
import type { Thing, World } from './world.ts'

export function controls(canvas: HTMLCanvasElement, v: View, w: World, play: Game, unlock: () => void) {
    const { state } = play
    const fingers = new Map<number, PointerEvent>()
    const keys = new Set<string>()
    const ui = {
        mx: -1,
        my: -1,
        hover: undefined as Thing | undefined,
        ground: '',
        gx: 0,
        gz: 0,
        cross: -2,
        cx: 0,
        cy: 0,
        hot: '',
        menu: false,
        open: -1,
        tap: (_x: number, _y: number, _hold: boolean) => false,
        hint: (_x: number, _y: number) => '',
    }
    let drag = false
    let held = false
    let timer: ReturnType<typeof globalThis.setTimeout> | undefined
    let spread = 0
    let originX = 0,
        originY = 0
    const { land } = w
    let nearest = Infinity
    function consider(o: Thing, x: number, y: number) {
        if (o.until > state.time && o.verb === 'Chop') {
            return
        }
        v.project(o.x, o.y + o.h * 0.48, o.z)
        if (v.depth <= 0.2 || v.depth - o.w > nearest + 2) {
            return
        }
        const k = v.f / v.depth
        const width = Math.max(10, o.w * k)
        if (Math.abs(v.sx - x) > width) {
            return
        }
        const high = Math.max(o.h * 0.53 * v.cp + o.w * v.sp, 0.31) * k
        if (Math.abs(v.sy - y) > Math.max(11, high)) {
            return
        }
        const weight = o.verb === 'Look at' ? 2 : o.verb === 'Talk to' ? 0.9 : -0.45
        const score = v.depth + weight + (Math.abs(v.sx - x) / width) * 0.36
        if (score < nearest) {
            ui.hover = o
            nearest = score
        }
    }
    function pick(x: number, y: number) {
        ui.hover = undefined
        ui.hot = ui.hint(x, y)
        if (ui.hot) {
            return
        }
        const a = (x - v.width * 0.5) / v.f
        const b = (v.height * 0.5 - y) / v.f
        const dx = v.si * (v.cp + b * v.sp) + a * v.co
        const dy = -v.sp + b * v.cp
        const dz = -v.co * (v.cp + b * v.sp) + a * v.si
        let d = 0.1
        while (d < 155) {
            const px = v.x + dx * d,
                pz = v.z + dz * d
            if (Math.abs(px) < 71 && Math.abs(pz) < 71 && v.y + dy * d <= land.height(px, pz)) {
                break
            }
            d += 0.18
        }
        ui.gx = clamp(v.x + dx * d, -68, 68)
        ui.gz = clamp(v.z + dz * d, -68, 68)
        ui.ground = land.wet[index(ui.gx, ui.gz)] === 1 ? 'Water' : 'Walk here'
        nearest = d + 1
        for (const o of w.objects) {
            consider(o, x, y)
        }
        for (let i = 0; i < state.count; i++) {
            const p = state.people[i]
            if (p) {
                consider(p.target, x, y)
            }
        }
        consider(state.hero, x, y)
    }
    function tap(x: number, y: number, hold: boolean) {
        if (state.flight) {
            state.flight = false
            return
        }
        if (ui.tap(x, y, hold)) {
            return
        }
        pick(x, y)
        if (hold) {
            ui.menu = true
            return
        }
        ui.cx = x
        ui.cy = y
        ui.cross = state.time
        if (ui.hover && ui.hover.verb !== 'Look at') {
            play.use(ui.hover)
        } else {
            play.walk(ui.gx, ui.gz)
        }
    }
    function zoom(delta: number) {
        state.distance = clamp(state.distance * delta, state.pack.shoulder ? 3.7 : 4.7, 44)
    }
    function separation() {
        const [a, b] = fingers.values()
        return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0
    }
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener(
        'wheel',
        (e) => {
            e.preventDefault()
            state.flight = false
            zoom(Math.exp(e.deltaY * 0.001))
        },
        { passive: false },
    )
    canvas.addEventListener('pointerdown', (e) => {
        if (e.isPrimary) {
            unlock()
        }
        canvas.setPointerCapture(e.pointerId)
        fingers.set(e.pointerId, e)
        originX = e.clientX
        originY = e.clientY
        held = false
        drag = fingers.size > 1 || e.button === 1
        spread = separation()
        clearTimeout(timer)
        if (e.button === 2) {
            tap(originX, originY, true)
            held = true
        } else if (!drag && e.pointerType !== 'mouse') {
            timer = globalThis.setTimeout(() => {
                tap(originX, originY, true)
                held = true
            }, 480)
        }
    })
    canvas.addEventListener('pointermove', (e) => {
        const x = e.clientX,
            y = e.clientY
        ui.mx = x
        ui.my = y
        const old = fingers.get(e.pointerId)
        if (!old) {
            if (!ui.menu && !state.flight) {
                pick(x, y)
            }
            return
        }
        fingers.set(e.pointerId, e)
        if (held) {
            return
        }
        if (Math.hypot(originX - x, originY - y) > 6) {
            drag = true
        }
        if (drag) {
            state.flight = false
            clearTimeout(timer)
            ui.hover = undefined
            ui.hot = ''
            if (fingers.size > 1) {
                const dist = separation()
                if (dist > 0 && spread > 0) {
                    zoom(spread / dist)
                }
                spread = dist
            } else {
                state.yaw -= (x - old.clientX) * 0.006
                state.pitch = clamp(state.pitch + (y - old.clientY) * 0.005, -0.045, 1.38)
            }
        }
    })
    canvas.addEventListener('pointerup', (e) => {
        clearTimeout(timer)
        // A button that closes its panel on press leaves the release to the ground.
        if (!fingers.delete(e.pointerId)) return
        if (!held && !drag) {
            tap(e.clientX, e.clientY, false)
        }
        if (e.pointerType !== 'mouse' && !ui.menu) {
            ui.mx = -1
            ui.hot = ''
            ui.hover = undefined
        }
    })
    canvas.addEventListener('pointercancel', (e) => {
        clearTimeout(timer)
        fingers.delete(e.pointerId)
    })
    canvas.addEventListener('pointerleave', () => {
        ui.mx = -1
        ui.hot = ''
    })
    globalThis.addEventListener('keydown', (e) => {
        if (e.target instanceof HTMLInputElement || (e.target instanceof HTMLButtonElement && e.key !== 'Escape')) {
            return
        }
        if (e.key === 'Escape') {
            ui.open = -1
            ui.menu = false
        }
        if (e.key.startsWith('Arrow') || e.key === ' ' || e.key === 'Escape') {
            e.preventDefault()
            state.flight = false
            keys.add(e.key)
        }
    })
    globalThis.addEventListener('keyup', (e) => {
        keys.delete(e.key)
    })
    globalThis.addEventListener('blur', () => keys.clear())
    function update(dt: number) {
        state.yaw += dt * 1.64 * (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')))
        state.pitch = clamp(
            state.pitch + dt * (Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'))),
            -0.045,
            1.38,
        )
    }
    return { ui, update }
}
export type Input = ReturnType<typeof controls>['ui']
